// Never silently truncate invalid instruction fields or chunk metadata.
function assertInteger(value, minimum, maximum, label) {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`Invalid Lua 5.1 ${label}`);
  }
}

function writeByte(parts, value) {
  const buffer = Buffer.allocUnsafe(1);
  assertInteger(value, 0, 255, "byte");
  buffer.writeUInt8(value);
  parts.push(buffer);
}

function writeInt32(parts, value) {
  const buffer = Buffer.allocUnsafe(4);
  buffer.writeInt32LE(value);
  parts.push(buffer);
}

function writeUInt32(parts, value) {
  const buffer = Buffer.allocUnsafe(4);
  assertInteger(value, 0, 0xffffffff, "uint32");
  buffer.writeUInt32LE(value);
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
  if (!Buffer.isBuffer(value)) {
    if (typeof value !== "string") throw new Error("Invalid Lua 5.1 string");
    for (let index = 0; index < value.length; index += 1) {
      if (value.charCodeAt(index) > 255) throw new Error("Invalid Lua 5.1 byte string");
    }
  }
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value, "latin1");
  writeSize(parts, bytes.length + 1);
  parts.push(bytes);
  writeByte(parts, 0);
}

function encodeInstruction(instruction) {
  assertInteger(instruction.opcode, 0, 37, "opcode");
  assertInteger(instruction.a, 0, 255, "A operand");
  const opcode = instruction.opcode;
  const a = instruction.a;
  if (instruction.mode === "ABC") {
    assertInteger(instruction.b, 0, 511, "B operand");
    assertInteger(instruction.c, 0, 511, "C operand");
    return (opcode | (a << 6) | (instruction.c << 14) | (instruction.b << 23)) >>> 0;
  }
  if (instruction.mode !== "ABx" && instruction.mode !== "AsBx") throw new Error("Invalid Lua 5.1 instruction mode");
  let bx;
  if (instruction.mode === "AsBx") {
    assertInteger(instruction.sbx, -131071, 131072, "sBx operand");
    bx = instruction.sbx + 131071;
  } else {
    assertInteger(instruction.bx, 0, 262143, "Bx operand");
    bx = instruction.bx;
  }
  return (opcode | (a << 6) | (bx << 14)) >>> 0;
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
  } else if (typeof value === "string") {
    writeByte(parts, 4);
    writeString(parts, value);
  } else {
    throw new Error("Invalid Lua 5.1 constant");
  }
}

function writeChunk(parts, chunk, sourceName, includeSource) {
  assertInteger(chunk.stackSize, 2, 255, "stack size");
  assertInteger(chunk.parameterCount, 0, chunk.stackSize, "parameter count");
  assertInteger(chunk.upvalueCount, 0, 255, "upvalue count");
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
  for (const proto of chunk.protos) writeChunk(parts, proto, sourceName, false);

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
