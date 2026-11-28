# Obscura static recovery — attachments

Both files are byte-for-byte what the tools produced. No edits, no reformatting,
no added headers.

| File | What it is | sha256 |
| --- | --- | --- |
| `recovered-loader.lua` | 1,779 lines of Lua recovered from the payload. This is the key-system loader (Proton Services): key build/validate, HWID, `/keyvalidate/`, then the guarded script is fetched at runtime. | `bd25fec…` |
| `bytecode-dump.txt` | The static decoder's own output for the same 1,008,822-byte payload: 207 blocks, 20,673 instructions, `clean=207/207`, `dispatch=direct`. This is a bytecode listing, not source. | `e6f71db…` |

The two are different artefacts on purpose:

* the dump proves structure and is produced by the static decoder (nothing is
  executed);
* the loader is recovered source, produced by a full lifting engine.

The guarded script is **not** inside either file: this payload downloads it after
key validation, so no static artefact can contain it.
