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
  const scopeAnalysis={scopes:bindings.scopes.slice(0,2000),symbolCount:bindings.symbols.length,capturedCount:bindings.symbols.filter(s=>s.captured).length,
    symbols:bindings.symbols.slice(0,2000).map(s=>({id:s.id,name:s.name,kind:s.kind,scope:s.scope,ownerFunction:s.ownerFunction,declaration:s.declaration,captured:s.captured,reads:s.references.filter(r=>r.role==='read').length,writes:s.references.filter(r=>r.role==='write').length})),
    truncated:bindings.symbols.length>2000||bindings.scopes.length>2000};
  const {edits,renamed}=rename(analyzeScopes(parsed.ast),bindings,parsed.ast);
  const code=applyEdits(source,edits);
  if(options.strict===true&&code!==source)return {ok:false,code:'UNVERIFIED_TRANSFORMATION'};
  const check=code===source ? parsed : parse(code,dialect);
  if(!check.ok||(dialect==='luau'&&code!==source&&!validateLuau(code))||(code!==source&&!verifyRenames(parsed.ast,check.ast,edits))) return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
  const after=code===source ? before : analyze(check.ast);
  const warnings=[
    'Static reading aid only; source was not executed. Exact original names and missing values cannot be recovered by renaming.',
    'No dead code, guards, table entries, return values, calls or unresolved identifiers are removed.',
    'Bindings without supported explicit role hints are not renamed; a reused register may contain intermediate values and debug/introspection can observe renamed locals.',
    'Report lists applied identifier edits only; no control-flow equivalence proof was performed.'
  ];
  if(dialect==='luau') warnings.push('Scope-aware transforms only support a Lua-compatible subset; other Luau syntax uses format-only CST analysis.');
  if(before.unresolvedCount) warnings.push('Unresolved identifiers remain in the output; this is not a complete reconstruction.');
  const {confidence,transformations}=assess(renamed,before.unresolvedCount);
  return {ok:true,code,report:{version:1,dialect,confidence,original:{sha256:sha(source),bytes:Buffer.byteLength(source),...before},cleaned:{sha256:sha(code),bytes:Buffer.byteLength(code),...after},renamedVariables:renamed,removedStatements:[],preservedStatements:before.statements,transformations,scopeAnalysis,unresolvedAnalysis:unresolved,controlFlow,deadCode,psuPatterns,constantAnalysis,dataFlow,ast,warnings}};
}
