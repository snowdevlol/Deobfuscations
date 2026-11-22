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
const sha=s=>createHash('sha256').update(s).digest('hex');
export function clean(source,options={}) {
  if(!options||typeof options!=='object'||Array.isArray(options)) return {ok:false,code:'INVALID_OPTIONS'};
  const dialect=options.dialect??'lua51', parsed=parse(source,dialect);
  if(!parsed.ok) return parsed;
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
  const scopeAnalysis={scopes:bindings.scopes.slice(0,2000),symbolCount:bindings.symbols.length,capturedCount:bindings.symbols.filter(s=>s.captured).length,
    symbols:bindings.symbols.slice(0,2000).map(s=>({id:s.id,name:s.name,kind:s.kind,scope:s.scope,ownerFunction:s.ownerFunction,declaration:s.declaration,captured:s.captured,reads:s.references.filter(r=>r.role==='read').length,writes:s.references.filter(r=>r.role==='write').length})),
    truncated:bindings.symbols.length>2000||bindings.scopes.length>2000};
  const {edits,renamed}=rename(analyzeScopes(parsed.ast),bindings);
  const code=applyEdits(source,edits);
  const check=parse(code,dialect);
  if(!check.ok||!verifyRenames(parsed.ast,check.ast,edits)) return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
  const after=analyze(check.ast);
  const warnings=[
    'Static reading aid only; source was not executed. Exact original names and missing values cannot be recovered by renaming.',
    'No dead code, guards, table entries, return values, calls or unresolved identifiers are removed.',
    'Locals with ambiguous or reused names are not renamed; debug/introspection can observe renamed locals.',
    'Report lists applied identifier edits only; no control-flow equivalence proof was performed.'
  ];
  if(dialect==='luau') warnings.push('Luau is limited to the Lua 5.2-compatible subset; Luau-specific syntax is not supported or validated.');
  if(before.unresolvedCount) warnings.push('Unresolved identifiers remain in the output; this is not a complete reconstruction.');
  const {confidence,transformations}=assess(renamed,before.unresolvedCount);
  return {ok:true,code,report:{version:1,dialect,confidence,original:{sha256:sha(source),bytes:Buffer.byteLength(source),...before},cleaned:{sha256:sha(code),bytes:Buffer.byteLength(code),...after},renamedVariables:renamed,removedStatements:[],preservedStatements:before.statements,transformations,scopeAnalysis,unresolvedAnalysis:unresolved,controlFlow,deadCode,psuPatterns,ast,warnings}};
}
