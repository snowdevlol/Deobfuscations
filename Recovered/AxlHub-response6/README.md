# Partial static recovery: Axl Hub / Blox Fruits sample

Input: `response-6.txt`, SHA-256 `e97bcfe6357b887639e97e44c6aada118686a3ba052b7384ac500c140f857f22`.

The sample contains strings identifying Axl Hub and Blox Fruits. It uses a numeric-state dispatcher and a custom encoded constant pool; the exact obfuscator fork is not independently verified. The analysis was static: the submitted script was not executed.

- `decoded-constants.partial.luau`: 5,928 decoded indexed string entries. All encoded length prefixes were checked.
- `embedded-aim-hook.partial.luau`, `embedded-skill-hook.partial.luau`, `embedded-fast-gun.partial.luau`: three Lua/Luau source strings embedded in the pool, extracted after a non-execution barrier (terminal whitespace trimmed). Their presence does not prove that they execute on every path.
- `vm-inlined.partial.luau`: the original VM-shaped program with 20,437 literal indexed pool reads replaced with decoded strings, plus whitespace formatting and a non-execution barrier. This is an analysis view, **not** a verified equivalent: substitutions remove lazy lookup side effects and the VM control flow is not lifted.
- `whole-script-lift.candidate.txt`: a static lifting attempt spanning 13,882 VM blocks and 1,502 functions. It has 27 unstructured-loop and 6 multiple-loop-exit warnings and does not pass Luau syntax or Lua 5.3 goto scope checks. The generated text is an unverified non-executable candidate, not full decryption.
- `vm-basic-blocks.partial.luau`: 13,886 dispatcher leaves extracted as inert comments and indexed by state interval for manual analysis. The VM registers and branch logic remain; this is not a decompiler output.
- `entry-analysis.partial.luau`: a manual reading of the initial entry path, including one possible environment/error-message check. It does not establish a bypass.
- `ui-misc.manual.partial.luau`: a manually reconstructed subset of Misc UI configuration and callback entry effects, with VM state numbers. Unknown callback behavior remains explicitly unresolved.

The VM was not devirtualized, and the original full source was not recovered. These files are not runnable replacements. Syntax parsing passed for the `.luau` artifacts; this is not a behavioral or safety test. The input contains external URL references; these were not fetched or executed during the analysis.
