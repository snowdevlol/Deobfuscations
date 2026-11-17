# Lua/Luau Renamer

A local Python tool for conservative, evidence-based renaming of obfuscated locals. It analyzes input as text and does not execute it. Python 3.10+ is required; runtime uses only the standard library.

```sh
cd Renamer
python Renamer.py .rename input.lua
python Renamer.py input.luau -o output.luau
python Renamer.py input.lua --preserve-names
python Renamer.py input.lua --rename-all-eligible
python Renamer.py input.lua --cleanup
python Renamer.py --help
python -m unittest discover -s tests -v
```

Without `-o`, output is written alongside the input as `<name>_renamed.<extension>`. In-place output is rejected. If validation fails, no output is written. `--preserve-names` disables renaming; `--rename-registers` describes the default. `--rename-all-eligible` also permits high-confidence generic locals. `--cleanup` independently removes only unused, uninitialized local declarations.

Names are inferred from scopes, limited data flow and type/Roblox clues; they are not guaranteed original names. Rename validation compares token edits and resolved bindings before accepting changes, but the lexer and structural parser are **not a complete Luau parser**. Uncommon syntax or complex statements can be ambiguous. Static checks are not a substitute for the official Luau compiler or Roblox testing. Review important output; Termux/Android ARM64 was not verified. Optional Tree-sitter grammar tests skip if their dependencies are absent.

The Discord bot has a separate Luau Tree-sitter renamer and uses StyLua for formatting. `.format` formats without renaming; `.rename` performs a guarded rename followed by formatting. The Luau path protects names used in type expressions, follows computed table keys, and handles Unicode offsets in the tested cases. Original names or calls that are absent from the input cannot be recovered reliably. Run the Python tests with `LUAU_EXECUTABLE` set to the official Luau CLI to include the trusted runtime comparison.
