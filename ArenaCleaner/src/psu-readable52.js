import {parse} from './parser.js';
import {analyzeBindings} from './binding-analyzer.js';
import {analyzeScopes} from './scope-analyzer.js';
import {foldAdjacentRegisterFields} from './register-cleanup.js';
import {recoverMethodCalls} from './method-recovery.js';
import {recoverReusedMethods,recoverDirectReceiverMethods} from './psu-method52.js';
import {inlineResultStores,inlineCallableStores} from './psu-inline52.js';
import {splitRoleLifetimes} from './psu-lifetimes52.js';
import {removeOverwrittenLiterals} from './psu-dead52.js';
import {inlineFinalCallable,inlineFinalReceiver} from './psu-callable52.js';
import {inlineLiteralArguments} from './psu-arguments52.js';
import {inlineLocalArgumentAliases} from './psu-alias52.js';
import {inlineNumericForBounds,inlineGenericForSetup} from './psu-for52.js';
import {foldCallField,foldCallIndex,inlineEventCallbacks} from './psu-callback52.js';
import {removeSelfAssignments,pruneUnusedRegisters} from './psu-prune52.js';
import {inlineDominatingConstants} from './psu-constant52.js';
import {inlineFieldReceivers} from './psu-receivers52.js';
import {nameKeyParameters} from './psu-roles52.js';
import {inlineStringTableStores} from './psu-string-stores52.js';
import {rename,applyEdits} from './variable-renamer.js';
import {verifyRenames} from './roundtrip.js';
import {walk} from './ast.js';

// Lua 5.2 reading aid. It does not infer missing calls, argument values, or
// original names. Register folding is limited to adjacent, uncaptured bindings;
// labels/jumps remain separate AST statements and are never crossed.
export function readablePsuLua52(source) {
  try {
    let code=source,parsed=parse(code,'lua52'),changes=0;
    if(!parsed.ok)return parsed;
    function accept(edits,identifierEdits=[]) {
      if(!edits.length)return true;
      const candidate=applyEdits(code,edits),next=parse(candidate,'lua52');
      if(!next.ok||!verifyRenames(parsed.ast,next.ast,identifierEdits))return false;
      code=candidate;parsed=next;changes+=edits.length;return true;
    }
    // The helpers mutate parsed.ast to represent the proposed edits before
    // structural comparison. Fail closed if their result cannot be verified.
    const stringStores=inlineStringTableStores(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(stringStores))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const methods=recoverMethodCalls(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(methods.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const reused=recoverReusedMethods(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(reused.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    for(let i=0;i<8;i++) {
      const folds=foldAdjacentRegisterFields(parsed.ast,analyzeBindings(parsed.ast),code);
      if(!folds.length)break;
      if(!accept(folds.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    }
    const stores=inlineResultStores(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(stores.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const directMethods=recoverDirectReceiverMethods(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(directMethods.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const callFields=foldCallField(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(callFields.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const indexCalls=foldCallIndex(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(indexCalls.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    for(let i=0;i<6;i++) {
      const eventCallbacks=inlineEventCallbacks(parsed.ast,analyzeBindings(parsed.ast),code);
      if(!eventCallbacks.length)break;
      if(!accept(eventCallbacks.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    }
    const lifetimes=splitRoleLifetimes(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(lifetimes.edits,lifetimes.identifierEdits))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const laterStringStores=inlineStringTableStores(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(laterStringStores))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const constants=inlineDominatingConstants(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(constants))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const loops=inlineNumericForBounds(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(loops))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const genericLoops=inlineGenericForSetup(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(genericLoops))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const arguments52=inlineLiteralArguments(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(arguments52))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const dead=removeOverwrittenLiterals(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(dead.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    for(let i=0;i<8;i++) {
      const folds=foldAdjacentRegisterFields(parsed.ast,analyzeBindings(parsed.ast),code);
      if(!folds.length)break;
      if(!accept(folds.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    }
    const secondStores=inlineResultStores(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(secondStores.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const callableStores=inlineCallableStores(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(callableStores.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const aliases=inlineLocalArgumentAliases(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(aliases.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    for(let i=0;i<4;i++) {
      const direct=inlineFinalCallable(parsed.ast,analyzeBindings(parsed.ast),code);
      if(!direct.length)break;
      if(!accept(direct.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    }
    const receivers=inlineFinalReceiver(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(receivers.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    for(let i=0;i<6;i++) {
      const fieldReceivers=inlineFieldReceivers(parsed.ast,analyzeBindings(parsed.ast),code);
      if(!fieldReceivers.length)break;
      if(!accept(fieldReceivers.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    }
    // Earlier folding can expose direct constructor arguments only after the
    // first lifetime pass. Revisit it once, then fold the newly local calls.
    const laterLifetimes=splitRoleLifetimes(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(laterLifetimes.edits,laterLifetimes.identifierEdits))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    for(let i=0;i<4;i++) {
      const direct=inlineFinalCallable(parsed.ast,analyzeBindings(parsed.ast),code);
      if(!direct.length)break;
      if(!accept(direct.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    }
    const self=removeSelfAssignments(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(self.map(x=>x.edit)))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const unused=pruneUnusedRegisters(parsed.ast,analyzeBindings(parsed.ast),code);
    if(!accept(unused))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const keyRoles=nameKeyParameters(parsed.ast,analyzeBindings(parsed.ast));
    if(!accept(keyRoles,keyRoles))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    const hints=rename(analyzeScopes(parsed.ast),analyzeBindings(parsed.ast),parsed.ast);
    if(!accept(hints.edits,hints.edits))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    // Reused registers do not have a single truthful role. Use neutral names
    // rather than claiming their unknown original variable names.
    const bindings=analyzeBindings(parsed.ast),used=new Set(),edits=[];
    walk(parsed.ast,n=>{if(n.type==='Identifier')used.add(n.name);});
    const pattern=/^(?:[LAB]\d+_\d+|v\d+|var_\d+)$/;
    let serial=1;
    for(const sym of bindings.symbols) {
      if(!pattern.test(sym.name))continue;
      const nodes=[sym.node,...sym.references.map(r=>r.node)];
      if(nodes.some(n=>n?.type!=='Identifier'||n.isLocal!==true||bindings.nodeSymbol.get(n)!==sym))continue;
      const stem=sym.kind==='parameter'?'parameter':sym.kind==='for'?'index':'value';
      let fresh;do{fresh=stem+serial++;}while(used.has(fresh));used.add(fresh);
      for(const node of nodes)edits.push({start:node.range[0],end:node.range[1],text:fresh});
    }
    if(!accept(edits,edits))return {ok:false,code:'OUTPUT_VALIDATION_FAILED'};
    return {ok:true,code,summary:{changes}};
  }catch{return {ok:false,code:'PROCESSING_FAILED'};}
}
