# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Arena Devs contributors
# Licence scope: see LICENSE at the repository root and BloxFruits/NOTICE.md.

import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "rebuild")
OUTPUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "QuantumOnyx.lua")

HEADER = """print("[QuantumOnyx] bundle loading")
local __modules = {{}}
local __cache = {{}}

local function __require(name)
	local cached = __cache[name]
	if cached ~= nil then
		return cached
	end
	local factory = __modules[name]
	if not factory then
		error("module not found: " .. tostring(name))
	end
	local value = factory()
	__cache[name] = value
	return value
end
"""


def module_names():
	names = []
	for entry in sorted(os.listdir(ROOT)):
		if entry.endswith(".luau"):
			names.append(entry[:-5])
	return names


def rewrite(source):
	source = re.sub(r"require\(script\.Parent\.(\w+)\)", r'__require("\1")', source)
	source = re.sub(r"require\(script\.(\w+)\)", r'__require("\1")', source)
	return source


def main():
	names = module_names()
	if "init" not in names:
		raise SystemExit("init.luau is missing")
	ordered = [name for name in names if name != "init"] + ["init"]
	chunks = [HEADER]
	for name in ordered:
		with open(os.path.join(ROOT, name + ".luau"), encoding="utf-8") as handle:
			body = rewrite(handle.read())
		if "__require(" not in body and "return" not in body:
			raise SystemExit("module returned nothing: " + name)
		chunks.append('__modules["%s"] = function()\n%s\nend\n' % (name, body.rstrip()))
	chunks.append('return __require("init")\n')
	bundle = "\n".join(chunks)
	with open(OUTPUT, "w", encoding="utf-8") as handle:
		handle.write(bundle)
	leftover = bundle.count("script.Parent") + bundle.count("require(script")
	print("modules : %d" % len(ordered))
	print("bytes   : %d" % len(bundle))
	print("lines   : %d" % bundle.count("\n"))
	print("leftover script references: %d" % leftover)
	print("output  : %s" % os.path.abspath(OUTPUT))


if __name__ == "__main__":
	sys.exit(main())
