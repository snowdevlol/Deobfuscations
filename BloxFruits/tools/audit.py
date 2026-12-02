# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Arena Devs contributors
# Licence scope: see LICENSE at the repository root and BloxFruits/NOTICE.md.

import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "rebuild")


def read(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as handle:
        return handle.read()


def main():
    ui_tabs = read("ui_tabs.luau")
    data = read("data.luau")
    config = read("config.luau")
    actions = read("actions.luau")
    ui = read("ui.luau")
    features = read("features.luau")

    modules = {}
    for entry in sorted(os.listdir(ROOT)):
        if entry.endswith(".luau"):
            modules[entry[:-5]] = read(entry)

    runtime = "\n".join(text for name, text in modules.items() if name not in ("data", "ui_tabs"))

    keys = set(
        re.findall(r'Create(?:Toggle|Dropdown|Slider|Textbox)\([^,]+,\s*(?:"[^"]*"|[^,]+),\s*"([A-Za-z_]\w*)"', ui_tabs)
    )
    keys |= set(re.findall(r"Settings\.([A-Za-z_]\w*)", ui_tabs))
    configured = set(re.findall(r"^\t\t?([A-Za-z_]\w*) = ", config, re.M))
    missing_keys = sorted(keys - configured)

    tables = re.findall(r"^\t(\w+) = \{", data, re.M)
    unused_tables = [name for name in tables if ("Data.%s" % name) not in runtime]

    referenced_actions = sorted(set(re.findall(r"Actions\.(\w+)", ui_tabs)))
    bound = set(re.findall(r'"(\w+)"', re.search(r"local ACTION_NAMES = \{(.*?)\n\}", ui, re.S).group(1)))
    dynamic = set(re.findall(r"(\w+) = \{ Island = ", actions))
    missing_actions = [
        name
        for name in referenced_actions
        if name not in bound
        and name not in dynamic
        and not re.search(r"function Actions[:.]%s\(" % name, actions)
    ]

    module_refs = sorted(set(re.findall(r"Module\._?(\w+)", ui_tabs)))
    missing_module = [
        name
        for name in module_refs
        if not re.search(r"Module\._?%s\s*=" % name, modules.get("module", ""))
        and not re.search(r"function Module[.:]%s\(" % name, modules.get("module", ""))
    ]

    handlers = len(re.findall(r"^\t\w+ = function\(self\)", features, re.M))
    targets = len(re.findall(r"^\t\w+ = \{ Island = ", features, re.M))

    pool_path = os.path.join(ROOT, "..", "extracted_remote_actions.txt")
    pool = set()
    if os.path.exists(pool_path):
        for line in open(pool_path, encoding="utf-8"):
            if not line.startswith("#"):
                pool.add(line.split("\t")[0])
    invented = []
    if pool:
        actions_used = set()
        for name, source in modules.items():
            for match in re.finditer(
                r':(?:invoke|fire)\("(?:CommF|CommE|Kitsune|Craft|DragonHunter|Validator|DungeonNPC)",\s*"([^"]+)"',
                source,
            ):
                actions_used.add(match.group(1))
        invented = sorted(action for action in actions_used if action not in pool)

    checks = [
        ("remote actions not found in the extracted pool", invented),
        ("UI setting keys missing from config", missing_keys),
        ("Data tables not used by any module", unused_tables),
        ("UI actions with no implementation", missing_actions),
        ("Module fields referenced by the UI but missing", missing_module),
    ]

    failures = 0
    for title, problems in checks:
        if problems:
            failures += len(problems)
            print("FAIL  %s: %d" % (title, len(problems)))
            for problem in problems:
                print("        " + str(problem))
        else:
            print("ok    %s: 0" % title)

    print("info  UI keys            : %d" % len(keys))
    print("info  Data tables        : %d" % len(tables))
    print("info  UI actions         : %d" % len(referenced_actions))
    print("info  feature handlers   : %d closures + %d data targets" % (handlers, targets))
    print("info  modules            : %d" % len(modules))
    print("info  extracted actions  : %d" % len(pool))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
