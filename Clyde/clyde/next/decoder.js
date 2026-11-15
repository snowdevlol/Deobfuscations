// Clyde Next — Protection layer decoder.
// Extracts decoded K table, code array, and opcode map from Clyde-obfuscated
// Lua source. Reuses safe, pure data-extraction utilities from the legacy
// engine. Does NOT perform any decompilation — only unpacks the protection
// layer so Clyde Next can build its own IR from the decoded bytecode.
//
// Follows the same decoder cascade as the legacy engine but stops at the
// decoded bytecode stage (no lift2/liftChunk call).

'use strict';

const {
  detectClyde, invertStackVM, invertStackSiteNormal, invertStackMax,
  decodeMaximumStub, decodeClydeMaxPacked,
} = require('../../clyde_static_deob.js');

const STACK_ARGCNT = {
  4:1,5:1,6:1,7:1,8:1,30:1,31:1,32:1,33:1,34:1,35:1,37:1,38:1,39:2,
  40:1,41:1,42:1,43:1,44:1,45:1,47:1,49:1,50:1,52:1,53:2,54:1,55:1,
  56:3,57:3,58:3,59:3,60:2,61:2,62:3,63:3,65:1,66:2,67:1,76:1,
};

function opcodeName(op) {
  const NAMES = {
    0:'NOP',1:'PUSH_NIL',2:'PUSH_TRUE',3:'PUSH_FALSE',4:'PUSH_K',5:'LOAD_L',
    6:'STORE_L',7:'LOAD_G',8:'STORE_G',9:'ADD',10:'SUB',11:'MUL',12:'DIV',
    13:'MOD',14:'POW',15:'CONCAT',16:'EQ',17:'NE',18:'LT',19:'LE',20:'GT',
    21:'GE',22:'AND',23:'OR',24:'NOT',25:'UNM',26:'LEN',27:'NEW_TABLE',
    28:'GET_TABLE',29:'SET_TABLE',30:'CALL',31:'RETURN',32:'JMP',33:'JMP_F',
    34:'POP',35:'CLOSURE',36:'DUP',37:'LOAD_UPVAL',38:'STORE_UPVAL',39:'CALL_MULTI',
    40:'LOAD_VARARG',41:'TAILCALL',42:'FORPREP',43:'FORLOOP',44:'CONCAT_MULTI',
    45:'PUSH_NILS',46:'MARK',47:'CALL_DYNAMIC',48:'IDIV',49:'CLOSE_UPVAL',
    50:'SETLIST',51:'SWAP',52:'NAMECALL',53:'TFOR',54:'PCALL',55:'XPCALL',56:'ITER_PREP',
    57:'SO_ADD_LLL',58:'SO_SUB_LLL',59:'SO_MUL_LLL',60:'SO_LOADK_L',61:'SO_MOVE_LL',
    62:'SO_ADD_LLK',63:'SO_CONCAT_LLL',64:'SO_TOP',65:'SO_STACKREAD',66:'SO_BXOR',67:'CTX_LOAD',
  };
  return NAMES[op] || `OP_${op}`;
}

// Decode a Clyde-obfuscated Lua source into decoded bytecode components.
// Returns { ok, K, code, opMap, strings, mode, error }.
//   K    — constant pool (array of strings/numbers)
//   code — decoded instruction array (opcode + operands flattened)
//   opMap — shuffled opcode value → canonical opcode mapping
//   strings — decoded string constants
//   mode — detection mode string
function decodeClydeSource(content) {
  const det = detectClyde(content);
  if (!det || !det.isClyde) {
    return { ok: false, error: 'Not Clyde obfuscated source', mode: null };
  }

  let inv = null;
  let mode = det.mode;

  // Try the same cascade as the legacy engine
  if (det.mode === 'stack-vm' || det.mode === 'stack-max-v2') {
    // 1. Site Normal path
    try {
      const siteNormal = invertStackSiteNormal(content);
      if (siteNormal.ok) {
        inv = siteNormal;
        mode = 'stack-vm-static';
      }
    } catch (_) {}

    // 2. Stack VM path
    if (!inv || !inv.ok) {
      try {
        inv = invertStackVM(content);
        if (inv.ok) mode = 'stack-vm-static';
      } catch (_) {}
    }

    // 3. Stack Max path (this is what ProtectH uses)
    if (!inv || !inv.ok) {
      try {
        inv = invertStackMax(content);
        if (inv.ok) mode = 'stack-max-static';
      } catch (_) {}
    }

    // 4. Maximum stub path
    if (!inv || !inv.ok) {
      try {
        const siteMax = decodeMaximumStub(content);
        if (siteMax && siteMax.ok) {
          // decodeMaximumStub returns an inner payload, not decoded bytecode
          // Clyde Next doesn't yet support inner VM lift
          return { ok: false, error: 'Maximum stub decoded but inner VM lift not yet supported', mode: det.mode };
        }
      } catch (_) {}
    }

    // 5. Max packed path
    if (!inv || !inv.ok) {
      try {
        const packed = decodeClydeMaxPacked(content);
        if (packed && packed.ok) {
          return { ok: false, error: 'Max packed decoded but inner VM lift not yet supported', mode: det.mode };
        }
      } catch (_) {}
    }
  }

  if (!inv || !inv.ok) {
    return { ok: false, error: 'No Clyde decoder succeeded', mode: det.mode };
  }

  // Build opcode map: shuffled value → canonical opcode
  const opMap = {};
  let hasOpMap = false;
  if (inv.opMap) {
    for (const [shuffled, canonical] of Object.entries(inv.opMap)) {
      opMap[parseInt(shuffled, 10)] = canonical;
      hasOpMap = true;
    }
  }

  // Remap code using opMap. If opMap is empty, code is already canonical.
  let remapped = [];
  if (inv.code) {
    if (hasOpMap) {
      remapped = remapCode(inv.code, opMap);
    } else {
      remapped = [...inv.code];
    }
  }

  return {
    ok: true,
    K: inv.K || [],
    code: remapped,
    opMap,
    strings: inv.K.filter(v => typeof v === 'string'),
    mode,
    raw: inv,
  };
}

// Remap shuffled opcode values to canonical opcodes in a flat code array.
function remapCode(code, opMap) {
  const out = [];
  let i = 0;
  while (i < code.length) {
    const sOp = code[i++];
    const base = opMap === null ? sOp : opMap[sOp];
    if (base === undefined) {
      out.push(sOp);
      i += (STACK_ARGCNT[sOp] ?? 0);
      continue;
    }
    const argc = STACK_ARGCNT[base] ?? 0;
    out.push(base);
    for (let k = 0; k < argc; k++) out.push(code[i + k]);
    i += argc;
  }
  return out;
}

// Maximum V2 fallback decoding.
// When Clyde Next's own decoders fail, try the legacy Maximum V2 pipeline
// to extract decoded output. Uses legacy decoder functions as a backend
// without modifying the legacy engine.
//
// Returns { ok, mode, maxOutput } where maxOutput is Lua source text
// from liftMaskedCore or the legacy deobfuscator.
function decodeMaximumV2(content) {
  const legacy = require('../../clyde_static_deob.js');
  const {
    decodeMaximumStub, peelStub, peelNested, peelCipher,
    liftMaskedCore, deobfuscateClyde,
  } = legacy;

  // Path 1: decodeMaximumStub → peelNested → peelCipher → liftMaskedCore
  try {
    const stub = decodeMaximumStub(content);
    if (stub.ok) {
      const payload = Buffer.from(stub.payload.data || stub.payload).toString('utf8');
      const nested = peelNested(payload);
      if (nested.ok) {
        const cipher = peelCipher(nested.inner);
        if (cipher.ok) {
          const masked = liftMaskedCore(cipher.inner);
          if (masked.ok) {
            return { ok: true, mode: 'stack-max-inner-static', maxOutput: masked.output };
          }
        }
      }
    }
  } catch (_) {}

  // Path 2: peelStub → peelNested → peelCipher → liftMaskedCore
  try {
    const st = peelStub(content);
    if (st.ok) {
      const nested = peelNested(st.inner);
      if (nested.ok) {
        const cipher = peelCipher(nested.inner);
        if (cipher.ok) {
          const masked = liftMaskedCore(cipher.inner);
          if (masked.ok) {
            return { ok: true, mode: 'stack-max-inner-static', maxOutput: masked.output };
          }
        }
      }
    }
  } catch (_) {}

  // Path 3: Full legacy deobfuscator as final fallback
  try {
    const result = deobfuscateClyde(content);
    if (result.success && result.output) {
      return { ok: true, mode: result.stats ? result.stats.mode : 'legacy-fallback', maxOutput: result.output };
    }
  } catch (_) {}

  return { ok: false, error: 'Maximum V2 decoding failed' };
}

module.exports = { decodeClydeSource, opcodeName, remapCode, STACK_ARGCNT, decodeMaximumV2 };
