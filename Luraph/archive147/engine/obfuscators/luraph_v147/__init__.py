"""Luraph 14.7 envelope decoder and version-specific VM normalization."""
import os
import re
from pathlib import Path

from obfuscators.base import Obfuscator
from obfuscators.luraph_v15 import driver, restore_header_newline, vmmap
from obfuscators.luraph_v147.unpack import unpack, ascii85, decode_blob

HEADER = re.compile(r"Luraph Obfuscator v14\.7(?:\s|\[|$)")


def normalize_loops(source, path):
    """repeat/until false and while true have identical infinite-loop semantics."""
    root = vmmap.load_ast(path)
    lines = source.split("\n")
    offsets = [0]
    for line in lines:
        offsets.append(offsets[-1] + len(line) + 1)
    edits = []
    def visit(node):
        if node.get("type") != "AstStatRepeat":
            return
        condition = vmmap.unwrap_group(node["condition"])
        if condition.get("type") != "AstExprConstantBool" or condition["value"]:
            return
        l, c, end_l, end_c = vmmap.loc(node)
        body_l, body_c, body_end_l, body_end_c = vmmap.loc(node["body"])
        cond_l, cond_c, _, _ = vmmap.loc(node["condition"])
        start, end = offsets[l] + c, offsets[end_l] + end_c
        # Only keywords and the constant condition change; all handler text stays intact.
        edits.append((start, start + len("repeat"), "while true do "))
        tail_start = source.rfind("until", offsets[body_end_l] + body_end_c, offsets[cond_l] + cond_c)
        if tail_start < 0:
            raise ValueError("could not locate repeat terminator")
        edits.append((tail_start, end, "end; "))
    vmmap.walk(root, visit)
    for start, end, replacement in sorted(edits, reverse=True):
        source = source[:start] + replacement + source[end:]
    return source


def lua_bytes(value):
    return '"' + ''.join('\\%03d' % byte for byte in value) + '"'


def encoding_cache(root):
    """Decode embedded Zstd buffers; the harness requires exact input bytes."""
    values = []
    def visit(node):
        if node.get("type") != "AstExprConstantString" or not node.get("value", "").startswith("LPH"):
            return
        try:
            packed = ascii85(node["value"])
            if packed.startswith(b"\x28\xb5\x2f\xfd"):
                decoded = decode_blob(node["value"])
                values.append((packed, decoded))
                # ASCII85 pads to four bytes; the runtime sometimes copies only
                # the exact Zstd frame into its service argument. Determine the
                # consumed frame length from the decoder, never trim heuristically.
                try:
                    from compression import zstd
                    decoder = zstd.ZstdDecompressor()
                    checked = decoder.decompress(packed, max_length=len(decoded) + 1)
                except ImportError:
                    import zstandard
                    decoder = zstandard.ZstdDecompressor().decompressobj()
                    checked = decoder.decompress(packed)
                if decoder.eof and checked == decoded and decoder.unused_data:
                    values.append((packed[:-len(decoder.unused_data)], decoded))
        except (ValueError, OverflowError, EOFError):
            # Not every string beginning LPH is an encoded envelope.
            return
    vmmap.walk(root, visit)
    return values


def patch_watchdog(source, path):
    Path(path).write_bytes(source.encode("latin-1"))
    root = vmmap.load_ast(path)
    lines = source.split("\n")
    offsets = [0]
    for line in lines:
        offsets.append(offsets[-1] + len(line) + 1)
    edits = []
    def visit(node):
        if node.get("type") not in ("AstStatWhile", "AstStatRepeat", "AstStatFor", "AstStatForIn"):
            return
        body = node["body"]["body"]
        if not body:
            l, c, _, _ = vmmap.loc(node["body"])
        else:
            l, c, _, _ = vmmap.loc(body[0])
        edits.append(offsets[l] + c)
    vmmap.walk(root, visit)
    code = " __SPIN.n=__SPIN.n+1;if __SPIN.n>=__SPIN.step then __SPIN.f()end; "
    for offset in sorted(set(edits), reverse=True):
        source = source[:offset] + code + source[offset:]
    return source


class LuraphV147(Obfuscator):
    name = "luraph_v147"
    label = "Luraph v14.7"
    doc = "LURAPH-14.7.md"

    def detect(self, source):
        return 1.0 if HEADER.search(source[:500]) else 0.0

    def deobfuscate(self, job):
        source = restore_header_newline(job.source)
        if re.search(r"\.\.\.\s*\(\d+\s*(?:KB|MB|GB) left\)\s*$", source):
            raise ValueError("Incomplete input: the uploaded source ends with a truncation marker; missing bytes cannot be recovered")
        path = job.write(job.path(".v147-input.lua"), source, encoding="latin-1")
        root = vmmap.load_ast(path)
        decompressed = encoding_cache(root)
        if "Luraph decompression error:" in source:
            vm, bytecode = unpack(source, root)
            Path(job.path(".bytecode.bin")).write_bytes(bytecode)
            job.wrote(job.path(".bytecode.bin"))
            # Decoding the envelope is static. The VM and its buffer are then
            # analyzed by the isolated capture/lift backend, never live Roblox.
            source = "return (function(...)\n" + vm + "\nend)(buffer.fromstring(" + lua_bytes(bytecode) + "))"
            path = job.write(job.path(".v147-vm.lua"), source, encoding="latin-1")
        source = normalize_loops(source, path)
        job.source = source
        job.source_path = job.write(job.path(".v147-normalized.lua"), source, encoding="latin-1")
        job.spin_patch = lambda text: patch_watchdog(text, job.path(".v147-watchdog.lua"))
        job.spin_checks = 64
        job.tag_helpers = True
        # A fallback analysis is intentionally time-bounded per VM walk. It may
        # produce incomplete VM code and is never represented as recovered source.
        job.walk_seconds = 0.25 if os.environ.get("ARENA_LURAPH_BOUNDED_LIFT") == "1" else max(1, float(job.args.timeout))
        def normalize_chunk(text):
            path = job.write(job.path(".v147-chunk.lua"), text, encoding="latin-1")
            return normalize_loops(text, path)
        job.normalize_chunk = normalize_chunk
        job.runtime_cfg = {"spin_trap": True, "chunk_min_bytes": 1,
                           "spin_step": 65536, "watchdog_budget": True, "no_luajit_bit": True,
                           "capture_standalone_root": True}
        if decompressed:
            job.runtime_cfg["encoding_decompressed"] = decompressed
        return driver.run(job)
