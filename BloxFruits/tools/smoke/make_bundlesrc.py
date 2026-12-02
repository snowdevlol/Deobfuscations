# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Arena Devs contributors
# Licence scope: see LICENSE at the repository root and BloxFruits/NOTICE.md.

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BUNDLE = os.path.join(HERE, "..", "..", "QuantumOnyx.lua")
TARGET = os.path.join(HERE, "bundlesrc.lua")


def main():
    with open(BUNDLE, encoding="utf-8") as handle:
        source = handle.read()
    marker = "=" * 6
    if "]" + marker + "]" in source:
        marker = "=" * 8
    with open(TARGET, "w", encoding="utf-8") as handle:
        handle.write("return [" + marker + "[\n" + source + "\n]" + marker + "]\n")
    print("wrote %s (%d bytes)" % (os.path.abspath(TARGET), os.path.getsize(TARGET)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
