# Trusted, synthetic differential tests

These files are test programs written for this repository, not recovered samples. `test_behavior_synthetic.py` executes them and their cleaned equivalents in fresh Lua 5.4 runtimes. They return a flat observation tuple (including `nil` and arity), and assertions capture the specific local behavior under test. The harness also executes two generated synthetic IR programs against hand-written references. The input set is fixed: do not feed it user-provided Lua or generated sample output. Lupa and the instruction budget are not a security boundary.

| Fixture | Direct observations |
| --- | --- |
| Test_Tuple | multiple returns, trailing/interior nil, argument count |
| Test_Closures | shared and independent captured state |
| Test_Tables | mutation, aliasing, remove and count on a synthetic table |
| Test_Metatables | lookup/write callbacks, order, metatable identity |
| Test_ControlFlow | short circuit, error, effects |
| Test_Strings | binary strings and embedded nil bytes |
| Test_Luau | Lua-compatible vararg subset only; not a Luau runtime |
| Test_Behavior | method receiver, arguments, mutation, errors and returns |

These cases test cleanup; only the two separate IR cases test reconstruction. They cannot prove arbitrary Goofy or Luau equivalence, and do not compare the user's original and obfuscated program. No Roblox APIs are executed.
