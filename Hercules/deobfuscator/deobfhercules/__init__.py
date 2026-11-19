"""Hercules deobfuscator package.

Public API:
    deobfuscate(src: str) -> DeobfResult
    deobfuscate_file(input_path: str, output_path: str) -> DeobfResult
"""

from .payload import (
    find_payload, decode_payload, is_hercules,
    find_bytecode_encoder_payload, decode_bytecode_encoder,
)
from .deserializer import deserialize, Chunk, TruncatedBytecode
from .disassembler import disassemble
from .decompiler import decompile
from . import lua54_bytecode
from . import lua54_disassembler
from . import lua54_decompiler
from . import source_formatter
from . import vm_decompiler_v2
from . import vm_analysis, vm_reconstruction
from dataclasses import dataclass
from typing import Optional, List


@dataclass
class DeobfResult:
    success: bool
    mode: str  # "source" | "decompiled" | "disassembly" | "skipped"
    output: str
    error: Optional[str] = None
    chunk: Optional[Chunk] = None
    stats: Optional[dict] = None
    status: str = ""

    def __post_init__(self):
        if not self.status:
            self.status = ("SUCCESS" if self.success and self.mode != "disassembly"
                           else "PARTIAL_SUCCESS" if self.mode in ("partial", "disassembly")
                           else "PARSE_ERROR")


def _extract_embedded_source(chunk: Chunk) -> Optional[str]:
    """Pull the original Lua source string from a Lua 5.4 Proto's `source` field.

    When Hercules's `bytecode_encoder.lua` calls `string.dump(load(code))`,
    Lua 5.4 preserves the source string passed to `load()` in the resulting
    Proto's `source` field. For the main proto this is the FULL pre-bytecode-
    obfuscation source — exactly what we want to recover.

    Source strings in Lua can have a few prefixes:
      `@filename`  — loaded from a file (we strip the `@`)
      `=expr`      — set explicitly (we strip the `=`)
      `string`     — a literal source (we use as-is)

    For Hercules BytecodeEncoder output the source string starts with `(`
    (because the obfuscator wraps the source in `(function(...) ... end)()`).
    We detect this and return the raw string.

    Returns None if no usable source is found.
    """
    src = getattr(chunk, "source", None)
    if not src:
        return None
    # Strip Lua source-name prefixes
    if src.startswith("@"):
        # File-loaded source — the source field is just the filename, not
        # the actual code. We can't recover the original from this.
        return None
    if src.startswith("="):
        src = src[1:]
    # Heuristic: a real Lua source string contains at least one of these
    # keywords. If it's just a short identifier-like string (e.g. a chunk
    # name), it's not source code.
    if not any(kw in src for kw in ("function", "local", "end", "return", "do", "if ")):
        return None
    return src


def deobfuscate(src: str, prefer: str = "decompiled") -> DeobfResult:
    """Deobfuscate Hercules-obfuscated Lua source.

    Args:
        src: The obfuscated Lua source as a string.
        prefer: Output preference — "decompiled" (Lua source) or "disassembly".
    """
    # Reports contain disassembly and may even quote a wrapper. Never feed
    # our own static analysis back into either payload detector.
    head = src.lstrip("\ufeff\r\n \t")
    if head.startswith(("STATIC ANALYSIS ONLY — NOT A DECOMPILED PROGRAM",
                        "-- STATIC PARTIAL ANALYSIS ONLY — not a reconstructed executable program",
                        "HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM",
                        "-- HERCULES ISOLATED CANDIDATES — NOT THE RECOVERED PROGRAM",
                        "-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM.")):
        return DeobfResult(False, "skipped", "", status="ANALYSIS_REPORT",
                           error="Input is a static analysis report, not the original payload.")
    if not is_hercules(src):
        return DeobfResult(
            success=False, mode="skipped", output="",
            error="Input does not look like a Hercules-obfuscated file.", status="UNSUPPORTED_FORMAT",
        )

    # -----------------------------------------------------------------
    # Path 1: Hercules VirtualMachine payload (WrapState/BcToState).
    # -----------------------------------------------------------------
    payload = find_payload(src)
    if payload is not None:
        _, _, encoded_str, charset_str, _ = payload
        try:
            raw_bytes = decode_payload(encoded_str, charset_str)
        except ValueError as e:
            return DeobfResult(
                success=False, mode="skipped", output="", status="MALFORMED_VM",
                error=f"Failed to decode VM payload: {e}",
            )
        try:
            chunk = deserialize(raw_bytes)
        except ValueError as e:
            return DeobfResult(
                success=False, mode="skipped", output="",
                status="TRUNCATED_PAYLOAD" if isinstance(e, TruncatedBytecode) else "MALFORMED_VM",
                error=f"Failed to deserialize bytecode: {e}",
            )
        return _emit(chunk, raw_bytes, prefer, payload_kind="VM")

    # -----------------------------------------------------------------
    # Path 2: Hercules BytecodeEncoder payload.
    # -----------------------------------------------------------------
    be_payload = find_bytecode_encoder_payload(src)
    if be_payload is not None:
        hex_str, offset, _ = be_payload
        try:
            raw_bytes = decode_bytecode_encoder(hex_str, offset)
        except ValueError as e:
            return DeobfResult(
                success=False, mode="skipped", output="", status="MALFORMED_BYTECODE",
                error=f"Failed to decode BytecodeEncoder payload: {e}",
            )
        if raw_bytes and len(raw_bytes) < 13 and (b"\x1bLua\x54\x00" + lua54_bytecode.LUAC_DATA).startswith(raw_bytes):
            return DeobfResult(False, "skipped", "", status="TRUNCATED_PAYLOAD", error="Truncated Lua 5.4 header.")
        if not lua54_bytecode.looks_like_lua54_bytecode(raw_bytes):
            return DeobfResult(
                success=False, mode="skipped", output="",
                error="BytecodeEncoder payload decoded but does not look like Lua 5.4 bytecode.", status="MALFORMED_BYTECODE",
            )
        try:
            chunk = lua54_bytecode.parse(raw_bytes)
        except ValueError as e:
            return DeobfResult(
                success=False, mode="skipped", output="",
                status="TRUNCATED_PAYLOAD" if str(e).startswith("truncated Lua 5.4") else "MALFORMED_BYTECODE",
                error=f"Failed to parse Lua 5.4 bytecode: {e}",
            )
        return _emit(chunk, raw_bytes, prefer, payload_kind="BytecodeEncoder")

    return DeobfResult(
        success=False, mode="skipped", output="",
        error="Hercules watermark detected but no supported VM or BytecodeEncoder payload found; source-only preset or unsupported variant.", status="NO_PAYLOAD",
    )


def _emit(chunk: Chunk, raw_bytes: bytes, prefer: str, payload_kind: str) -> DeobfResult:
    """Run the appropriate extractor/disassembler/decompiler based on payload kind.

    Priority for BytecodeEncoder payloads:
      1. Extract the embedded source string from the Proto's `source` field
         (best output — it's the actual pre-bytecode-obfuscation Lua source).
      2. Fall back to bytecode decompilation (structural, lower quality).
      3. Fall back to disassembly (lowest quality, but always works).

    For VM payloads (Hercules custom bytecode) we go straight to the
    Hercules-VM decompiler/disassembler, since there's no embedded source.
    """
    stats = {
        "raw_bytes": len(raw_bytes),
        "top_instrs": len(chunk.Instructions),
        "top_consts": len(chunk.Constants),
        "top_protos": len(chunk.Protos),
        "payload_kind": payload_kind,
    }

    if payload_kind == "BytecodeEncoder":
        # --- Primary path: extract embedded source ---
        # Only attempt this when the user wants decompiled output (not
        # disassembly). For disassembly we go straight to the bytecode
        # listing.
        if prefer != "disassembly":
            embedded = _extract_embedded_source(chunk)
            if embedded is not None:
                # Check whether the embedded source ITSELF contains a
                # Hercules VirtualMachine payload. When `--maximum` is used,
                # the obfuscator wraps the user code in a custom VM and then
                # wraps THAT in BytecodeEncoder. So the BE-extracted source
                # is the VM runtime stub, and the actual user code lives
                # inside the VM payload (WrapState(BcToState('...','...'))).
                # In that case we want to drill down: decode the VM payload
                # and decompile it, because that's where the user's strings
                # and function calls actually live.
                vm_payload = find_payload(embedded)
                if vm_payload is not None:
                    # The embedded source contains a VM payload. Drill down.
                    _, _, vm_encoded, vm_charset, _ = vm_payload
                    try:
                        vm_raw = decode_payload(vm_encoded, vm_charset)
                        vm_chunk = deserialize(vm_raw)
                    except ValueError as e:
                        return DeobfResult(
                            success=False, mode="skipped",
                            status="TRUNCATED_PAYLOAD" if isinstance(e, TruncatedBytecode) else "MALFORMED_VM",
                            output="", error=f"Inner Hercules VM parse failed: {e}", chunk=chunk, stats=stats,
                        )

                    # Emit the VM chunk via the VM path.
                    vm_result = _emit(vm_chunk, vm_raw, prefer, payload_kind="VM")
                    # Prepend a header explaining the nesting, plus the
                    # BE-extracted source as a comment block (for
                    # completeness). The actual decompiled output is the
                    # VM decompilation, which contains the user code.
                    header = (
                        "-- Nested VM-in-BytecodeEncoder static analysis\n"
                        "-- Recovery method: BE-extract source → detect VM payload → decode VM bytecode → decompile\n"
                        f"-- Outer BytecodeEncoder raw: {len(raw_bytes)} bytes\n"
                        f"-- Embedded VM-runtime source: {len(embedded)} bytes\n"
                        f"-- Inner VM bytecode raw: {len(vm_raw)} bytes\n"
                        f"-- VM top-level: {len(vm_chunk.Instructions)} instructions, "
                        f"{len(vm_chunk.Constants)} constants, {len(vm_chunk.Protos)} sub-protos\n\n"
                    )
                    return DeobfResult(
                        success=vm_result.success, mode=vm_result.mode,
                        output=header + vm_result.output,
                        error=vm_result.error, status=vm_result.status,
                        chunk=vm_chunk,
                        stats={**(vm_result.stats or {}),
                            "raw_bytes": len(vm_raw),
                            "top_instrs": len(vm_chunk.Instructions),
                            "top_consts": len(vm_chunk.Constants),
                            "top_protos": len(vm_chunk.Protos),
                            "payload_kind": "VM-in-BytecodeEncoder",
                            "outer_be_bytes": len(raw_bytes),
                            "embedded_source_bytes": len(embedded),
                        },
                    )

                # The source-field text is preserved byte-for-byte as decoded.
                # The heuristic token formatter can change program semantics;
                # callers may opt into formatting separately, not implicitly.
                formatted = embedded
                stats["embedded_source_bytes"] = len(embedded)
                header = (
                    "-- Decompiled by deobfhercules (Lua 5.4 BytecodeEncoder path)\n"
                    "-- Recovery method: extracted embedded source from Proto.source\n"
                    f"-- Embedded source: {len(embedded)} bytes\n"
                    f"-- Bytecode chunk: {len(chunk.Instructions)} instructions, "
                    f"{len(chunk.Constants)} constants, {len(chunk.Protos)} sub-protos\n"
                    f"-- Raw bytecode: {len(raw_bytes)} bytes\n\n"
                )
                return DeobfResult(
                    success=True, mode="source", output=header + formatted,
                    chunk=chunk, stats=stats,
                )

        # --- Fallback: bytecode disassembly / decompilation ---
        if prefer == "disassembly":
            out = lua54_disassembler.disassemble(chunk)
            return DeobfResult(success=True, mode="disassembly", output=out, chunk=chunk, stats=stats)
        # The legacy Lua 5.4 generator drops control flow and open results.
        # Keep disassembly available rather than label its guess as source.
        out = lua54_disassembler.disassemble(chunk)
        counts = {}
        pending = [chunk]
        prototypes = 0
        while pending:
            current = pending.pop()
            prototypes += 1
            pending.extend(current.Protos)
            for inst in current.Instructions:
                name = lua54_bytecode.OP_NAME_BY_NUM_54.get(inst.S, f"OP_{inst.S}")
                counts[name] = counts.get(name, 0) + 1
        stats.update({"total_instructions": sum(counts.values()), "translated_instructions": 0,
                      "unsupported_opcodes": dict(sorted(counts.items())), "prototypes": prototypes,
                      "recovered_functions": 0, "recovered_branches": 0, "recovered_loops": 0,
                      "unresolved_registers": None, "ast_status": "unsupported", "codegen_status": "unsupported"})
        report = ("Lua 5.4 structural reconstruction is not yet verified.\n"
                  f"Status: RECONSTRUCTION_ERROR; {stats['total_instructions']} records; {prototypes} prototypes.\n"
                  "Unsupported for source generation: " + ', '.join(f"{k}={v}" for k, v in sorted(counts.items())) + "\n\n")
        return DeobfResult(success=False, mode="partial", status="RECONSTRUCTION_ERROR",
                           output=report + out,
                           chunk=chunk, stats=stats,
                           error="Lua 5.4 structural reconstruction is not verified; disassembly retained.")

    # Hercules VM: construct CFGs for the complete proto tree. The legacy v1
    # and v2 generators remain available as explicitly invoked APIs, but are
    # not used as an implicit fallback because they silently drop instructions.
    if prefer == "disassembly":
        out = disassemble(chunk)
        return DeobfResult(success=True, mode="disassembly", output=out, chunk=chunk, stats=stats)
    return _emit_vm_checked(chunk, raw_bytes, stats)


def _emit_vm_checked(chunk: Chunk, raw_bytes: bytes, stats: dict) -> DeobfResult:
    analyses = vm_analysis.analyse_tree(chunk)
    attempts = []
    candidate_bytes = 0
    total_work = [0]
    for a in analyses:
        if candidate_bytes >= 2 * 1024 * 1024 or total_work[0] >= 200000:
            attempt = vm_reconstruction.Reconstruction(reason="candidate output budget exceeded")
        else:
            attempt = vm_reconstruction.reconstruct(a, total_work)
            if not attempt.source and any(a.chunk.Instructions[pc].opname in ('CLOSURE', 'CLOSE') for pc in a.reachable):
                attempt = vm_reconstruction.reconstruct(a, total_work, connect_closures=True)
            candidate_bytes += len(attempt.source.encode("utf-8"))
        attempts.append(attempt)
    instructions = sum(len(a.chunk.Instructions) for a in analyses)
    translated = sum(len(r.translated) for r in attempts)
    supported = vm_reconstruction.SUPPORTED
    unsupported = {}
    unresolved_constants = 0
    for a in analyses:
        for ins in a.chunk.Instructions:
            if ins.opname not in supported:
                unsupported[ins.opname] = unsupported.get(ins.opname, 0) + 1
            unresolved_constants += len(ins.unresolved)
    wire_warnings = getattr(chunk, "wire_warnings", ())
    # Complete output is confined to operations whose behavior does not depend
    # on numeric, global-environment, closure, or metamethod profiles. Richer
    # programs remain partial until their particular VM semantics are proven.
    safe_ops = {"MOVE", "LOADBOOL", "LOADNIL", "LOADK", "RETURN", "JMP", "TEST", "TESTSET"}
    safe_constants = all(isinstance(v, bool) or (isinstance(v, str) and v and v.isascii())
                         for v in chunk.Constants)
    complete = (len(analyses) == 1 and bool(attempts[0].source)
                and not wire_warnings and not unresolved_constants and not unsupported
                and not chunk.Upvals and safe_constants and not analyses[0].back_edges
                and all(ins.opname in safe_ops for ins in chunk.Instructions))
    recovered = sum(bool(r.source) for r in attempts)
    status = "SUCCESS" if complete else ("PARTIAL_SUCCESS" if recovered else ("UNSUPPORTED_OPCODE" if unsupported else "RECONSTRUCTION_ERROR"))
    from .hercules_opcode import OPNAMES
    coverage = {name: 0 for name in OPNAMES}
    translated_opcodes, reachable_opcodes, data_opcodes = {}, {}, {}
    translated_reachable_opcodes, translated_data_opcodes = {}, {}
    for a, attempt in zip(analyses, attempts):
        for pc, ins in enumerate(a.chunk.Instructions):
            name = ins.opname
            coverage[name] = coverage.get(name, 0) + 1
            if pc in attempt.translated:
                translated_opcodes[name] = translated_opcodes.get(name, 0) + 1
            if pc in a.data:
                data_opcodes[name] = data_opcodes.get(name, 0) + 1
                if pc in attempt.translated:
                    translated_data_opcodes[name] = translated_data_opcodes.get(name, 0) + 1
            elif pc in a.reachable:
                reachable_opcodes[name] = reachable_opcodes.get(name, 0) + 1
                if pc in attempt.translated:
                    translated_reachable_opcodes[name] = translated_reachable_opcodes.get(name, 0) + 1
    stats.update({
        "opcode_coverage": {name: {"records": count, "translated_candidate_records": translated_opcodes.get(name, 0),
                                    "reachable_executable_records": reachable_opcodes.get(name, 0),
                                    "translated_reachable_executable_records": translated_reachable_opcodes.get(name, 0),
                                    "data_records": data_opcodes.get(name, 0),
                                    "translated_data_records": translated_data_opcodes.get(name, 0),
                                    "candidate_handler": name in supported}
                            for name, count in sorted(coverage.items())},
        "total_instructions": instructions, "translated_instructions": translated,
        "unsupported_opcodes": dict(sorted(unsupported.items())),
        "prototypes": len(analyses), "recovered_prototypes": recovered,
        "recovered_functions": recovered, "detected_branches": sum(a.branch_count for a in analyses),
        "recovered_branches": sum(r.branches for r in attempts),
        "detected_back_edges": sum(a.back_edges for a in analyses), "recovered_loops": sum(r.loop_edges for r in attempts),
        "unresolved_constants": unresolved_constants, "unresolved_registers": None,
        "prototype_failures": [{"prototype": a.path, "reason": r.reason}
                               for a, r in zip(analyses, attempts) if not r.source],
        "wire_warnings": list(wire_warnings), "ast_status": "partial" if recovered else "unsupported",
        "codegen_status": "partial" if recovered else "unsupported",
    })
    stats["quality"] = {
        "prototypes": len(analyses), "decoded_records": instructions,
        "candidate_records": translated,
        "untranslated_reachable_records": sum(reachable_opcodes.values()) - sum(translated_reachable_opcodes.values()),
        "unresolved_constant_references": unresolved_constants,
        "isolated_candidate_functions": recovered, "wire_warnings": len(wire_warnings),
        "luau_syntax": "not evaluated", "cleaning": "not performed",
        "semantic_confidence": "not established",
    }
    if complete:
        stats.update({"ast_status": "complete", "codegen_status": "complete", "unresolved_registers": 0})
        header = ("-- Hercules VM: conservative control-flow reconstruction\n"
                  f"-- Status: SUCCESS; {instructions} decoded records, {translated} translated records\n")
        source = header + "return (" + attempts[0].source + ")(...)\n"
        return DeobfResult(success=True, mode="decompiled", status="SUCCESS", output=source,
                           chunk=chunk, stats=stats)

    class BoundedLines(list):
        def __init__(self):
            super().__init__()
            self.used = 0
            self.omitted = 0
        def append(self, value):
            size = len(value.encode("utf-8")) + 1
            if self.used + size > 8 * 1024 * 1024:
                self.omitted += 1
                return
            self.used += size
            super().append(value)
        def extend(self, values):
            for value in values:
                self.append(value)

    lines = BoundedLines()
    lines.extend([
        "-- STATIC PARTIAL ANALYSIS ONLY — not a reconstructed executable program",
        f"-- Status: {status}",
        f"-- Instructions: {instructions}; translated in isolated candidate prototypes: {translated}",
        f"-- Prototypes: {len(analyses)}; isolated function candidates: {recovered}",
        f"-- Branches: detected {stats['detected_branches']}, reconstructed {stats['recovered_branches']}; back edges {stats['detected_back_edges']}, candidate reconstructed back edges {stats['recovered_loops']}",
        f"-- Unresolved constant references: {unresolved_constants}; unresolved registers: not fully analysed",
        "-- Opcode coverage (candidate handler, not full verification): " + ', '.join(
            f"{k}={v}{'*' if k not in supported else ''}" for k, v in sorted(coverage.items())),
        "-- Unsupported opcode inventory (*): " + (", ".join(f"{k}={v}" for k, v in sorted(unsupported.items())) or "none"),
        "-- AST/code generation: partial; semantic equivalence is not established",
        f"-- Reachable records without candidate translation: {stats['quality']['untranslated_reachable_records']}; wire warnings: {len(wire_warnings)}",
        "-- Luau syntax: not evaluated; code cleaning: not performed; confidence: semantic equivalence not established",
    ])
    for warning in wire_warnings:
        lines.append('-- Wire warning: ' + warning)
    lines.append('-- The following isolated candidate functions are comments; they are NOT connected to the program.')
    for a, result in zip(analyses, attempts):
        lines.append(f'-- {a.path}: {len(a.chunk.Instructions)} records, {len(a.reachable)} modelled CFG-reachable, {len(a.chunk.Protos)} children')
        for index, value in enumerate(a.chunk.Constants):
            # Keep recovered values distinct, even false/zero/empty strings.
            # Very large constants are explicitly truncated in this report;
            # disassembly mode remains available for their full representation.
            if isinstance(value, str) and len(value) > 4096:
                lines.append(f'-- | K{index}={ascii(value[:4096])} [TRUNCATED: {len(value) - 4096} characters omitted]')
            else:
                lines.append(f'-- | K{index}={ascii(value)}')
        if result.source:
            if a.chunk.Upvals:
                if result.cell_captures:
                    lines.append('-- | requires external __herc_up cell bindings for this isolated prototype')
                else:
                    lines.append('-- | requires external mutable capture bindings: ' + ', '.join(f'__herc_u{i}' for i in range(a.chunk.Upvals)))
            wrapper_bindings = result.runtime_bindings - {'__herc_up'}
            if wrapper_bindings:
                lines.append('-- | requires original VM wrapper function bindings (semantics profile unverified): ' + ', '.join(sorted(wrapper_bindings)))
            lines.extend('-- | ' + line for line in result.source.splitlines())
        else:
            lines.append('-- | not reconstructed: ' + result.reason.replace('\n', ' '))
        for issue in a.issues[:10]:
            lines.append('-- | CFG issue: ' + issue.replace('\n', ' '))
    lines.append('-- Full decoded instruction records follow (including unreachable code and data).')
    for a in analyses:
        for pc, ins in enumerate(a.chunk.Instructions):
            entry = (f'-- {a.path}:{pc} {ins.opname} raw=0x{ins.raw:08x} type={ins.wire_type} '
                     f'A={ins.A} B={ins.B} C={ins.C} Bx={ins.Bx} sBx={ins.sBx} '
                     f'modeB={ins.mode_b} modeC={ins.mode_c}'
                     + (' [data]' if pc in a.data else '')
                     + (' [unresolved: ' + '; '.join(ins.unresolved) + ']' if ins.unresolved else ''))
            lines.append(entry)
    if lines.omitted:
        # Bypass the cap for one explicit truncation notice.
        list.append(lines, f'-- REPORT TRUNCATED: {lines.omitted} lines omitted; use disassembly mode for a complete listing.')
    return DeobfResult(success=False, mode="partial", status=status,
                       output='\n'.join(lines) + '\n', chunk=chunk, stats=stats,
                       error="VM reconstruction is incomplete or its runtime semantics are unverified; static analysis only.")


def deobfuscate_file(input_path: str, output_path: str, prefer: str = "decompiled") -> DeobfResult:
    """Read `input_path`, deobfuscate, and write the result to `output_path`."""
    with open(input_path, "r", encoding="utf-8", errors="replace") as f:
        src = f.read()
    result = deobfuscate(src, prefer=prefer)
    if (result.success or result.mode == "partial") and result.output:
        with open(output_path, "w", encoding="utf-8") as f:
            f.write(result.output)
    return result


# ---------------------------------------------------------------------------
# Constant-summary helper
# ---------------------------------------------------------------------------
def _fmt_const_for_summary(v) -> str:
    """Format a constant value for the summary block."""
    if v is None:
        return "nil"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, float):
        if v == int(v) and abs(v) < 1e15:
            return str(int(v))
        return repr(v)
    if isinstance(v, int):
        return str(v)
    if isinstance(v, str):
        # Use Lua-style quoting with visible escapes
        out = ['"']
        for ch in v:
            if ch == '"':
                out.append('\\"')
            elif ch == "\\":
                out.append("\\\\")
            elif ch == "\n":
                out.append("\\n")
            elif ch == "\r":
                out.append("\\r")
            elif ch == "\t":
                out.append("\\t")
            elif 32 <= ord(ch) < 127:
                out.append(ch)
            else:
                out.append(f"\\{ord(ch)}")
        out.append('"')
        return "".join(out)
    return repr(v)


def _build_constant_summary(chunk: Chunk, depth: int = 0, max_depth: int = 3) -> str:
    """Build a textual summary of all constants in `chunk` and its sub-protos.

    This is appended to the decompiled output as a comment block so the user
    can immediately see what strings and numbers were recovered — even when
    the structural decompiler's output is hard to read.
    """
    if depth > max_depth:
        return ""
    lines: List[str] = []
    prefix = "--   " + ("  " * depth)
    if depth == 0:
        label = "top-level"
    else:
        label = f"sub-proto depth {depth}"
    if chunk.Constants:
        lines.append(f"{prefix}{label} ({len(chunk.Constants)} constants):")
        for i, c in enumerate(chunk.Constants):
            lines.append(f"{prefix}  K{i}: {_fmt_const_for_summary(c)}")
    for sub in chunk.Protos:
        sub_lines = _build_constant_summary(sub, depth + 1, max_depth)
        if sub_lines:
            lines.append(sub_lines)
    return "\n".join(lines) + ("\n" if lines else "")
