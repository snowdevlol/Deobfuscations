import {createHash} from 'node:crypto';
import {parse} from './parser.js';
import {analyze} from './analysis.js';
import {analyzeScopes} from './scope-analyzer.js';
import {rename,applyEdits} from './variable-renamer.js';
import {analyzeBindings} from './binding-analyzer.js';
import {analyzeUnresolved} from './unresolved-analyzer.js';
import {analyzeControlFlow} from './control-flow.js';
import {analyzePsu} from './psu-analyzer.js';
import {astView} from './ast-view.js';
import {assess} from './equivalence.js';
import {attachTableUsage} from './table-analyzer.js';
import {walk} from './ast.js';
import {analyzeDeadCode} from './dead-code-analysis.js';
import {verifyRenames} from './roundtrip.js';
import {cleanLuau,validateLuau} from './luau-engine.js';
import {analyzeConstants} from './constant-analysis.js';
import {analyzeDataFlow} from './data-flow.js';
import {compactInitialNilTables} from './nil-table-cleanup.js';
import {foldAdjacentRegisterFields} from './register-cleanup.js';
import {pruneUnusedRegisters} from './unused-registers.js';
import {registerProvenance} from './register-provenance.js';
import {eliminateEmptyTable} from './empty-table-cleanup.js';
import {recoverMethodCalls} from './method-recovery.js';
import {initialRegisterDiagnostics} from './initial-register-diagnostics.js';
const sha=s=>createHash('sha256').update(s).digest('hex');
export function clean(source,options={}) {
  try { return cleanInternal(source,options); }
  catch { return {ok:false,code:'PROCESSING_FAILED'}; }
}
function cleanInternal(source,options={}) {
  if(!options||typeof options!=='object'||Array.isArray(options)) return {ok:false,code:'INVALID_OPTIONS'};
  if(options.strict!==undefined&&typeof options.strict!=='boolean') return {ok:false,code:'INVALID_OPTIONS'};
  const dialect=options.dialect??'lua51';
  if(dialect==='lua54') {
    if(typeof source!=='string')return {ok:false,code:'INVALID_INPUT'};
    if(Buffer.byteLength(source)>1024*1024)return {ok:false,code:'INPUT_LIMIT'};
    return cleanLuau(source,'lua54',options.strict===true);
  }
  const parsed=parse(source,dialect);
  if(!parsed.ok) return dialect==='luau' && ['PARSE_FAILED','UNSUPPORTED_SYNTAX'].includes(parsed.code) ? cleanLuau(source,'luau',options.strict===true) : parsed;
  if(dialect==='luau' && !validateLuau(source)) return {ok:false,code:'PARSE_FAILED'};
  const before=analyze(parsed.ast);
  if(before.nodes>100000||before.statements>30000) return {ok:false,code:'NODE_LIMIT'};
  let bindings;
  try { bindings=analyzeBindings(parsed.ast); } catch { return {ok:false,code:'UNSUPPORTED_AST'}; }
  const unresolved=analyzeUnresolved(parsed.ast,bindings);
  const controlFlow=analyzeControlFlow(parsed.ast);
  const deadCode=analyzeDeadCode(controlFlow);
  attachTableUsage(parsed.ast,before.tableDetails,bindings,walk);
  const psuPatterns=analyzePsu(parsed.ast,bindings,before.tableDetails);
  const ast=astView(parsed.ast);
  const constantAnalysis=analyzeConstants(parsed.ast);
  const dataFlow=analyzeDataFlow(parsed.ast,bindings);
  const registerOrigins=registerProvenance(parsed.ast,bindings,source);
  const registerDiagnostics=initialRegisterDiagnostics(parsed.ast,bindings);
  const scopeAnalysis={scopes:bindings.scopes.slice(0,2000),symbolCount:bindings.symbols.length,capturedCount:bindings.symbols.filter(s=>s.captured).length,
    symbols:bindings.symbols.slice(0,2000).map(s=>({id:s.id,name:s.name,kind:s.kind,scope:s.scope,ownerFunction:s.ownerFunction,declaration:s.declaration,captured:s.captured,reads:s.references.filter(r=>r.role==='read').length,writes:s.references.filter(r=>r.role==='write').length})),
    truncated:bindings.symbols.length>2000||bindings.scopes.length>2000};
  const compacted=compactInitialNilTables(parsed.ast,bindings);
  const {edits:identifierEdits,renamed}=rename(analyzeScopes(parsed.ast),bindings,parsed.ast);
  const insideRemoved=edit=>compacted.some(({edit:table})=>edit.start>=table.start&&edit.end<=table.end);
  const edits=[...identifierEdits.filter(edit=>!insideRemoved(edit)),...compacted.map(item=>item.edit)];
  // Locations in the rename report correspond only to edits that were applied.
  for(const item of renamed)item.locations=item.locations.filter(location=>!insideRemoved(location));
  let code=applyEdits(source,edits);
  if(options.strict===true&&code!==source)return {ok:false,code:'UNVERIFIED_TRANSFORMATION'};
  let check=code===source ? parsed : parse(code,dialect);
  if(!check.ok||(dialect==='luau'&&code!==source&&!validateLuau(code))||(code!==source&&!verifyRenames(parsed.ast,check.ast,identifierEdits,new Set(compacted.map(item=>item.node.range[0]))))) return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
  // Reconstruct adjacent SELF sequences before generic folds can obscure them.
  const methods=recoverMethodCalls(check.ast,analyzeBindings(check.ast),code);
  if(methods.length) {
    if(options.strict===true)return {ok:false,code:'UNVERIFIED_TRANSFORMATION'};
    const candidate=applyEdits(code,methods.map(item=>item.edit));
    const next=parse(candidate,dialect);
    if(!next.ok||(dialect==='luau'&&!validateLuau(candidate))||!verifyRenames(check.ast,next.ast,[]))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    code=candidate;check=next;
  }
  // Reparse and validate each bounded register-fold round. The next round can
  // simplify a newly adjacent lookup/call, without crossing intervening code.
  const folds=[]; let foldRounds=0;
  for(let round=0;round<4;round++) {
    const current=foldAdjacentRegisterFields(check.ast,analyzeBindings(check.ast),code);
    if(!current.length)break;
    if(options.strict===true)return {ok:false,code:'UNVERIFIED_TRANSFORMATION'};
    const coordinateSpace=round===0?(methods.length?'after-method-recovery':'after-first-pass'):`after-fold-${round}`;
    for(const item of current)item.coordinateSpace=coordinateSpace;
    const candidate=applyEdits(code,current.map(item=>item.edit));
    const next=parse(candidate,dialect);
    if(!next.ok||(dialect==='luau'&&!validateLuau(candidate))||!verifyRenames(check.ast,next.ast,[]))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    folds.push(...current);foldRounds++;code=candidate;check=next;
  }
  // Folded expressions can reveal explicit names such as GetService("Players").
  // Re-run the same scope-checked naming pass, validating this second phase.
  const lateNames=(methods.length||folds.length)?rename(analyzeScopes(check.ast),analyzeBindings(check.ast),check.ast):{edits:[],renamed:[]};
  if(lateNames.edits.length) {
    if(options.strict===true)return {ok:false,code:'UNVERIFIED_TRANSFORMATION'};
    const candidate=applyEdits(code,lateNames.edits);
    const next=parse(candidate,dialect);
    if(!next.ok||(dialect==='luau'&&!validateLuau(candidate))||!verifyRenames(check.ast,next.ast,lateNames.edits))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    for(const item of lateNames.renamed) {item.phase='after-folds';for(const loc of item.locations)loc.coordinateSpace=`after-fold-${foldRounds}`;}
    renamed.push(...lateNames.renamed);code=candidate;check=next;
  }
  // Remove a fresh empty table only if all its reads are proven inert and
  // replaceable without discarding index side effects or changing escape.
  const emptyTables=[], eliminatedDeclarations=[];
  // Rebind after every edit. This permits independent safe tables without
  // making claims about aliases, shadowed locals, or mutations in later code.
  for(let round=0;round<16;round++) {
    const current=eliminateEmptyTable(check.ast,analyzeBindings(check.ast),code);
    if(!current.length)break;
    if(options.strict===true)return {ok:false,code:'UNVERIFIED_TRANSFORMATION'};
    const item=current[0],edits=item.edits;
    item.coordinateSpace=round?`after-empty-table-${round}`:lateNames.edits.length?'after-late-renames':`after-fold-${foldRounds}`;
    if(!item.declarationRemoved)eliminatedDeclarations.push(item.declarationStart);
    // Subsequent removals can shift earlier declaration offsets. Retain their
    // positions in the reparsed source; never identify bindings by name alone.
    for(let i=0;i<eliminatedDeclarations.length;i++) {
      const pos=eliminatedDeclarations[i];
      eliminatedDeclarations[i]=pos+edits.filter(e=>e.end<=pos).reduce((delta,e)=>delta+e.text.length-(e.end-e.start),0);
    }
    const candidate=applyEdits(code,edits);
    const next=parse(candidate,dialect);
    if(!next.ok||(dialect==='luau'&&!validateLuau(candidate))||!verifyRenames(check.ast,next.ast,[]))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    emptyTables.push(item);code=candidate;check=next;
  }
  // Remove unreferenced local names, including the eliminated table binding.
  const pruned=pruneUnusedRegisters(check.ast,analyzeBindings(check.ast),code,new Set(eliminatedDeclarations));
  if(pruned.length) {
    if(options.strict===true)return {ok:false,code:'UNVERIFIED_TRANSFORMATION'};
    const candidate=applyEdits(code,pruned.map(item=>item.edit));
    const next=parse(candidate,dialect);
    if(!next.ok||(dialect==='luau'&&!validateLuau(candidate))||!verifyRenames(check.ast,next.ast,[]))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    code=candidate;check=next;
  }
  const after=code===source ? before : analyze(check.ast);
  const warnings=[
    'Static reading aid only; source was not executed. Exact original names and missing values cannot be recovered by renaming.',
    'No dead code, guards, return values, calls or unresolved identifiers are removed.',
    ...(registerDiagnostics.issues.length?['A numeric for-loop bound is nil in this reconstruction if reached; original values were not recovered.']:[]),
    ...(compacted.length||emptyTables.length?['Nil-only or empty tables were simplified based on the supplied reconstruction, not the unknown original program.']:[]),
    'Bindings without supported explicit role hints are not renamed; a reused register may contain intermediate values and debug/introspection can observe renamed locals.',
    'No control-flow equivalence proof was performed; debug hooks or allocation-sensitive behavior can observe changes.'
  ];
  if(dialect==='luau') warnings.push('Scope-aware transforms only support a Lua-compatible subset; other Luau syntax uses format-only CST analysis.');
  if(before.unresolvedCount) warnings.push('Unresolved identifiers remain in the output; this is not a complete reconstruction.');
  for(let i=renamed.length-1;i>=0;i--)if(pruned.some(p=>p.names.includes(renamed[i].to)))renamed.splice(i,1);
  const {confidence,transformations}=assess(renamed.filter(item=>item.phase!=='after-folds'),before.unresolvedCount);
  for(const item of compacted) transformations.push({kind:'compact-initial-nil-table',count:item.fieldCount,
    locations:[{start:item.node.range[0],end:item.node.range[1],line:item.node.loc.start.line,column:item.node.loc.start.column}],
    originalNode:{type:'TableConstructorExpression',fieldCount:item.fieldCount},transformedNode:{type:'TableConstructorExpression',fieldCount:0},
    reason:'All keyed fields read uninitialized locals or explicit nil in the inert initial chunk prefix.',
    evidence:'Locals have no prior assignments in the supplied source; keys are positive integer literals; comments and unresolved markers are excluded.',
    dependencies:item.dependencies,dependenciesTruncated:item.dependenciesTruncated,confidence:'UNVERIFIED',
    potentialRisks:['An incomplete earlier decompilation may have omitted original values.','Debug hooks or allocation-sensitive behavior may observe the change.']});
  for(const item of methods) transformations.push({kind:'recover-method-call',count:1,
    locations:[{...item.location,coordinateSpace:'after-first-pass'}],originalNode:{type:'RegisterSelfSequence'},transformedNode:{type:'MethodCall',method:item.method},
    reason:'Reconstruct the explicit receiver and method without guessing or dropping arguments.',
    evidence:'Adjacent SELF instructions, isolated uncaptured receiver alias, no conflicting arguments or comments.',confidence:'UNVERIFIED',
    potentialRisks:['Debug hooks or local-variable inspection may observe removed intermediate assignments.']});
  for(const item of folds) transformations.push({kind:item.kind,count:1,
    locations:[{...item.location,coordinateSpace:item.coordinateSpace}],originalNode:{type:'AssignmentStatement',name:item.name},transformedNode:{type:'AssignmentStatement'},
    reason:'Combine consecutive register setup and field lookup or invocation without changing the lookup, call or arguments.',
    evidence:'Same lexical binding, adjacent assignments, unchanged expression order, no register captures, interfering arguments or comments.',confidence:'UNVERIFIED',
    potentialRisks:['Debug hooks or local-name introspection may observe the missing intermediate assignment.']});
  transformations.push(...assess(renamed.filter(item=>item.phase==='after-folds'),before.unresolvedCount).transformations);
  for(const item of emptyTables) transformations.push({kind:'eliminate-empty-table',count:1+item.reads,
    locations:[{...item.location,coordinateSpace:item.coordinateSpace}],originalNode:{type:'TableConstructorExpression',name:item.name},transformedNode:{type:'EliminatedEmptyTable'},
    reason:'Remove an empty non-escaping table and replace its proven inert length and index reads.',
    evidence:'A single unconditional top-level initialization or declaration; no capture, mutation, escaping, goto or side-effecting index.',confidence:'UNVERIFIED',
    potentialRisks:['The supplied reconstruction may have omitted the original table values.','Allocation limits and debug hooks can observe the change.']});
  for(const item of pruned) transformations.push({kind:'remove-unused-local-registers',count:item.names.length,
    locations:[{...item.location,coordinateSpace:emptyTables.length?'after-empty-table':lateNames.edits.length?'after-late-renames':`after-fold-${foldRounds}`}],originalNode:{type:'LocalStatement',names:item.names},transformedNode:{type:item.removeStatement?'RemovedStatement':'LocalStatement'},
    reason:'Remove uninitialized generated local names, or eliminated table bindings, with no lexical reads, writes, or captures.',
    evidence:'Each binding has no references and is a generated local or an eliminated empty table; declaration comments are preserved.',confidence:'UNVERIFIED',
    potentialRisks:['Debug hooks or local-name introspection can observe the removed locals.']});
  return {ok:true,code,report:{version:1,dialect,confidence,original:{sha256:sha(source),bytes:Buffer.byteLength(source),...before},cleaned:{sha256:sha(code),bytes:Buffer.byteLength(code),...after},renamedVariables:renamed,removedStatements:[...methods.flatMap(item=>['receiver-setup','receiver-alias','method-lookup'].map(kind=>({kind,...item.location,coordinateSpace:'after-first-pass'}))),...folds.map(item=>({kind:'adjacent-register-setup',name:item.name,...item.location,coordinateSpace:item.coordinateSpace})),...emptyTables.map(item=>({kind:'empty-table-initialization',name:item.name,...item.location,coordinateSpace:item.coordinateSpace})),...pruned.filter(item=>item.removeStatement).map(item=>({kind:'unused-local-declaration',name:item.names[0],...item.location,coordinateSpace:emptyTables.length?'after-empty-table':lateNames.edits.length?'after-late-renames':`after-fold-${foldRounds}`}))],removedVariables:pruned.flatMap(item=>item.names),foldRounds,preservedStatements:before.statements-3*methods.length-folds.length-emptyTables.length-pruned.filter(item=>item.removeStatement).length,transformations,scopeAnalysis,unresolvedAnalysis:unresolved,controlFlow,deadCode,psuPatterns,constantAnalysis,dataFlow,registerOrigins,registerDiagnostics,ast,warnings}};
}
