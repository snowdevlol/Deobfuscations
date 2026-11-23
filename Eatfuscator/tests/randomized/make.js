// SPDX-License-Identifier: AGPL-3.0-only
"use strict";
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
const dir = process.argv[3];
const { obfuscate } = require(path.join(root, "src/Core/obfuscate"));
const { getLayout } = require(path.join(root, "src/Vm/Image/opcodes"));
const samples = JSON.parse(fs.readFileSync(path.join(dir, "input.json")));

delete process.env.EAT_DUMP_IMAGE;
for (let i = 0; i < samples.length; i++) {
  const sample = samples[i];
  const dest = path.join(dir, String(i).padStart(3, "0"));
  process.env.EAT_DUMP_BC = dest + ".bc";
  try {
    const artifact = obfuscate(sample.source, { seed: sample.seed, compileGuard: false });
    const layout = getLayout();
    sample.layout = ["op", "a", "b", "c"].map(k => Math.log2(layout[k]) / 8);
    fs.writeFileSync(dest + ".lua", artifact);
  } catch (error) {
    sample.generation_error = String(error.stack || error);
  }
}
fs.writeFileSync(path.join(dir, "generated.json"), JSON.stringify(samples, null, 2));
