"""
Generates roblox_api.luau (enums with values, class hierarchy, member kinds and property types)
from the shared API schema used by both .l and .l15d.

Run once: py gen_roblox.py
An explicit API dump can still be imported with py gen_roblox.py path/to/Full-API-Dump.json.
"""
import json
import os
import re
import sys
import urllib.request
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
URL = "https://raw.githubusercontent.com/MaximumADHD/Roblox-Client-Tracker/roblox/Full-API-Dump.json"


def main():
    if len(sys.argv) == 1:
        shared = os.path.abspath(os.path.join(HERE, "..", "..", "dumper", "sync-api-metadata.mjs"))
        subprocess.run(["node", shared], check=True)
        return
    if len(sys.argv) > 1:
        with open(sys.argv[1], encoding="utf-8") as f:
            dump = json.load(f)
    else:
        with urllib.request.urlopen(URL) as r:
            dump = json.loads(r.read().decode("utf-8"))

    schema = {"version": "imported-api-" + str(dump.get("Version", "unknown")), "classes": {}, "enums": {}}
    for enum in dump["Enums"]:
        schema["enums"][enum["Name"]] = {item["Name"]: item["Value"] for item in enum["Items"]}
    for cls in dump["Classes"]:
        members = {}
        for member in cls.get("Members", []):
            row = {"kind": member["MemberType"], "security": member.get("Security"), "tags": member.get("Tags", [])}
            if row["kind"] == "Property":
                row["valueType"] = member.get("ValueType", {}).get("Name", "Variant")
                row["valueCategory"] = member.get("ValueType", {}).get("Category")
            elif row["kind"] == "Function":
                row["returnType"] = member.get("ReturnType", {}).get("Name", "nil")
                row["returnCategory"] = member.get("ReturnType", {}).get("Category")
                row["parameters"] = [{"name": parameter["Name"], "type": parameter.get("Type", {}).get("Name", "Variant")}
                                     for parameter in member.get("Parameters", [])]
            members[member["Name"]] = row
        schema["classes"][cls["Name"]] = {"superclass": cls.get("Superclass"), "tags": cls.get("Tags", []), "members": members}
    dumper = os.path.abspath(os.path.join(HERE, "..", "..", "dumper"))
    with open(os.path.join(dumper, "fixtures", "roblox_api_schema.json"), "w", encoding="utf-8") as output:
        json.dump(schema, output)
    subprocess.run(["node", os.path.join(dumper, "sync-api-metadata.mjs")], check=True)


if __name__ == "__main__":
    main()
