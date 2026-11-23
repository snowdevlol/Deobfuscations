'use strict';
// A disposable child running only the trusted vendored parser in Lua/WASM.
// Submitted Luau bytecode is data; it is never loaded as executable code.
const fs = require('node:fs');
const path = require('node:path');
const {LuaFactory} = require('wasmoon');
(async () => {
  const bytes = fs.readFileSync(0);
  if (!bytes.length || bytes.length > 4 * 1024 * 1024) throw new Error('bytecode input limit');
  const moduleSource = fs.readFileSync(path.join(__dirname, '../vendor/luau-decompiler/decompiler.lua'), 'utf8');
  const engine = await new LuaFactory().createEngine();
  try {
    // This filesystem exists inside the WASM module only, not on the host.
    engine.cmodule.module.FS.writeFile('/input.luauc', bytes);
    const script = `local f=assert(io.open('/input.luauc','rb')); local bytes=f:read('*a'); f:close()
      io=nil; os=nil; package=nil; debug=nil; arg=nil; dofile=nil; loadfile=nil; load=nil
      local dec=(function()\n${moduleSource}\nend)()
      local source,info=dec.decompile(bytes,{header=false,strict_trailing=true,
        max_bytes=4194304,max_strings=65536,max_string_bytes=4194304,max_protos=10000,
        max_instructions=500000,max_constants=200000,max_table_entries=200000,
        max_debug_entries=200000,max_nodes=500000,max_work=5000000,max_depth=100,
        max_expression_depth=100,max_function_expansions=10000,max_output_bytes=8388608})
      return {source=source,version=info.version,warnings=table.concat(info.warnings,'; ')}`;
    const result = await engine.doString(script);
    if (typeof result?.source !== 'string' || !Number.isInteger(result.version) || typeof result.warnings !== 'string') throw new Error('invalid parser result');
    process.stdout.write(JSON.stringify(result));
  } finally { engine.global.close(); }
})().catch(() => { process.stderr.write('Luau bytecode could not be decompiled.\n'); process.exitCode = 1; });
