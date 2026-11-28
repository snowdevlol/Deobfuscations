"""Import saved HTTP responses into an offline Obscura decoding bundle."""

from __future__ import annotations

import argparse
import base64
import binascii
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import parse_qs, urlsplit, urlunsplit

from response import decode_response
from unpack import unpack


# Some HTTP debugger exports use the system decimal separator for metadata.
# Only standalone numeric object values are repaired; quoted body data is intact.
DECIMAL_COMMA = re.compile(
    r'(?m)^(\s*"[^"\r\n]+"\s*:\s*-?\d+),(\d+)(,?\s*)$'
)


def load_capture(path: Path) -> list[dict]:
    """Read the HTTP debugger's array export, including decimal-comma metadata."""
    source = Path(path).read_text(encoding="utf-8-sig")
    try:
        records = json.loads(source)
    except json.JSONDecodeError:
        repaired, count = DECIMAL_COMMA.subn(r"\1.\2\3", source)
        if not count:
            raise ValueError("Invalid HTTP capture JSON") from None
        try:
            records = json.loads(repaired)
        except json.JSONDecodeError as error:
            raise ValueError("Invalid HTTP capture JSON after numeric metadata repair") from error
    if not isinstance(records, list) or not records:
        raise ValueError("HTTP capture must contain a nonempty array of requests")
    for index, record in enumerate(records):
        if not isinstance(record, dict) or not isinstance(record.get("url"), str):
            raise ValueError(f"HTTP capture record {index} has no URL")
        if not isinstance(record.get("response"), dict):
            raise ValueError(f"HTTP capture record {index} has no response object")
    return records


def response_body(record: dict) -> bytes:
    """Join saved response packets without changing whitespace or line endings."""
    packets = record["response"].get("content", [])
    if not isinstance(packets, list):
        raise ValueError("HTTP response content must be an array of packets")
    body = bytearray()
    for packet in packets:
        if not isinstance(packet, dict) or not isinstance(packet.get("content"), str):
            raise ValueError("HTTP response packet has no string content")
        if packet.get("isWebSocket"):
            raise ValueError("WebSocket packets are not HTTP response bodies")
        if packet.get("payloadBase64"):
            try:
                body.extend(base64.b64decode(packet["content"], validate=True))
            except (ValueError, binascii.Error) as error:
                raise ValueError("Invalid Base64 HTTP response packet") from error
        else:
            if packet.get("isText") is False:
                raise ValueError("Binary HTTP response packets require Base64 encoding")
            body.extend(packet["content"].encode("utf-8"))
    declared_size = record["response"].get("contentSizeUnzip")
    if declared_size is not None:
        if not isinstance(declared_size, int) or declared_size < 0:
            raise ValueError("Invalid uncompressed HTTP response size")
        if len(body) != declared_size:
            raise ValueError(
                f"Incomplete HTTP response: expected {declared_size} bytes, "
                f"captured {len(body)}"
            )
    return bytes(body)


def _success(record: dict) -> bool:
    status = record["response"].get("statusCode", record.get("status"))
    try:
        return 200 <= int(status) < 300
    except (ValueError, TypeError):
        return False


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _bundle(records: list[dict], bodies: list[bytes]) -> tuple[dict, dict]:
    wrappers: dict[tuple[str, str], dict] = {}
    pages: dict[tuple[str, str], dict] = {}
    for index, (record, body) in enumerate(zip(records, bodies)):
        if not _success(record):
            continue
        parsed = urlsplit(record["url"])
        query = parse_qs(parsed.query)
        download = re.fullmatch(r"/[^/]+/([A-Za-z0-9_-]+)/download", parsed.path)
        key = re.fullmatch(r"/k/([A-Za-z0-9_-]+)", parsed.path)
        if download and query.get("rt") != ["1"]:
            try:
                chunks = unpack(body.decode("utf-8-sig"))
            except (UnicodeError, ValueError):
                continue
            if not chunks or len(max(chunks, key=len)) < 1000:
                continue
            wrappers.setdefault((download[1], _sha(body)), {
                "index": index, "token": download[1], "body": body, "chunks": chunks,
            })
        elif key and query.get("pg") == ["1"] and body.startswith(b"NMC:"):
            # Validate framing and the session key before accepting the candidate.
            bundle = decode_response(body)
            pages.setdefault((key[1], _sha(body)), {
                "index": index, "token": key[1], "body": body, "bundle": bundle,
            })
    matches = [(wrapper, page) for wrapper in wrappers.values()
               for page in pages.values() if wrapper["token"] == page["token"]]
    if not matches:
        raise ValueError("HTTP capture has no matching VM download and NMC page response")
    if len(matches) != 1:
        raise ValueError("HTTP capture contains ambiguous VM/page sessions; export one session")
    return matches[0]


def import_capture(path: Path, output: Path) -> dict:
    """Extract a unique matching VM/key/pages bundle without executing Lua."""
    path, output = Path(path).resolve(), Path(output).resolve()
    records = load_capture(path)
    bodies = [response_body(record) for record in records]
    wrapper, page = _bundle(records, bodies)
    bundle = page["bundle"]
    chunks = wrapper["chunks"]
    files = {
        "vm.lua": wrapper["body"],
        "payload.lua": max(chunks, key=len),
        "pages_response.txt": page["body"],
        "session_key.txt": (bundle.session_key + "\n").encode("ascii"),
        "split.bin": bundle.split_blob,
    }
    for index, chunk in enumerate(chunks):
        files[f"chunk_{index:02d}.lua"] = chunk
    for index, body in enumerate(bodies):
        files[f"{index:04d}.response.bin"] = body
    # Validate everything and check all collisions before creating any files.
    if output.exists() and not output.is_dir():
        raise ValueError("HTTP import output must be a directory")
    if any((output / name).exists() for name in (*files, "manifest.json")):
        raise ValueError("Output already contains an HTTP import; choose a fresh directory")

    provenance = []
    for index, record in enumerate(records):
        parsed = urlsplit(record["url"])
        provenance.append({
            "index": index,
            "capture_id": record.get("id"),
            "method": record.get("method"),
            "url": urlunsplit((parsed.scheme, parsed.netloc, parsed.path, "", "")),
            "query_fields": list(parse_qs(parsed.query, keep_blank_values=True)),
            "status": record["response"].get("statusCode", record.get("status")),
            "response_file": f"{index:04d}.response.bin",
            "packet_count": len(record["response"].get("content", [])),
        })
    manifest = {
        "kind": "http_capture_import",
        "imported_at": datetime.now(timezone.utc).isoformat(),
        "source_capture": str(path),
        "source_sha256": _sha(path.read_bytes()),
        "requests": provenance,
        "wrapper_record": wrapper["index"],
        "pages_record": page["index"],
        "files": {name: {"bytes": len(data), "sha256": _sha(data)}
                  for name, data in files.items()},
        "payload": "payload.lua",
        "chunks": [f"chunk_{index:02d}.lua" for index in range(len(chunks))],
        "transport": {
            "page_count": bundle.page_count,
            "split_bytes": len(bundle.split_blob),
            "session_key_file": "session_key.txt",
            "split_file": "split.bin",
        },
    }
    output.mkdir(parents=True, exist_ok=True)
    for name, data in files.items():
        with (output / name).open("xb") as target:
            target.write(data)
    with (output / "manifest.json").open("x", encoding="utf-8") as target:
        json.dump(manifest, target, ensure_ascii=False, indent=2)
        target.write("\n")
    return manifest


def _origin(url: str) -> tuple[str, str]:
    parsed = urlsplit(url)
    return parsed.scheme.lower(), parsed.netloc.lower()


def _keyed_selection(records: list[dict], bodies: list[bytes]) -> tuple[dict, dict, dict]:
    """Select both stages without running Lua or revealing captured credentials."""
    from fetch import is_standalone_vm

    cores: dict[tuple[tuple[str, str], str, str], dict] = {}
    wrappers: dict[tuple, dict] = {}
    pages: dict[tuple, dict] = {}
    for index, (record, body) in enumerate(zip(records, bodies)):
        if not _success(record):
            continue
        parsed = urlsplit(record["url"])
        query = parse_qs(parsed.query, keep_blank_values=True)
        origin = _origin(record["url"])
        session = tuple((field, tuple(query.get(field, [])))
                        for field in ("key", "hwid", "uid", "exec"))
        script = re.fullmatch(r"/scripts/([A-Za-z0-9_-]+)", parsed.path)
        key = re.fullmatch(r"/k/([A-Za-z0-9_-]+)", parsed.path)
        if script and len(query.get("n", [])) == 1 and query["n"][0]:
            if is_standalone_vm(body):
                cores.setdefault((origin, parsed.path, _sha(body)), {
                    "index": index, "origin": origin, "path": parsed.path,
                    "body": body,
                })
        elif key and query.get("pg") == ["1"] and body.startswith(b"NMC:"):
            pages.setdefault((origin, key[1], _sha(body), session,
                              tuple(query.get("nonce", []))), {
                "index": index, "origin": origin, "token": key[1],
                "body": body, "query": query,
            })
        elif key and len(query.get("key", [])) == 1 and "pg" not in query:
            try:
                chunks = unpack(body.decode("utf-8-sig"))
            except (UnicodeError, ValueError):
                continue
            if not chunks or len(max(chunks, key=len)) < 1000:
                continue
            wrappers.setdefault((origin, key[1], _sha(body), session), {
                "index": index, "origin": origin, "token": key[1],
                "body": body, "chunks": chunks, "query": query,
            })

    if not cores:
        raise ValueError("HTTP capture has no key-system standalone VM response")
    if len(cores) != 1:
        raise ValueError("HTTP capture contains ambiguous key-system VM responses")
    core = next(iter(cores.values()))
    # The first loader and standalone response must belong to the same script.
    # A query-free script request is sufficient evidence; its Lua is never run.
    bootstraps = []
    for index, record in enumerate(records):
        parsed = urlsplit(record["url"])
        if (_success(record) and _origin(record["url"]) == core["origin"]
                and parsed.path == core["path"] and not parsed.query
                and not is_standalone_vm(bodies[index])):
            bootstraps.append(index)
    if not bootstraps:
        raise ValueError("HTTP capture has no matching key-system bootstrap response")
    core["bootstrap_record"] = bootstraps[0]

    matches = []
    for wrapper in wrappers.values():
        for page in pages.values():
            if wrapper["origin"] != page["origin"] or wrapper["token"] != page["token"]:
                continue
            # A shared endpoint can carry different script-key sessions. Match
            # credentials in memory, but never persist them in the manifest.
            if not page["query"].get("key") or wrapper["query"]["key"] != page["query"]["key"]:
                continue
            if any(wrapper["query"].get(field) != page["query"].get(field)
                   for field in ("hwid", "uid", "exec")
                   if field in wrapper["query"] and field in page["query"]):
                continue
            matches.append((wrapper, page))
    if not matches:
        raise ValueError("HTTP capture has no matching keyed VM and NMC page response")
    if len(matches) != 1:
        raise ValueError("HTTP capture contains ambiguous keyed VM/page sessions; export one session")
    wrapper, page = matches[0]
    return core, wrapper, page


def detect_keyed_capture(path: Path) -> bool:
    """Recognize a key-system capture, including incomplete captures to reject.

    This classifier does not decode transport keys, create files, or execute Lua.
    Detailed completeness and ambiguity checks belong to ``import_keyed_capture``.
    """
    from fetch import is_standalone_vm

    records = load_capture(Path(path))
    for record in records:
        if not _success(record):
            continue
        parsed = urlsplit(record["url"])
        query = parse_qs(parsed.query, keep_blank_values=True)
        if (re.fullmatch(r"/scripts/[A-Za-z0-9_-]+", parsed.path)
                and "n" in query and is_standalone_vm(response_body(record))):
            return True
        if (re.fullmatch(r"/k/[A-Za-z0-9_-]+", parsed.path)
                and "key" in query and "pg" not in query):
            try:
                chunks = unpack(response_body(record).decode("utf-8-sig"))
            except (ValueError, UnicodeError):
                continue
            if chunks and len(max(chunks, key=len)) >= 1000:
                return True
    return False


def validate_keyed_capture_identity(
    path: Path, *, main_token: str, origin: str | None = None,
) -> None:
    """Check the selected main stage against statically recovered loader config.

    The caller should do this after recovering the key-system core and before
    recovering the main stage. Comparisons stay in memory and errors are redacted.
    """
    if not isinstance(main_token, str) or not main_token:
        raise ValueError("Key-system configuration has no main endpoint")
    records = load_capture(Path(path))
    bodies = [response_body(record) for record in records]
    _, wrapper, _ = _keyed_selection(records, bodies)
    if wrapper["token"] != main_token:
        raise ValueError("Captured main endpoint does not match the key-system configuration")
    if origin is not None and wrapper["origin"] != _origin(origin):
        raise ValueError("Captured main origin does not match the key-system configuration")


def _redacted_provenance(records: list[dict]) -> list[dict]:
    """Describe requests while retaining only query names and public route names."""
    provenance = []
    for index, record in enumerate(records):
        parsed = urlsplit(record["url"])
        segments = parsed.path.split("/")
        path = "/".join(segment if segment in ("", "scripts", "k", "download")
                        else "<redacted>" for segment in segments)
        # Strip any user-info credentials as well as query values and fragments.
        host = parsed.hostname or ""
        if ":" in host:
            host = "[" + host + "]"
        if parsed.port is not None:
            host += ":" + str(parsed.port)
        provenance.append({
            "index": index,
            "capture_id": record.get("id"),
            "method": record.get("method"),
            "url": urlunsplit((parsed.scheme, host, path, "", "")),
            "query_fields": list(parse_qs(parsed.query, keep_blank_values=True)),
            "status": record["response"].get("statusCode", record.get("status")),
            "response_file": f"{index:04d}.response.bin",
            "packet_count": len(record["response"].get("content", [])),
        })
    return provenance


def _file_metadata(files: dict[str, bytes]) -> dict:
    return {name: {"bytes": len(data), "sha256": _sha(data)}
            for name, data in files.items()}


def import_keyed_capture(
    path: Path, output: Path, *, main_token: str | None = None,
) -> dict:
    """Import the key-system core and matching main bundle without executing Lua.

    All captured response bodies are retained once under ``http_capture``. The
    original debugger export remains at its source path; generated provenance
    records its hash and redacts endpoint tokens and query values.
    """
    path, output = Path(path).resolve(), Path(output).resolve()
    records = load_capture(path)
    bodies = [response_body(record) for record in records]
    core, wrapper, page = _keyed_selection(records, bodies)
    if main_token is not None and wrapper["token"] != main_token:
        raise ValueError("Captured main endpoint does not match the key-system configuration")
    chunks = wrapper["chunks"]
    nonce_values = page["query"].get("nonce", [])
    if len(nonce_values) != 1:
        raise ValueError("Keyed page request must contain one nonce")
    bundle = decode_response(
        page["body"], nonce=nonce_values[0],
        source=max(chunks, key=len).decode("utf-8-sig"),
    )
    imported_at = datetime.now(timezone.utc).isoformat()
    provenance = {
        "imported_at": imported_at,
        "source_capture": str(path),
        "source_sha256": _sha(path.read_bytes()),
    }
    raw_files = {f"{index:04d}.response.bin": body for index, body in enumerate(bodies)}
    core_files = {"vm.lua": core["body"], "payload.lua": core["body"]}
    main_files = {
        "vm.lua": wrapper["body"], "payload.lua": max(chunks, key=len),
        "pages_response.txt": page["body"],
        "session_key.txt": (bundle.session_key + "\n").encode("ascii"),
        "split.bin": bundle.split_blob,
        **{f"chunk_{index:02d}.lua": chunk for index, chunk in enumerate(chunks)},
    }
    transport = {
        "page_count": bundle.page_count, "split_bytes": len(bundle.split_blob),
        "session_key_file": "session_key.txt", "split_file": "split.bin",
    }
    raw_manifest = {
        "kind": "http_capture_provenance", **provenance,
        "requests": _redacted_provenance(records), "files": _file_metadata(raw_files),
    }
    core_manifest = {
        "kind": "http_capture_import", **provenance,
        "standalone": True, "payload": "payload.lua", "chunks": [],
        "bootstrap_record": core["bootstrap_record"], "wrapper_record": core["index"],
        "raw_capture_manifest": "../../http_capture/manifest.json",
        "files": _file_metadata(core_files),
    }
    main_manifest = {
        "kind": "http_capture_import", **provenance,
        "wrapper_record": wrapper["index"], "pages_record": page["index"],
        "payload": "payload.lua",
        "chunks": [f"chunk_{index:02d}.lua" for index in range(len(chunks))],
        "transport": transport, "raw_capture_manifest": "../http_capture/manifest.json",
        "files": _file_metadata(main_files),
    }
    manifest = {
        "kind": "keyed_http_capture_import", **provenance,
        "executed": False, "raw_capture_manifest": "http_capture/manifest.json",
        "stages": {
            "key_system": {
                "capture": "key_system/capture",
                "manifest": "key_system/capture/manifest.json",
                "payload": "key_system/capture/payload.lua",
                "standalone": True, "wrapper_record": core["index"],
                "bootstrap_record": core["bootstrap_record"],
            },
            "main": {
                "capture": "capture", "manifest": "capture/manifest.json",
                "payload": "capture/payload.lua", "wrapper_record": wrapper["index"],
                "pages_record": page["index"], "transport": transport,
            },
        },
    }
    pending: dict[Path, bytes] = {}
    for relative, files, stage_manifest in (
        ("http_capture", raw_files, raw_manifest),
        ("key_system/capture", core_files, core_manifest),
        ("capture", main_files, main_manifest),
    ):
        for name, data in files.items():
            pending[Path(relative) / name] = data
        pending[Path(relative) / "manifest.json"] = (
            json.dumps(stage_manifest, ensure_ascii=True, indent=2) + "\n"
        ).encode("utf-8")
    pending[Path("import.manifest.json")] = (
        json.dumps(manifest, ensure_ascii=True, indent=2) + "\n"
    ).encode("utf-8")
    # Complete validation and every collision check precede the first write.
    if output.exists() and not output.is_dir():
        raise ValueError("HTTP import output must be a directory")
    for relative in pending:
        target = output / relative
        if target.exists():
            raise ValueError("Output already contains an HTTP import; choose a fresh directory")
        for parent in target.parents:
            if parent == output.parent:
                break
            if parent.exists() and not parent.is_dir():
                raise ValueError("HTTP import output paths must be directories")
    for relative, data in pending.items():
        target = output / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("xb") as handle:
            handle.write(data)
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Saved HTTP debugger JSON export")
    parser.add_argument("-o", "--output", type=Path, required=True,
                        help="Fresh directory for the extracted decoding bundle")
    args = parser.parse_args()
    try:
        if detect_keyed_capture(args.input):
            manifest = import_keyed_capture(args.input, args.output)
        else:
            manifest = import_capture(args.input, args.output)
    except (OSError, ValueError) as error:
        parser.exit(1, f"HTTP import failed: {error}\n")
    if manifest["kind"] == "keyed_http_capture_import":
        print("Extracted key-system and main decoding bundles")
        print(f"Key-system payload: {(args.output / 'key_system/capture/payload.lua').resolve()}")
        print(f"Main payload: {(args.output / 'capture/payload.lua').resolve()}")
        print(f"Manifest: {(args.output / 'import.manifest.json').resolve()}")
        return
    print(f"Extracted {manifest['files']['payload.lua']['bytes']} payload bytes; "
          f"{manifest['transport']['page_count']} split pages")
    print(f"Payload: {(args.output / 'payload.lua').resolve()}")
    print(f"Manifest: {(args.output / 'manifest.json').resolve()}")


if __name__ == "__main__":
    main()
