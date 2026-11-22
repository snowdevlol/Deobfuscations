// Conservative recovery for exact, single-operation handlers only. Unknown
// handlers may contain effects not represented in a fragment of their text;
// instruction type or a substring is not sufficient evidence for their meaning.
function recoverDirectOperation(text) {
  if (/^R\[I\.A\]\[I\.B\]=R\[I\.C\]$/.test(text)) {
    return { kind: "settable", key: "register", value: "register" };
  }
  if (/^R\[I\.A\]=R\[I\.B\]\[I\.C\]$/.test(text)) {
    return { kind: "gettable", key: "register" };
  }
  if (/^ENV\[I\.B\]=R\[I\.A\]$/.test(text)) return { kind: "setglobal" };
  if (/^R\[I\.A\]=U\[I\.B\]$/.test(text)) return { kind: "getupvalue" };
  if (/^U\[I\.B\]=R\[I\.A\]$/.test(text)) return { kind: "setupvalue" };
  if (/^R\[I\.A\]=\(I\.B~=0\)$/.test(text)) return { kind: "loadbool" };
  if (/^R\[I\.A\]=\(#R\[I\.B\]\)$/.test(text)) return { kind: "len" };
  if (/^R\[I\.A\]=\(notR\[I\.B\]\)$/.test(text)) return { kind: "not" };
  if (/^R\[I\.A\]=\(-R\[I\.B\]\)$/.test(text)) return { kind: "unm" };
  if (/^R\[I\.A\]=\{nil\}$/.test(text)) return { kind: "newtable" };
  return null;
}

function recoverBinary(text) {
  const match = /^R\[I\.A\]=\(?(R\[I\.B\]|I\.B)([+\-*/%^])(R\[I\.C\]|I\.C)\)?$/.exec(text);
  if (!match) return null;
  return {
    kind: "binary",
    operator: match[2],
    left: match[1].startsWith("R[") ? "register" : "immediate",
    right: match[3].startsWith("R[") ? "register" : "immediate"
  };
}

export function recoverUnknownInstruction(instruction) {
  if (instruction.kind !== "unknown" || instruction.unresolved === true) return instruction;
  const text = instruction.normalized ?? instruction.handler ?? "";
  const operation = recoverDirectOperation(text) ?? recoverBinary(text);
  return operation ? { ...instruction, ...operation } : instruction;
}
