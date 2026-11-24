# IronBrew cleaner

The bot runs this worker after either engine on source files up to 1 MiB. It infers descriptive names for generated **local bindings and parameters** from source usage. These are not recovered original names. It will not rename globals, labels, members, literals or comments. The worker reparses Lua 5.1/5.2 and compares syntax, binding identities and exact non-identifier text before accepting changes. If parsing, validation, the time limit, or the worker fails, the input output is retained unchanged. No Lua is executed.

The Editon engine already uses the package's bundled `unluac.jar`; the cleaner does not run decompiled code, repair placeholders or claim equivalence with the input VM. Large outputs and global registers left by unluac may remain unchanged.
