"""Auditable, fail-closed Luast v1.1.3 research stages.

No stages in this module execute an input, decrypt with guessed keys, assert
Hercules compatibility, or pass unvalidated data to a bytecode parser. This is
an opt-in diagnostic API, separate from source recovery and bot output.
"""
from __future__ import annotations

import hashlib
import re
from dataclasses import asdict, dataclass, field
from typing import Any

from .level1 import recover_level1
from .devirt import devirtualize
from .lazy_sites import find_lazy_sites
from .level2 import (Level2Dump, _parse_variable_level2_layout,
                     extract_guarded_level2_entry, extract_level2_constants)
from .lexer import LuaSyntaxError
from .parser import parse
from .scheduler_chain import count_initialization_hints, dependency_chain, find_shuffle_literal_hint

MAX_INPUT_BYTES = 4 * 1024 * 1024
MAX_RECORDS = 65535
STAGES = (
    "payload_detection", "version_detection", "level1_processing", "level1_validation",
    "level2_structure_analysis", "vm_metadata_analysis", "key_validation",
    "level2_payload_validation", "bytecode_parsing", "prototype_reconstruction",
    "luau_decompilation", "output_cleaning", "luau_syntax_validation",
)


@dataclass(frozen=True)
class Stage:
    name: str
    state: str
    code: str
    detail: str


@dataclass
class ResearchReport:
    status: str = "LEVEL2_ANALYSIS_INCOMPLETE"
    version: str | None = None
    stages: list[Stage] = field(default_factory=list)
    evidence: dict[str, Any] = field(default_factory=dict)
    warnings: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def validate_metadata(dump: Level2Dump) -> tuple[bool, str]:
    """Independently re-parse the three known post-Base85 scheduler tables.

    Equality validates only the known structural profile. It does not prove a
    key, source behavior, instruction semantics, or that the data is bytecode.
    """
    if not isinstance(dump, Level2Dump) or dump.layout is None:
        return False, "No parsed Level 2 scheduler metadata."
    layout = dump.layout
    count = len(layout.records)
    if not 2 <= count <= MAX_RECORDS or len(dump.blobs) != 3:
        return False, "Record count or blob count is outside the supported profile."
    if len(layout.instructions) != count or len(layout.dependency_links) != count - 1:
        return False, "Scheduler record, entry, and link counts do not agree."
    by_size: dict[int, Any] = {}
    for blob in dump.blobs:
        if not isinstance(blob.decoded, bytes) or len(blob.decoded) in by_size:
            return False, "Duplicate or invalid decoded array."
        if (isinstance(blob.pool_index, bool) or not isinstance(blob.pool_index, int)
                or blob.pool_index < 1 or blob.pool_index not in dump.constants):
            return False, "Array pool index is unresolved."
        encoded = dump.constants[blob.pool_index]
        if not isinstance(encoded, bytes) or len(encoded) != blob.encoded_length:
            return False, "Array pool reference or encoded length does not match."
        by_size[len(blob.decoded)] = blob
    sizes = (15 * count, 4 * count, 2 * (count - 1))
    if len(set(sizes)) != 3 or set(by_size) != set(sizes):
        return False, "Decoded array lengths do not match the scheduler profile."
    if len({blob.pool_index for blob in dump.blobs}) != 3:
        return False, "Array pool references are not unique."
    try:
        parsed = _parse_variable_level2_layout([by_size[size] for size in sizes], count)
    except (IndexError, TypeError, ValueError, OverflowError):
        return False, "Scheduler metadata cannot be parsed."
    if parsed is None or parsed != layout:
        return False, "Scheduler bytes do not validate against parsed metadata."
    return True, "Known-profile scheduler tables re-parsed; opcode semantics and keys remain unresolved."


def _banner(src: str) -> str:
    for line in src.splitlines()[:5]:
        s = line.strip()
        if s.startswith("--") and "luast" in s.lower():
            return s.lstrip("- ").strip()
    return ""


def analyze_v113(src: str) -> ResearchReport:
    """Analyze known v1.1.3 paths without emitting source or mutating a VM.

    v1.1.3 Level 1 is a separate recognized source form, not a proven outer
    encryption layer that every Level 2 file must first pass through.
    """
    report = ResearchReport()
    result: dict[str, Stage] = {}

    def set_stage(name: str, state: str, code: str, detail: str) -> None:
        result[name] = Stage(name, state, code, detail)

    def finish() -> ResearchReport:
        report.stages = [result.get(name, Stage(name, "blocked", "LEVEL2_ANALYSIS_INCOMPLETE",
                                                "Required earlier evidence is unavailable."))
                         for name in STAGES]
        return report

    if not isinstance(src, str) or not src:
        report.status = "INPUT_INVALID"
        set_stage("payload_detection", "failed", "INPUT_INVALID", "Input is empty or is not text.")
        return finish()
    try:
        size = len(src.encode("utf-8", errors="strict"))
    except UnicodeError:
        report.status = "INPUT_INVALID"
        set_stage("payload_detection", "failed", "INPUT_INVALID", "Input contains invalid Unicode.")
        return finish()
    if size > MAX_INPUT_BYTES:
        report.status = "INPUT_INVALID"
        set_stage("payload_detection", "failed", "INPUT_INVALID", "Input exceeds the size limit.")
        return finish()
    banner = _banner(src)
    if not banner:
        report.status = "INPUT_UNRECOGNIZED"
        set_stage("payload_detection", "failed", "INPUT_UNRECOGNIZED", "No Luast banner in the first five lines.")
        return finish()
    set_stage("payload_detection", "passed", "LUAST_BANNER_DETECTED", "Luast banner detected; not evidence of a valid payload.")
    match = re.search(r"\bluast\s+v?(\d+(?:\.\d+){1,2})\b", banner, re.IGNORECASE)
    if not match:
        report.status = "UNSUPPORTED_VERSION"
        set_stage("version_detection", "failed", "UNSUPPORTED_VERSION", "The banner does not identify a supported version.")
        return finish()
    report.version = match.group(1)
    if report.version != "1.1.3":
        report.status = "UNSUPPORTED_VERSION"
        set_stage("version_detection", "failed", "UNSUPPORTED_VERSION", "This research path handles only v1.1.3; other paths are unchanged.")
        return finish()
    set_stage("version_detection", "passed", "VERSION_DETECTED", "Banner declares v1.1.3; the banner is not authentication.")
    try:
        tree = parse(src)
    except (LuaSyntaxError, ValueError, TypeError, IndexError, OverflowError, RecursionError):
        report.status = "INPUT_PARSE_FAILED"
        set_stage("level1_processing", "failed", "INPUT_PARSE_FAILED", "Source parsing failed or the input is truncated; Level 2 is not established.")
        return finish()

    try:
        level1 = recover_level1(tree)
    except (ValueError, TypeError, IndexError, OverflowError, RecursionError):
        report.status = "LEVEL2_ANALYSIS_INCOMPLETE"
        set_stage("level1_processing", "failed", "LEVEL2_ANALYSIS_INCOMPLETE", "Level 1 analysis failed; no Level 2 claim was made.")
        return finish()
    if level1 is not None:
        set_stage("level1_processing", "passed", "LEVEL1_SUCCESS", "A supported Level 1 source form was reconstructed.")
        try:
            parse(level1)
        except (LuaSyntaxError, ValueError, TypeError, IndexError, OverflowError, RecursionError):
            report.status = "LEVEL1_VALIDATION_FAILED"
            set_stage("level1_validation", "failed", "LEVEL1_VALIDATION_FAILED", "The recovered text did not parse with the bundled parser.")
            return finish()
        set_stage("level1_validation", "passed", "LEVEL1_SUCCESS", "Bundled subset parser accepted the recovered text; behavior is not verified.")
        report.status = "LEVEL1_SUCCESS"
        for name in STAGES[4:-1]:
            set_stage(name, "not_applicable", "NOT_APPLICABLE", "Level 1 form; this is not a Level 2 result.")
        set_stage("luau_syntax_validation", "blocked", "LEVEL2_ANALYSIS_INCOMPLETE", "Official Luau syntax validation was not run by this diagnostic.")
        return finish()

    try:
        dump = extract_level2_constants(tree)
        if dump is None:
            dump = extract_guarded_level2_entry(tree)
    except (RuntimeError, ValueError, TypeError, IndexError, OverflowError, RecursionError):
        dump = None
        report.warnings.append("Known Level 2 structure analysis failed; this is not a proven format diagnosis.")
    if dump is None:
        set_stage("level1_processing", "unresolved", "LEVEL2_ANALYSIS_INCOMPLETE", "Not a recognized Level 1 form.")
        set_stage("level1_validation", "blocked", "LEVEL2_ANALYSIS_INCOMPLETE", "No Level 1 source to validate.")
        set_stage("level2_structure_analysis", "unresolved", "VM_METADATA_UNRESOLVED", "Known Level 2 structure not established; malformed and unsupported variants cannot be distinguished here.")
        report.status = "VM_METADATA_UNRESOLVED"
        return finish()

    set_stage("level1_processing", "not_applicable", "NOT_APPLICABLE", "This recognized Level 2 layout is not the Level 1 source form.")
    set_stage("level1_validation", "not_applicable", "NOT_APPLICABLE", "There is no Level 1 source to validate for this layout.")
    set_stage("level2_structure_analysis", "passed", "LEVEL2_DETECTED", "Known post-Base85 scheduler layout recognized; not source or bytecode.")
    ok, detail = validate_metadata(dump)
    if not ok:
        set_stage("vm_metadata_analysis", "failed", "VM_METADATA_UNRESOLVED", detail)
        report.status = "VM_METADATA_UNRESOLVED"
        return finish()
    set_stage("vm_metadata_analysis", "passed", "VM_METADATA_PARSED", detail)
    report.evidence = {
        "profile": dump.profile,
        "pool_snapshot": dump.pool_snapshot,
        "pool_entries": len(dump.constants),
        "pool_shuffles": dump.shuffles,
        "outer_states": dump.state_count if dump.state_count else None,
        "outer_reachable_states": dump.reachable_states if dump.state_count else None,
        "scheduler_records": len(dump.layout.records),
        "scheduler_entries": len(dump.layout.instructions),
        "dependency_links": len(dump.layout.dependency_links),
        "terminal_entry": dump.layout.terminal_instruction,
        "opcode_histogram": dump.layout.opcode_histogram,
        "decoded_arrays": [{"pool_index": blob.pool_index,
                            "encoded_length": blob.encoded_length,
                            "decoded_length": len(blob.decoded),
                            "sha256": hashlib.sha256(blob.decoded).hexdigest()}
                           for blob in dump.blobs],
        "vm_key_verified": False,
        "vm_payload_validated": False,
        "bytecode_identified": False,
        "source_recovered": False,
    }
    chain = dependency_chain(dump.layout)
    report.evidence["scheduler_dependency_chain"] = (None if chain is None else {
        "root_record": chain[0], "terminal_record": chain[-1], "record_count": len(chain),
        "classification": "decoded_graph_only",
        "matching_initialization_syntax": count_initialization_hints(tree, len(chain), chain[0]),
        "wrapper_initialization_verified": False, "execution_verified": False,
        "keys_verified": False,
    })
    literal_hint = find_shuffle_literal_hint(tree, len(dump.layout.records))
    report.evidence["scheduler_literal_group_hint"] = (None if literal_hint is None else {
        "group_length": len(literal_hint[0]), "encrypted_word_count": len(literal_hint[1]),
        "classification": "syntax_only", "dataflow_verified": False, "keys_verified": False,
    })
    # The 408-record recognizer has a devirtualizable outer dispatcher; the
    # guarded-entry profile does not. Site hints are lexical observations and
    # never change any of the fail-closed gates below.
    if dump.profile == "luast-v1.1.3-level2-408-state-static-data":
        try:
            report.evidence["lazy_buffer_sites"] = find_lazy_sites(devirtualize(tree), dump.constants)
        except (RuntimeError, ValueError, TypeError, IndexError, OverflowError, RecursionError):
            report.warnings.append("Lazy-buffer site analysis did not complete.")
    else:
        report.evidence["lazy_buffer_sites"] = None
        report.warnings.append("Lazy-buffer site scan is not available for the guarded-entry profile.")
    report.warnings.extend([
        "Base85-decoded scheduler entries are intermediate data, not proven Lua/Luau or Hercules instructions.",
        "Scheduler record byte 2 and runtime key derivation are not fully understood.",
        "The recognized pool snapshot may not reflect later runtime mutations.",
        "Lazy-buffer sites are lexical hints: linkage, state reachability, keys and plaintext are not proved.",
    ])
    set_stage("key_validation", "blocked", "LEVEL2_ANALYSIS_INCOMPLETE", "VM state, key provenance and independent key evidence are unavailable.")
    report.status = "LEVEL2_ANALYSIS_INCOMPLETE"
    return finish()
