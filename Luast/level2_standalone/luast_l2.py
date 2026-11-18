#!/usr/bin/env python3
"""Self-contained static Luast v1.1.3 Level 2 research and known-key decoder.

Never executes an input file. `recover` is deliberately fail-closed until the
VM state and source reconstruction are independently validated. `decrypt-string`
handles one explicitly supplied ciphertext and key material, not a whole script.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
from pathlib import Path

# Also support Python's isolated mode and invocation from outside this folder.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from l2core.key_validation import IndependentReference, LazyStringCandidate, validate_lazy_candidate
from l2core.level2_cipher import MAX_BUFFER_BYTES, decrypt_lazy_string
from l2core.level2_material import KnownMaterial, derive_lazy_material
from l2core.research import MAX_INPUT_BYTES, analyze_v113

MAX_METADATA_BYTES = 64 * 1024


class InputError(Exception):
    pass


def read_bounded(path: Path, limit: int) -> bytes:
    try:
        if not path.is_file():
            raise InputError("Input must be a regular file.")
        with path.open("rb") as f:
            data = f.read(limit + 1)
    except OSError as exc:
        raise InputError("Cannot read input file.") from exc
    if not data or len(data) > limit:
        raise InputError("Input is empty or exceeds the size limit.")
    return data


def _unique_object(pairs):
    result = {}
    for k, v in pairs:
        if k in result:
            raise ValueError("duplicate JSON key")
        result[k] = v
    return result


def load_material(path: Path) -> LazyStringCandidate:
    try:
        data = json.loads(read_bounded(path, MAX_METADATA_BYTES).decode("utf-8"),
                          object_pairs_hook=_unique_object,
                          parse_constant=lambda _: (_ for _ in ()).throw(ValueError("non-finite JSON")))
    except (UnicodeError, ValueError, TypeError, RecursionError) as exc:
        raise InputError("Invalid bounded UTF-8 material JSON.") from exc
    if not isinstance(data, dict):
        raise InputError("Material must be a JSON object.")
    provenance = data.get("provenance")
    if not isinstance(provenance, str) or not provenance.strip() or len(provenance) > 512:
        raise InputError("Material requires a nonempty provenance description (max 512 characters).")
    trailer = data.get("trailer_skip")
    if isinstance(trailer, bool) or not isinstance(trailer, int) or trailer < 0:
        raise InputError("Material requires a nonnegative integer trailer_skip.")
    mode = data.get("mode")
    if mode == "known-key":
        if set(data) != {"mode", "key_words", "seed_mix", "trailer_skip", "provenance"}:
            raise InputError("Unexpected or missing known-key fields.")
        words = data["key_words"]
        if not isinstance(words, list) or len(words) != 4:
            raise InputError("key_words must contain four unsigned 32-bit integers.")
        return LazyStringCandidate(tuple(words), data["seed_mix"], trailer, provenance)
    if mode == "derived":
        fields = {"mode", "left", "right", "seed_words", "base_words", "shuffle_key_words",
                  "shuffle_seeds", "shuffle_table", "key_slots", "state", "mix_ops", "trailer_skip", "provenance"}
        if set(data) != fields:
            raise InputError("Unexpected or missing derived-material fields.")
        try:
            def seq(name):
                if not isinstance(data[name], list):
                    raise ValueError("expected list")
                return tuple(data[name])
            raw_ops = seq("mix_ops")
            if not all(isinstance(op, list) for op in raw_ops):
                raise ValueError("invalid operations")
            material = KnownMaterial(
                data["left"], data["right"], seq("seed_words"), seq("base_words"),
                seq("shuffle_key_words"), seq("shuffle_seeds"), seq("shuffle_table"),
                seq("key_slots"), data["state"], tuple(tuple(op) for op in raw_ops),
            )
            keys, seed = derive_lazy_material(material)
        except (TypeError, ValueError, OverflowError) as exc:
            raise InputError("Invalid or unresolved derived-material fields.") from exc
        return LazyStringCandidate(keys, seed, trailer, provenance)
    raise InputError("Material mode must be known-key or derived.")


def exclusive_write(path: Path, data: bytes) -> None:
    """Write atomically and never replace an existing path or follow a symlink."""
    temp = None
    try:
        fd, temp = tempfile.mkstemp(prefix=".luast-l2-", dir=str(path.parent))
        with os.fdopen(fd, "wb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.link(temp, path)  # atomic and fails if path exists, including a symlink
    except FileExistsError as exc:
        raise InputError("Output already exists; it was not overwritten.") from exc
    except OSError as exc:
        raise InputError("Cannot create output file.") from exc
    finally:
        if temp is not None:
            try:
                os.unlink(temp)
            except OSError:
                pass


def _report(payload: dict) -> None:
    print(json.dumps(payload, ensure_ascii=True, sort_keys=True))


def inspect(path: Path):
    try:
        text = read_bounded(path, MAX_INPUT_BYTES).decode("utf-8-sig", errors="strict")
    except UnicodeError as exc:
        raise InputError("Input is not valid UTF-8.") from exc
    return analyze_v113(text)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Static Luast v1.1.3 Level 2 tools; never runs input scripts.")
    modes = parser.add_subparsers(dest="command", required=True)
    for name in ("analyze", "recover"):
        sub = modes.add_parser(name, help="Analyze a script" if name == "analyze" else "Attempt source recovery, fail closed")
        sub.add_argument("input", type=Path)
        if name == "recover":
            sub.add_argument("-o", "--output", type=Path, required=True)
    sub = modes.add_parser("decrypt-string", help="Decode one binary lazy string with known material and an independent digest")
    sub.add_argument("ciphertext", type=Path)
    sub.add_argument("--material", type=Path, required=True)
    sub.add_argument("--reference-sha256", required=True)
    sub.add_argument("--reference-source", required=True, help="Provenance of independent plaintext digest")
    sub.add_argument("-o", "--output", type=Path, required=True)
    args = parser.parse_args(argv)

    try:
        if args.command in ("analyze", "recover"):
            if args.command == "recover" and args.input.resolve() == args.output.resolve():
                raise InputError("Input and output paths must differ.")
            if args.command == "recover" and os.path.lexists(args.output):
                raise InputError("Output already exists; it was not overwritten.")
            result = inspect(args.input)
            payload = result.to_dict()
            payload["tool"] = "luast-level2-standalone"
            payload["output_written"] = False
            if args.command == "recover" and result.status == "LEVEL1_SUCCESS":
                payload["status"] = "NOT_LEVEL2"
            _report(payload)
            # This Level 2-only tool does not output source from a Level 1 form.
            return 3 if result.status == "LEVEL2_ANALYSIS_INCOMPLETE" else 1

        if args.output.resolve() in (args.ciphertext.resolve(), args.material.resolve()):
            raise InputError("Output must differ from inputs.")
        ciphertext = read_bounded(args.ciphertext, MAX_BUFFER_BYTES)
        candidate = load_material(args.material)
        reference = IndependentReference(args.reference_sha256, args.reference_source)
        check = validate_lazy_candidate(ciphertext, candidate, reference)
        if not check.reference_matched:
            _report({"tool": "luast-level2-standalone", "status": check.status, "reason": check.reason,
                     "output_written": False, "vm_key_verified": False, "source_recovered": False})
            return 3
        plaintext = decrypt_lazy_string(ciphertext, candidate.key_words, candidate.seed_mix, candidate.trailer_skip)
        exclusive_write(args.output, plaintext)
        _report({"tool": "luast-level2-standalone", "status": "PARTIAL_SUCCESS", "output_written": True,
                 "output_kind": "one-lazy-string-not-source", "reference_provenance_verified": False,
                 "vm_key_verified": False, "source_recovered": False})
        return 0
    except InputError as exc:
        _report({"tool": "luast-level2-standalone", "status": "INPUT_INVALID", "reason": str(exc),
                 "output_written": False, "source_recovered": False})
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
