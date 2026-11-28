# Obscura deobfuscator

This directory contains the runtime modules and bundled request configuration.
The fetch and deobfuscation commands do not require Luau executables or an
external Lua installation. Python 3.12 is the tested interpreter version.

Install the Python dependencies from this directory:

```sh
python -m pip install -r requirements.txt
```

Run from this directory, or use the full path to the script:

```sh
python deobfuscate.py <script-id-or-url>
```

If a script requires a key, pass it before the loader or ID:

```sh
python deobfuscate.py <script-key> <script-id-or-url>
```

`--script-key <script-key>` is also supported. Do not combine it with the
positional key form. Request diagnostics redact key and nonce values.

When the initial script is a supported key-system client, a supplied key enables
two-stage recovery: `key_system/result.lua` contains the recovered client, and
the ordinary `result.lua` contains its authorized main script. The tool reads
only a static terminal `Load` configuration, validates the key, downloads the
main VM and its pages, and decodes them without running the client UI or Lua.
The stage captures are stored separately in `key_system/capture/` and `capture/`;
`stages.manifest.json` records complete or failed-main status. A failed key or
main request leaves the recovered key system available.

For a saved payload, supply its matching session key and split pages:

```sh
python deobfuscate.py /path/to/capture/payload.lua --captures /path/to/capture
```

Saved `pages_response.txt` is also accepted when a previous local decoder error
prevented session/split files from being written. Authenticated NMC responses
use the matching `page_nonce_response.txt`. This retry reads the saved payload
and response without repeating HTTP requests or modifying the original capture.
Malformed hexadecimal key sidecars can likewise be recovered from the raw NMC
response in memory. A well-formed but wrong key is still rejected by VM integrity.

Large arithmetic-history reserves use sparse checkpoints and exact modular resets,
with bounded aggregate work, storage and segment counts. Native Luau closures are
preserved as source text and masked with inert markers when reading prototypes.

For an HTTP debugger JSON export containing the VM download and its NMC page
response, use:

```sh
python deobfuscate.py /path/to/httpdata.json
```

All response packets are joined and their declared byte sizes are checked before
import. The importer accepts decimal commas in numeric export metadata, decodes
Base64 binary packets, and pairs the VM with pages by transport token. It rejects
incomplete or ambiguous bundles. Raw response bodies, extracted Lua chunks,
transport files and SHA-256 provenance are saved in the run's capture directory.
Use `python import_http.py /path/to/httpdata.json -o /path/to/fresh-directory`
to extract only. This import performs no HTTP requests or Lua execution.

Full post-key exports containing a standalone key-system VM and its authorized
main VM/pages are recognized automatically. Both stages are imported and
recovered; no key is needed again for already captured responses. All raw
responses and redacted request provenance are kept under `http_capture/`.
The selected main endpoint must match the recovered client configuration.

The fetcher also follows the script endpoint's additional nonce challenge when
the response contains a valid loader under a "dumper detected" banner.
Self-contained VM responses are decoded directly and do not require a session
key or instruction-page requests. Their saved `payload.lua` can be passed on its
own for offline recovery.

`runtime_config.json` supplies online profile and page context defaults. The
original `sources/` directory is not needed. Use `--config`, `--captures`, or the
profile/context CLI flags to supply updated settings. Request context may need
refreshing if the service stops accepting it.

The VM reader still uses the Python `lupa` package, which embeds Lua 5.4, to
decode arithmetic and prototype data. The tool verifies VM integrity and checks
extracted entry dependencies. It does not compile or execute the generated
source. Logs explicitly state that a syntax check was not performed.

For a supported mixed wrapper ending in a unique Pastebin/Pastefy loader, the
external source is saved as text without compilation or execution. Use
`--keep-terminal-loader` to retain only the clean loader. The full mixed wrapper
and provenance are saved beside the result.

For an inline protection guard followed by an independent key-system module,
the tool proves the CFG boundary and dependencies before removing the protection
prefix. `result.lua` then contains the complete key-system client, while
`result.mixed.lua` preserves the full root. The manifest status is
`loader_core_extracted`; it explicitly records that the final remote user script
was not recovered. Ambiguous guards, dynamic configurations and missing entry
dependencies are rejected rather than silently cutting away required code.

The existing `tools/` directory contains optional Windows binaries for local
development tests. It is not used by the runtime commands and can be excluded
when copying this directory to a Linux server.

Results are created in the parent directory's `output/` folder when this directory
is named `deobf`, or in this directory's `output/` otherwise. Use `--output-dir` or
`-o` to select a writable location on the server.
