# PSU Environment Logger

The retired `.psulog` Discord command is no longer exposed. Its internal
`runPsuLogger` test harness accepts a **Luau source file**, intended for a
PSU-protected wrapper, executes it inside bubblewrap, and returns one JSON
observation report. It does not run `.psu`, unluac, the PSU AST evaluator,
or the decompiler, and does not modify their output. The integrated `.psu`
runtime step instead follows [the PSU integration documentation](ORIGIN.md)
and does not use this bubblewrap harness. It never promises to recover
source, the original names of local variables, or every code path.

PSU mode uses the Arena Env Luau recorder with additional observation points for
missing global names, string property reads on fake proxies, `getfenv`/`getgenv`
calls, and `rawget` calls on the simulated environment. For `rawget`, only the
key and nil/non-nil status are recorded; its value is not guessed. Executed
proxy calls, arguments, sets, prints, and errors are logged by Arena Env. A
property-read event may also originate in the mock itself; proxy paths and
returns can contain synthetic names and values, not real Roblox state. Missing
globals return nil; the logger does not invent executor APIs. Ordinary reads of
existing environment entries, local variables, calls through another `rawget`
reference, reads of other tables, and unexecuted branches are not captured. The
missing-global metatable and `rawget` wrapper change function identity and may
affect programs which inspect or change their environment; error,
anti-tamper checks, unsupported APIs, time limits, and untriggered callbacks
can prevent observation. There is no real Roblox client, no HTTP fetch and no
live remote calls. The trace (including its rendered text) is not replay-safe.

The report's `kind` is `psu-environment-observation`, it is always marked
`partial`, and embeds the existing `arena-env-trace` JSON with status, limits,
observed event counts, and synthetic behavior disclaimers. The `observations`
section groups recorded names and calls, points to their first event sequence,
and explicitly limits unique entries. Counts refer only to recorded events; the
full trace remains available separately. An empty/incomplete trace is not evidence
of successful deobfuscation. JSON strings can contain untrusted input and must
be treated as data.

With the internal harness option `exploreEvents`, the recorder re-runs the input in fresh workers
inside the same sandbox for up to four registered callbacks using synthetic
arguments. Exploration results and errors appear under `trace.scenarios`,
marked as synthetic; they are not observed real events. `observations` and the
baseline event list do not incorporate these replay results. By default no
callback is invoked simply because it was registered.

## Isolation and deployment

The internal harness **requires Linux bubblewrap and working unprivileged user, PID,
network, IPC, mount, and UTS namespaces**. It fails closed when they are absent
or disabled; there is no unisolated fallback. The Docker image installs
bubblewrap, but some hosted container providers prohibit nested user namespaces.
The server operator must verify that the kernel and hosting environment permit
them; installation alone does not enable the command. `PSU_LOGGER_BWRAP` is an
administrator-only path to a trusted bubblewrap executable (default
`/usr/bin/bwrap`).

The sandbox uses an empty filesystem with read-only system libraries, Node,
recorder files and `luau-web`; no repository, home, user secrets, host network,
or inherited application environment are mounted. It has private namespaces,
no retained capabilities, disabled nested user namespaces, a private `/tmp`,
a deadline, Lua/WASM and Node heap caps, and CPU/file/descriptor limits. These
are defense in depth, not protection against kernel or runtime vulnerabilities,
nor a total memory/cgroup limit. A hardened VM/container with additional
resource limits is recommended for hostile input. The `.dump` and
`.psu` commands have their own, different isolation properties.

Lua 5.2 decompiler output containing `goto` is not Luau and is intentionally
not accepted by this harness; do not silently convert its control flow. Use the
original PSU Luau wrapper as input. Not all PSU variants or executor APIs work;
one external PSU 4.5A sample completed its initial path in a simulated run; this does not establish general compatibility or coverage of callbacks.
