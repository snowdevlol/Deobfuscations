// SPDX-License-Identifier: AGPL-3.0-only
"use strict";
const fs = require("fs");
const path = require("path");
const parse = require(path.join(process.argv[2], "src/Vendor/luaparse"));
const dir = process.argv[3];
const list = JSON.parse(fs.readFileSync(path.join(dir, "to_parse.json")));
for (const sample of list) {
  for (const key of ["source", "candidate"]) {
    try {
      sample[key + "_ast"] = parse.parse(sample[key], {
        luaVersion: "5.1", comments: false, encodingMode: "pseudo-latin1"
      });
    } catch (error) {
      sample[key + "_error"] = String(error);
    }
  }
}
fs.writeFileSync(path.join(dir, "asts.json"), JSON.stringify(list));
