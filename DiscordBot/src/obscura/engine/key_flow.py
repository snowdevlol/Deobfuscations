"""Statically identify a key loader and retrieve its authorized main script.

The key-system VM is decoded by the existing offline reader first.  Only a
terminal, literal ``return module.Load({...})`` configuration is accepted here;
none of the recovered Lua, UI, relay or telemetry code is executed.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re

from clean import decode_string, tokenize
from fetch import (
    FetchError, HttpSession, Profile, decoder_profile_compatible,
    is_standalone_vm, unpack_download,
)
from response import decode_response


@dataclass(frozen=True)
class KeyConfig:
    origin: str
    token: str = field(repr=False)
    slug: str
    main: str = field(repr=False)
    keyless: bool = False


def _literal(token):
    if token.kind == "string":
        try:
            return decode_string(token.text).decode("utf-8")
        except (UnicodeError, ValueError):
            raise FetchError("Invalid key-system configuration string") from None
    if token.text in {"true", "false", "nil"}:
        return {"true": True, "false": False, "nil": None}[token.text]
    if token.kind == "number":
        # Other primitive configuration options are ignored, never evaluated.
        return ("number", token.text)
    raise FetchError("Key-system configuration must contain only literal values")


def extract_config(source: str) -> KeyConfig | None:
    """Recognize a terminal key-system Load call without running recovered Lua.

    A recognizable Load call with a dynamic or malformed configuration fails
    closed.  Ordinary scripts with no such terminal call return ``None``.
    The endpoint origin must be a literal used by both validation and download.
    """
    try:
        tokens = [token for token in tokenize(source) if token.kind != "comment"]
    except ValueError:
        raise FetchError("Cannot inspect the recovered key-system source") from None
    if tokens and tokens[-1].text == ";":
        tokens.pop()
    if not tokens or tokens[-1].text != ")":
        return None
    depth = 0
    opening = None
    for index in range(len(tokens) - 1, -1, -1):
        if tokens[index].text == ")":
            depth += 1
        elif tokens[index].text == "(":
            depth -= 1
            if depth == 0:
                opening = index
                break
    if opening is None or opening < 4:
        return None
    start = opening - 4
    tail = tokens[start : opening]
    if (tail[0].text != "return" or tail[1].kind != "name"
            or [item.text for item in tail[2:]] != [".", "Load"]):
        return None
    # The call must be the final return expression, not one inside an earlier
    # function.  Its table is deliberately a tiny literal grammar.
    cursor = start + 5
    if cursor >= len(tokens) or tokens[cursor].text != "{":
        raise FetchError("Key-system Load requires a static configuration table")
    cursor += 1
    values = {}
    while cursor < len(tokens) and tokens[cursor].text != "}":
        if (cursor + 2 >= len(tokens) or tokens[cursor].kind != "name"
                or tokens[cursor + 1].text != "="):
            raise FetchError("Unsupported key-system configuration table")
        name = tokens[cursor].text
        if name in values:
            raise FetchError("Duplicate key-system configuration field")
        values[name] = _literal(tokens[cursor + 2])
        cursor += 3
        if cursor < len(tokens) and tokens[cursor].text in {",", ";"}:
            cursor += 1
        elif cursor >= len(tokens) or tokens[cursor].text != "}":
            raise FetchError("Key-system configuration must contain only literal values")
    if [token.text for token in tokens[cursor:]] != ["}", ")"]:
        raise FetchError("Incomplete key-system configuration table")
    for name in ("token", "main"):
        if not isinstance(values.get(name), str) or not re.fullmatch(
            r"[A-Za-z0-9_-]{16,128}", values[name]
        ):
            raise FetchError("Invalid key-system routing configuration")
    if not isinstance(values.get("slug"), str) or not re.fullmatch(
        r"[A-Za-z0-9_-]{1,128}", values["slug"]
    ):
        raise FetchError("Invalid key-system service configuration")
    if "keyless" in values and not isinstance(values["keyless"], bool):
        raise FetchError("Invalid key-system keyless flag")
    receiver = tokens[start + 1].text
    if not any(
        [token.text for token in tokens[index : index + 5]]
        == [receiver, ".", "Load", "=", "function"]
        for index in range(start - 4)
    ):
        raise FetchError("Missing recovered key-system Load implementation")

    origins = set()
    for index in range(max(0, start - 3)):
        items = tokens[index : index + 4]
        if (len(items) != 4 or items[0].text != "local"
                or items[1].kind != "name" or items[2].text != "="
                or items[3].kind != "string"):
            continue
        origin = _literal(items[3])
        if origin not in {"https://obscuravm.com", "https://api.obscuravm.com"}:
            continue
        variable = items[1].text
        # Reject shadowing/reassignment of the selected origin binding.
        assignments = [offset for offset in range(start - 1)
                       if tokens[offset].text == variable
                       and tokens[offset + 1].text == "="]
        if assignments != [index + 1]:
            continue
        routes = set()
        for offset in range(start - 2):
            if (tokens[offset].text == variable
                    and tokens[offset + 1].text == ".."
                    and tokens[offset + 2].kind == "string"):
                routes.add(_literal(tokens[offset + 2]))
        if {"/keyvalidate/", "/k/"} <= routes:
            origins.add(origin)
    if len(origins) != 1:
        raise FetchError("Missing or ambiguous trusted key-system origin")
    return KeyConfig(
        origin=origins.pop(), token=values["token"], slug=values["slug"],
        main=values["main"], keyless=values.get("keyless", False),
    )


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def fetch_authorized(
    config: KeyConfig,
    output: Path,
    profile: Profile,
    session: HttpSession | None = None,
    *,
    page_context: dict | None,
    script_key: str,
) -> dict:
    """Validate the supplied key, then download main VM and its matching pages.

    Response bytes are preserved on failure.  Manifest/error diagnostics record
    only redacted routes and query *names*, independently of session history.
    """
    if not isinstance(config, KeyConfig):
        raise FetchError("A recovered key-system configuration is required")
    if config.origin not in {"https://obscuravm.com", "https://api.obscuravm.com"}:
        raise FetchError("Untrusted key-system origin")
    if (not all(isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9_-]{16,128}", value)
                for value in (config.token, config.main))
            or not isinstance(config.slug, str)
            or not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", config.slug)
            or not isinstance(config.keyless, bool)):
        raise FetchError("Invalid key-system routing configuration")
    if not isinstance(script_key, str):
        raise FetchError("The script key must be text")
    if not script_key and not config.keyless:
        raise FetchError("This key system requires a script key")
    output = Path(output).resolve()
    if output.exists() and (not output.is_dir() or any(output.iterdir())):
        raise FetchError("Main capture output must be a fresh directory")
    session = session or HttpSession()
    if isinstance(session, HttpSession) and page_context is not None:
        session.game_id = page_context.get("job", "")
    files = {}
    requests = []
    stage = "validation"
    decode_error_code = None

    def get(path, query, filename, safe_path):
        request = {"method": "GET", "url": config.origin + safe_path,
                   "query_fields": list(query)}
        requests.append(request)
        data = session.get(config.origin + path, query)
        if not isinstance(data, bytes):
            raise FetchError("The key-system request returned a non-byte response")
        files[filename] = data
        request["bytes"] = len(data)
        return data

    try:
        if not config.keyless:
            validation = get(
                "/keyvalidate/" + config.token + "/" + config.slug,
                {"key": script_key, "hwid": profile.hwid, "uid": profile.uid},
                "validation_response.json", "/keyvalidate/<redacted>/<service>",
            )
            try:
                valid = json.loads(validation)
            except (ValueError, UnicodeError):
                raise FetchError("The key validation response is invalid") from None
            if not isinstance(valid, dict) or valid.get("valid") is not True:
                raise FetchError("The script key was not accepted")
        stage = "main_download"
        endpoint = "/k/" + config.main
        wrapper = get(
            endpoint,
            {"key": script_key, "hwid": profile.hwid, "uid": profile.uid,
             "exec": profile.executor, "plr": profile.player, "pid": profile.place_id},
            "vm.lua", "/k/<redacted>",
        )
        chunks = unpack_download(wrapper)
        payload = max(chunks, key=len)
        if len(payload) < 1000 or b"function" not in payload:
            raise FetchError("The main script response contains no supported VM")
        files["payload.lua"] = payload
        for index, chunk in enumerate(chunks):
            files[f"chunk_{index:02d}.lua"] = chunk
        transport = None
        if not is_standalone_vm(payload):
            stage = "main_pages"
            if (not isinstance(page_context, dict)
                    or any(not isinstance(page_context.get(name), str)
                           or not page_context[name]
                           for name in ("job", "failure_suffix"))):
                raise FetchError("The main script requires a page-request context")
            page_nonce = get(
                endpoint, {"lk": "1", "n": "1"}, "page_nonce_response.txt",
                "/k/<redacted>",
            ).decode("ascii").strip()
            if not re.fullmatch(r"[0-9a-fA-F]{32}", page_nonce):
                raise FetchError("The server did not issue a main-script page nonce")
            reply = get(
                endpoint,
                {"lk": "1", "pg": "1", "nonce": page_nonce, "key": script_key,
                 "hwid": profile.hwid, "uid": profile.uid, "place": profile.place_id,
                 "job": page_context["job"], "exec": profile.executor,
                 "fe": page_nonce + page_context["failure_suffix"]},
                "pages_response.txt", "/k/<redacted>",
            )
            if reply.lstrip().startswith(b"NMC:"):
                stage = "main_decode"
            try:
                bundle = decode_response(
                    reply, nonce=page_nonce, source=payload.decode("utf-8-sig")
                )
            except (ValueError, UnicodeError) as error:
                if stage == "main_decode":
                    # Classify only exact known diagnostics. Unknown decoder
                    # messages may contain response data or request credentials.
                    decode_error_code = (
                        "decoder_static_arithmetic_unsupported"
                        if error.args == ("Unsupported static bootstrap arithmetic",)
                        else "nmc_decode_failed"
                    )
                raise
            files["session_key.txt"] = (bundle.session_key + "\n").encode("ascii")
            files["split.bin"] = bundle.split_blob
            transport = {
                "page_count": bundle.page_count, "split_bytes": len(bundle.split_blob),
                "session_key_file": "session_key.txt", "split_file": "split.bin",
            }
    except (FetchError, ValueError, UnicodeError, OSError):
        # Never copy an underlying HTTP exception: it may contain a credential
        # in a URL, URL path or echoed response body.
        message = {
            "validation": "The script key was not accepted or could not be validated",
            "main_download": "The authorized main-script download failed",
            "main_pages": "The authorized main-script page response was invalid or unavailable",
            "main_decode": "The main-script NMC response was received but could not be decoded locally",
        }[stage]
        output.mkdir(parents=True, exist_ok=True)
        for name, data in files.items():
            with (output / name).open("xb") as target:
                target.write(data)
        failure = {"kind": "authorized_key_flow", "status": "main_fetch_failed",
                   "stage": stage, "error": message, "requests": requests,
                   "payload": "payload.lua" if "payload.lua" in files else None}
        if decode_error_code is not None:
            failure["error_code"] = decode_error_code
        with (output / "fetch_failure.json").open("x", encoding="utf-8") as target:
            json.dump(failure, target, indent=2)
            target.write("\n")
        raise FetchError(f"{message}; raw responses saved to {output}") from None

    manifest = {
        "kind": "authorized_key_flow", "status": "complete",
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "loader_url": config.origin + "/k/<redacted>",
        "requests": requests, "payload": "payload.lua", "transport": transport,
        "files": {name: {"bytes": len(data), "sha256": _sha(data)}
                  for name, data in files.items()},
        "deobfuscator_profile_compatible": decoder_profile_compatible(payload),
    }
    output.mkdir(parents=True, exist_ok=True)
    for name, data in files.items():
        with (output / name).open("xb") as target:
            target.write(data)
    with (output / "manifest.json").open("x", encoding="utf-8") as target:
        json.dump(manifest, target, ensure_ascii=False, indent=2)
        target.write("\n")
    return manifest
