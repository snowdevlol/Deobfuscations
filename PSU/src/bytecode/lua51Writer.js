function writeByte(parts, value) {
  const buffer = Buffer.allocUnsafe(1);
  buffer.writeUInt8(value & 0xff);
  parts.push(buffer);
}

function writeInt32(parts, value) {
  const buffer = Buffer.allocUnsafe(4);
  buffer.writeInt32LE(value);
  parts.push(buffer);
}

function writeUInt32(parts, value) {
  const buffer = Buffer.allocUnsafe(4);
  buffer.writeUInt32LE(value >>> 0);
  parts.push(buffer);
}

function writeSize(parts, value) {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64LE(BigInt(value));
  parts.push(buffer);
}

function writeNumber(parts, value) {
  const buffer = Buffer.allocUnsafe(8);
  buffer.writeDoubleLE(value);
  parts.push(buffer);
}

function writeString(parts, value) {
  if (value === null) {
    writeSize(parts, 0);
    return;
  }
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value, "latin1");
  writeSize(parts, bytes.length + 1);
  parts.push(bytes);
  writeByte(parts, 0);
}

// Reject malformed operands instead of silently wrapping them into different
// instructions. Bounds validation does not prove the lifted VM's semantics.
const modes = ["ABC", "ABx", "ABC", "ABC", "ABC", "ABx", "ABC", "ABx", "ABC", "ABC", "ABC", "ABC", "ABC", "ABC", "ABC", "ABC", "ABC", "ABC", "ABC", "ABC", "ABC", "ABC", "AsBx", "ABC", "ABC", "ABC", "ABC", "ABC", "ABC", "ABC", "ABC", "AsBx", "AsBx", "ABC", "ABC", "ABC", "ABx", "ABC"];
function integer(value, min, max, what) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`Invalid Lua 5.1 ${what}`);
}
function encodeInstruction(instruction) {
  if (!instruction || !Number.isInteger(instruction.opcode) || instruction.opcode < 0 || instruction.opcode >= modes.length || modes[instruction.opcode] !== instruction.mode)
    throw new Error("Invalid Lua 5.1 opcode or instruction mode");
  integer(instruction.a, 0, 255, "A operand");
  if (instruction.mode === "ABC") {
    integer(instruction.b, 0, 511, "B operand");
    integer(instruction.c, 0, 511, "C operand");
    if (instruction.opcode === 34 && instruction.c === 0) throw new Error("Unsupported Lua 5.1 SETLIST extra word");
  } else if (instruction.mode === "AsBx") integer(instruction.sbx, -131071, 131071, "jump offset");
  else integer(instruction.bx, 0, 262143, "Bx operand");
  const opcode = instruction.opcode & 0x3f;
  const a = instruction.a & 0xff;
  if (instruction.mode === "ABC") {
    return (
      opcode |
      (a << 6) |
      ((instruction.c & 0x1ff) << 14) |
      ((instruction.b & 0x1ff) << 23)
    ) >>> 0;
  }
  const bx = instruction.mode === "AsBx"
    ? instruction.sbx + 131071
    : instruction.bx;
  return (opcode | (a << 6) | ((bx & 0x3ffff) << 14)) >>> 0;
}

function writeConstant(parts, value) {
  if (value === null) {
    writeByte(parts, 0);
  } else if (typeof value === "boolean") {
    writeByte(parts, 1);
    writeByte(parts, value ? 1 : 0);
  } else if (typeof value === "number") {
    writeByte(parts, 3);
    writeNumber(parts, value);
  } else if (typeof value === "string" || Buffer.isBuffer(value)) {
    if (typeof value === "string" && [...value].some(char => char.charCodeAt(0) > 255)) throw new Error("Invalid non-Latin-1 Lua byte string");
    writeByte(parts, 4);
    writeString(parts, value);
  } else throw new Error("Unsupported Lua 5.1 constant");
}

function writeChunk(parts, chunk, sourceName, includeSource, depth = 0) {
  if (depth > 100 || !chunk || !Array.isArray(chunk.instructions) || !Array.isArray(chunk.constants) || !Array.isArray(chunk.protos)) throw new Error("Invalid Lua 5.1 prototype");
  integer(chunk.upvalueCount, 0, 255, "upvalue count");
  integer(chunk.parameterCount, 0, 255, "parameter count");
  integer(chunk.stackSize, 2, 250, "stack size");
  if (chunk.parameterCount > chunk.stackSize || typeof chunk.isVararg !== "boolean") throw new Error("Invalid Lua 5.1 prototype header");
  for (const array of [chunk.instructions, chunk.constants, chunk.protos]) integer(array.length, 0, 1000000, "prototype length");
  for (let pc = 0; pc < chunk.instructions.length; pc++) {
    const ins = chunk.instructions[pc];
    if (ins?.mode === "AsBx" && Number.isInteger(ins.sbx) && (pc + 1 + ins.sbx < 0 || pc + 1 + ins.sbx >= chunk.instructions.length)) throw new Error("Invalid Lua 5.1 jump target");
  }
  writeString(parts, includeSource ? sourceName : null);
  writeInt32(parts, 0);
  writeInt32(parts, 0);
  writeByte(parts, chunk.upvalueCount);
  writeByte(parts, chunk.parameterCount);
  writeByte(parts, chunk.isVararg ? 2 : 0);
  writeByte(parts, chunk.stackSize);

  writeInt32(parts, chunk.instructions.length);
  for (const instruction of chunk.instructions) {
    writeUInt32(parts, encodeInstruction(instruction));
  }

  writeInt32(parts, chunk.constants.length);
  for (const constant of chunk.constants) writeConstant(parts, constant);

  writeInt32(parts, chunk.protos.length);
  for (const proto of chunk.protos) writeChunk(parts, proto, sourceName, false, depth + 1);

  writeInt32(parts, 0);
  writeInt32(parts, 0);
  writeInt32(parts, 0);
}

export function writeLua51Chunk(root, sourceName = "@psu") {
  const parts = [
    Buffer.from([
      0x1b, 0x4c, 0x75, 0x61,
      0x51,
      0,
      1,
      4,
      8,
      4,
      8,
      0
    ])
  ];
  writeChunk(parts, root, sourceName, true);
  return Buffer.concat(parts);
}
