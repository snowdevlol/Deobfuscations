"""Conservative helpers for Obscura wrappers with one terminal HTTP loader."""

from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from clean import decode_string, tokenize


@dataclass(frozen=True)
class TerminalLoader:
    source: str
    url: str


def is_obscura_mixed_source(source: str) -> bool:
    """Recognize clear Obscura markers without classifying ordinary URLs."""
    return bool(
        re.search(
            r"(?:https?://)?(?:api\.)?obscuravm\.com|\[Obscura\]|"
            r"Detected and blocked by Obscura|OBSCURA_SCRIPT_ID",
            source,
            re.IGNORECASE,
        )
    )


def unique_terminal_http_loader(source: str) -> TerminalLoader | None:
    """Return a sole terminal `loadstring(game:HttpGet(https_url))()` call.

    This deliberately accepts only the direct syntax emitted by the current
    decompiler. Comments and whitespace are ignored by the lexer; extra code,
    another matching call, non-HTTPS URLs, and ambiguous tails are rejected.
    """
    tokens = [token for token in tokenize(source) if token.kind != "comment"]
    pattern = [
        "loadstring", "(", "game", ":", "HttpGet", "(", None, ")", ")", "(", ")"
    ]
    starts = []
    for start in range(len(tokens) - len(pattern) + 1):
        if all(
            expected is None
            or tokens[start + offset].text == expected
            for offset, expected in enumerate(pattern)
        ) and tokens[start + 6].kind == "string":
            starts.append(start)

    if len(starts) != 1:
        return None
    start = starts[0]
    call_end = start + len(pattern)
    tail = tokens[call_end:]
    if tail and tail[0].text == ";":
        tail = tail[1:]


    if any(token.text != "end" for token in tail):
        return None

    try:
        url = decode_string(tokens[start + 6].text).decode("utf-8")
        parsed = urlsplit(url)
    except (UnicodeDecodeError, ValueError):
        return None
    if (
        parsed.scheme.lower() != "https"
        or not parsed.netloc
        or any(ord(char) < 32 for char in url)
    ):
        return None

    snippet = source[
        tokens[start].start : tokens[call_end - 1].start + len(tokens[call_end - 1].text)
    ]
    return TerminalLoader(snippet, url)


def split_mixed_wrapper(source: str, *, root_fallback: bool) -> TerminalLoader | None:
    """Permit stripping only a proven root-fallback Obscura wrapper loader."""
    if not root_fallback or not is_obscura_mixed_source(source):
        return None
    return unique_terminal_http_loader(source)


def prepare_loader_core_output(
    source: str,
    full_source: str,
    output: Path,
    *,
    extraction: dict,
    source_functions: int,
    result_functions: int,
) -> tuple[str, dict, str]:
    """Keep a proven independent key-system client and the original mixed root.

    The caller has proved the CFG boundary and all dependencies. This pathway
    does not turn the dynamic, key-dependent download into a static user script.
    """
    sidecar = output.with_suffix(".mixed.lua")
    sidecar.write_text(full_source, encoding="utf-8")
    manifest = {
        "status": "loader_core_extracted",
        "result_kind": "key_system_loader",
        "result": output.name,
        "mixed_source": sidecar.name,
        "source_functions": source_functions,
        "result_functions": result_functions,
        "extraction": {"kind": "inline_protection_boundary", **extraction},
        "remote_body_fetched": False,
        "user_payload_recovered": False,
        "executed": False,
        "note": (
            "An independent key-system loader was separated from the inline "
            "protection prefix, retaining all proven dependencies. The final "
            "user script is downloaded later by Load and is not embedded in "
            "this capture. The full root is preserved in the mixed-source sidecar."
        ),
    }
    output.with_suffix(".manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=True, indent=2) + "\n", encoding="utf-8"
    )
    return (
        source,
        manifest,
        "Separated the independent key-system loader from inline protection; "
        "the final remote user script is not embedded in this capture.",
    )


def prepare_user_tail_output(
    source: str, full_source: str, output: Path, *, extraction: dict,
    source_functions: int, result_functions: int,
) -> tuple[str, dict, str]:
    """Preserve the mixed root beside a proved tail with shared helpers."""
    sidecar = output.with_suffix(".mixed.lua")
    sidecar.write_text(full_source, encoding="utf-8")
    manifest = {
        "status": "user_tail_extracted",
        "result_kind": "user_script",
        "result": output.name,
        "mixed_source": sidecar.name,
        "source_functions": source_functions,
        "result_functions": result_functions,
        "extraction": {"kind": "independent_tail", **extraction},
        "remote_body_fetched": False,
        "executed": False,
        "note": "The independent user tail retains its proved helper and numeric dependencies; the complete mixed root is preserved in the sidecar.",
    }
    output.with_suffix(".manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=True, indent=2) + "\n", encoding="utf-8"
    )
    return source, manifest, "Separated the user script, retaining its shared helper dependencies."


def prepare_mixed_output(
    source: str, output: Path, *, root_fallback: bool
) -> tuple[str, dict | None, str | None]:
    """Write the full-source sidecar and produce a manifest for mixed roots."""
    if not root_fallback or not is_obscura_mixed_source(source):
        return source, None, None

    sidecar = output.with_suffix(".mixed.lua")
    sidecar.write_text(source, encoding="utf-8")
    loader = split_mixed_wrapper(source, root_fallback=True)
    if loader is None:
        manifest = {
            "status": "mixed_source_kept",
            "result": output.name,
            "mixed_source": sidecar.name,
            "remote_body_fetched": False,
            "note": (
                "No unique terminal direct HTTPS loadstring(game:HttpGet(...))() "
                "call was proven. The complete decompilation is preserved in the "
                "mixed-source sidecar; the main result contains only this notice."
            ),
        }
        warning = (
            "Warning: Obscura and user code are mixed; no unambiguous terminal HTTP "
            "loader was found; the complete source is in the .mixed.lua sidecar."
        )
        source = (
            "-- The mixed wrapper could not be separated safely.\n"
            f"-- Full decompilation is preserved in {sidecar.name}.\n"
        )
    else:
        manifest = {
            "status": "terminal_loader_extracted",
            "result": output.name,
            "mixed_source": sidecar.name,
            "external_url": loader.url,
            "remote_body_fetched": False,
            "note": (
                "A unique terminal HTTP loader was extracted. The remote body may be "
                "retrieved as text from supported paste hosts; fetched Lua is not run."
            ),
        }
        source = loader.source.rstrip() + "\n"
        warning = (
            "Warning: Obscura and user code are mixed; only the terminal HTTP loader "
            "was written to the result. The remote body was not fetched."
        )
    manifest_path = output.with_suffix(".manifest.json")
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=True, indent=2) + "\n", encoding="utf-8"
    )
    return source, manifest, warning
