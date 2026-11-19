"""End-to-end deobfuscation pipeline."""
from __future__ import annotations

import re
import time
from dataclasses import dataclass, field

from . import ast_nodes as A
from .analysis import (apply_pool_shuffle, decrypt_pass, resolve_branches, sccp)
from .cleanup import (dce, find_accumulator, fold_program, strip_tamper,
                      unreachable_sweep)
from .crypto import DEFAULT_MIX, MixSpec, decode_roblox_json_value
from .devirt import devirtualize
from .level1 import recover_level1
from .level1_dispatch import recover_dispatch_level1
from .level2 import extract_guarded_level2_entry, extract_level2_constants
from .parser import parse
from .polish import polish
from .printer import to_source
from .structure import structure
from .values import UNKNOWN, Builtin, is_string


class UnsupportedLuastVersion(RuntimeError):
    """Raised when a Luast generation is outside the statically supported set."""


@dataclass
class Report:
    banner: str = ""
    static_recovery: str | None = None
    output_kind: str = "source"
    consts: int = 0
    states_total: int = 0
    states_reachable: int = 0
    shuffles: int = 0
    branches_folded: int = 0
    tamper_removed: int = 0
    dead_removed: int = 0
    strings: list = field(default_factory=list)
    payloads: list = field(default_factory=list)
    unresolved: list = field(default_factory=list)
    elapsed: float = 0.0
    warnings: list = field(default_factory=list)
    candidate_source: str | None = None


def _top_level_locals(tree: A.Block) -> set:
    out = set()
    for st in tree.stmts:
        if isinstance(st, A.LocalAssign):
            out.update(st.names)
    return out


def deobfuscate(src: str, *, rounds: int = 4, keep_dead: bool = False,
                do_polish: bool = True, emit_static_data: bool = True,
                source_only: bool = False):
    """Returns (source_text, Report)."""
    t0 = time.time()
    rep = Report()
    for line in src.splitlines()[:5]:
        s = line.strip()
        if s.startswith("--") and "luast" in s.lower():
            rep.banner = s.lstrip("- ").strip()
            break

    version_match = re.search(r"\bluast\s+v?(\d+(?:\.\d+){1,2})\b", rep.banner, re.IGNORECASE)
    if version_match:
        version_text = version_match.group(1)
        version = tuple(int(part) for part in version_text.split("."))
        # The bounded Level 1 shape is not exclusive to 1.1.3. Try it for
        # older versions too, without relaxing any of its safety checks. A
        # failed match still follows the existing version-specific paths.
        if version[:2] == (1, 0) or version == (1, 1, 2):
            tree = parse(src)
            text = recover_dispatch_level1(tree, source_only=source_only)
            if text is not None:
                rep.static_recovery = f"v{version_text}-level1-dispatch-unrolled"
                rep.elapsed = time.time() - t0
                return text, rep
        if version[:2] != (1, 0):
            if version == (1, 1, 3):
                tree = parse(src)
                text = recover_level1(tree)
                if text is not None:
                    rep.static_recovery = "v1.1.3-level1-constant-shuffle"
                    rep.elapsed = time.time() - t0
                    return text, rep
                text = recover_dispatch_level1(tree, source_only=source_only)
                if text is not None:
                    rep.static_recovery = "v1.1.3-level1-dispatch-unrolled"
                    rep.elapsed = time.time() - t0
                    return text, rep
                level2 = extract_level2_constants(tree)
                if level2 is None:
                    level2 = extract_guarded_level2_entry(tree)
                if level2 is not None:
                    rep.static_recovery = ("v1.1.3-level2-entry-pool-only"
                                           if level2.pool_snapshot == "entry-prefix"
                                           else "v1.1.3-level2-static-data-only")
                    rep.output_kind = "static-data"
                    rep.consts = len(level2.constants)
                    rep.states_total = level2.state_count
                    rep.states_reachable = level2.reachable_states
                    rep.shuffles = level2.shuffles
                    rep.warnings.append(
                        "Level 2 tables were parsed after Base85, but the encrypted lazy-value "
                        "VM and final dispatch were not statically lifted; output is not source."
                    )
                    rep.elapsed = time.time() - t0
                    return (level2.render_readable_constants() if emit_static_data else ""), rep

            raise UnsupportedLuastVersion(
                f"Luast v{version_text} is not supported by a complete static recovery path"
            )

    tree = parse(src)
    if not version_match:
        # Explicit .lus requests may omit the generator banner. Try only the
        # narrow bounded dispatcher recognizer: the simpler constant-shuffle
        # evaluator also accepts ordinary Lua and cannot identify a family.
        text = recover_dispatch_level1(tree, source_only=source_only)
        if text is not None:
            rep.static_recovery = "v1.1.3-level1-dispatch-unrolled"
            rep.warnings.append("Headerless dispatcher shape is not proof of Luast version or origin.")
            rep.elapsed = time.time() - t0
            return text, rep
    known_locals = _top_level_locals(tree)
    prog = devirtualize(tree)
    rep.consts = len(prog.consts)
    rep.states_total = len(prog.states)

    rep.shuffles = apply_pool_shuffle(prog)

    mix = MixSpec(prog.mix_ops) if len(prog.mix_ops) >= 4 else DEFAULT_MIX
    if len(prog.mix_ops) < 4:
        rep.warnings.append("key-derivation pipeline not recognised; using the "
                            "built-in luast v1.0.1 schedule")
    found = decrypt_pass(prog, mix)
    rep.strings = found
    for d in found:
        if d.ambiguous:
            rep.warnings.append(
                f"string at state {d.state} is under-determined ({d.candidates} keys "
                f"fit a printable plaintext); best guess {d.plaintext!r} — "
                f"re-run with --strings --candidates 10 to see alternatives")
    rep.warnings.extend(prog.warnings)

    for _ in range(rounds):
        sccp(prog)
        rep.branches_folded += resolve_branches(prog)
    fold_program(prog)

    acc = find_accumulator(prog)
    if not keep_dead:
        rep.tamper_removed = strip_tamper(prog, acc)
    for _ in range(rounds):
        sccp(prog)
        resolve_branches(prog)
        fold_program(prog)
    if not keep_dead:
        rep.dead_removed = dce(prog)
    unreachable_sweep(prog)
    rep.states_reachable = len(prog.states)

    # surface any embedded Roblox buffer/JSON payloads we saw in the pool
    for idx, v in prog.consts.items():
        if is_string(v) and v[:1] == b"{" and b'"t"' in v:
            try:
                kind, val = decode_roblox_json_value(v.decode("latin-1", "replace"))
            except Exception as exc:
                rep.warnings.append(f"pool[{idx}]: embedded payload not decoded ({exc})")
                continue
            if kind != "raw":
                rep.payloads.append((idx, kind, val))

    block = structure(prog)
    if do_polish:
        block = polish(block, known_locals)

    text = to_source(block)
    rep.elapsed = time.time() - t0
    return text, rep


def format_report(rep: Report) -> str:
    L = []
    L.append("luast deobfuscator report")
    L.append("=" * 46)
    if rep.banner:
        L.append(f"  banner            : {rep.banner}")
    L.append(f"  constant pool     : {rep.consts} entries")
    L.append(f"  vm states         : {rep.states_total} decoded, "
             f"{rep.states_reachable} live after folding")
    L.append(f"  pool shuffles     : {rep.shuffles} replayed")
    L.append(f"  opaque branches   : {rep.branches_folded} folded")
    L.append(f"  anti-tamper stmts : {rep.tamper_removed} removed")
    L.append(f"  dead stores       : {rep.dead_removed} removed")
    if rep.static_recovery:
        L.append(f"  static recovery   : {rep.static_recovery}")
    L.append(f"  output kind       : {rep.output_kind}")
    L.append(f"  strings decrypted : {len(rep.strings)}")
    for d in rep.strings:
        flag = "  (!) ambiguous" if d.ambiguous else ""
        L.append(f"      state {d.state:<5} key=0x{d.key:08X}  {d.plaintext!r}{flag}")
    if rep.payloads:
        L.append(f"  embedded payloads : {len(rep.payloads)}")
        for idx, kind, val in rep.payloads:
            if isinstance(val, bytes):
                prev = val[:48].hex()
                L.append(f"      pool[{idx}] {kind} {len(val)} bytes: {prev}"
                         f"{'...' if len(val) > 48 else ''}")
            else:
                L.append(f"      pool[{idx}] {kind}: {val}")
    for w in rep.warnings:
        L.append(f"  warning           : {w}")
    L.append(f"  elapsed           : {rep.elapsed * 1000:.0f} ms")
    return "\n".join(L)
