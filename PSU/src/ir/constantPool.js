function constantKey(value) {
  if (value === null) return "nil";
  if (typeof value === "number") {
    if (Number.isNaN(value)) return "number:nan";
    if (Object.is(value, -0)) return "number:-0";
  }
  return `${typeof value}:${String(value)}`;
}

function constantFields(instruction) {
  const fields = [];
  for (const field of ["a", "b", "c"]) {
    if (instruction[`constant${field.toUpperCase()}`]) fields.push(field);
  }
  return fields;
}

function usesRk(instruction, field) {
  if (!instruction[`constant${field.toUpperCase()}`]) return false;
  let kind = null;
  if (instruction.kind === "branch") {
    const operands = [instruction.left, instruction.right].filter(value => value?.field === field);
    return operands.some(value => value.type !== "register");
  }
  if (instruction.kind === "binary") kind = field === "b" ? instruction.left : field === "c" ? instruction.right : null;
  else if (instruction.kind === "gettable" || instruction.kind === "self") kind = field === "c" ? instruction.key : null;
  else if (instruction.kind === "settable") kind = field === "b" ? instruction.key : field === "c" ? instruction.value : null;
  return kind !== null && kind !== "register";
}

// Immediate operands are raw numeric field values when the decoder's constant
// flag is absent. Lua RK operands cannot encode such a number inline, so add it
// to the RK portion of the pool instead of treating it as a register index.
function rawImmediateFields(instruction) {
  if (instruction.kind === "branch") {
    return [instruction.left, instruction.right]
      .filter(value => value?.type === "immediate").map(value => value.field);
  }
  if (instruction.kind === "binary") {
    return [["b", instruction.left], ["c", instruction.right]]
      .filter(([, kind]) => kind === "immediate").map(([field]) => field);
  }
  if (instruction.kind === "gettable" || instruction.kind === "self") return instruction.key === "immediate" ? ["c"] : [];
  if (instruction.kind === "settable") return [instruction.key === "immediate" ? "b" : null, instruction.value === "immediate" ? "c" : null].filter(Boolean);
  return [];
}

export function rebuildConstantPool(chunk) {
  for (const value of chunk.constants) {
    if (value !== null && !["boolean", "number", "string"].includes(typeof value)) {
      throw new Error("Invalid PSU constant value");
    }
  }
  const orderedOldIndexes = [];
  const seenOldIndexes = new Set();

  function add(index, instruction = null, field = null) {
    if (!Number.isInteger(index) || index < 0 || index >= chunk.constants.length) {
      const location = instruction
        ? ` at ${chunk.path ?? "chunk"}:${instruction.pc} (${instruction.kind}.${field})`
        : "";
      throw new Error(`PSU instruction references an invalid constant${location}`);
    }
    if (!seenOldIndexes.has(index)) {
      seenOldIndexes.add(index);
      orderedOldIndexes.push(index);
    }
  }

  for (const instruction of chunk.instructions) {
    for (const field of constantFields(instruction)) {
      if (usesRk(instruction, field)) add(instruction[field], instruction, field);
    }
  }
  const immediateValues = [];
  for (const instruction of chunk.instructions) {
    for (const field of rawImmediateFields(instruction)) {
      if (instruction[`constant${field.toUpperCase()}`]) continue;
      const value = instruction[field];
      if (!Number.isSafeInteger(value)) throw new Error("Invalid PSU immediate operand");
      immediateValues.push(value);
    }
  }
  // RK operands are limited by distinct Lua constants, not by the number of
  // source indices that happen to carry the same value.
  const rkKeys = new Set(orderedOldIndexes.map(index => constantKey(chunk.constants[index])));
  for (const value of immediateValues) rkKeys.add(constantKey(value));
  if (rkKeys.size > 256) throw new Error("PSU prototype uses more than 256 RK constants");

  const constants = [];
  const valueMap = new Map();
  const indexMap = new Map();
  function addValue(value) {
    const key = constantKey(value);
    let index = valueMap.get(key);
    if (index === undefined) {
      index = constants.length;
      constants.push(value);
      valueMap.set(key, index);
    }
    return index;
  }
  // Put every RK constant first, including proven raw numeric immediates.
  for (const oldIndex of orderedOldIndexes) indexMap.set(oldIndex, addValue(chunk.constants[oldIndex]));
  for (const value of immediateValues) addValue(value);
  for (let oldIndex = 0; oldIndex < chunk.constants.length; oldIndex += 1) {
    indexMap.set(oldIndex, addValue(chunk.constants[oldIndex]));
  }
  // LOADK may originate from a raw decoded numeric field, not a pool index.
  for (const instruction of chunk.instructions) {
    if (instruction.kind !== "loadk") continue;
    const field = instruction.sourceField ?? "b";
    if (instruction[`constant${field.toUpperCase()}`]) continue;
    const value = instruction[field];
    if (!Number.isSafeInteger(value)) throw new Error("Invalid PSU literal operand");
    addValue(value);
  }

  return {
    constants,
    remap(oldIndex) {
      const index = indexMap.get(oldIndex);
      if (index === undefined) throw new Error("PSU constant remapping failed");
      return index;
    },
    rk(oldIndex) {
      const index = this.remap(oldIndex);
      if (index > 255) throw new Error("PSU RK constant is outside the Lua 5.1 range");
      return index + 256;
    },
    literal(value) {
      const index = valueMap.get(constantKey(value));
      if (index === undefined) throw new Error("PSU literal was not found in the constant pool");
      return index;
    },
    registerIndex(oldIndex) {
      if (!Number.isInteger(oldIndex) || oldIndex < 0 || oldIndex >= chunk.constants.length) {
        throw new Error("Invalid PSU register-index constant");
      }
      const value = chunk.constants[oldIndex];
      if (!Number.isInteger(value) || value < 0 || value >= 255) throw new Error("Unsupported PSU RK operand representation");
      return value;
    },
    immediate(value) {
      const index = valueMap.get(constantKey(value));
      if (index === undefined || index > 255) throw new Error("PSU RK immediate is outside the Lua 5.1 range");
      return index + 256;
    }
  };
}
