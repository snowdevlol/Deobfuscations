"""Fetch an Obscura loader and recover Lua source in one command."""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys
from typing import Callable

try:
    from environment_seed import derive_seed
except ImportError:
    sys.path.insert(0, str(Path(__file__).resolve().parent / "deobf"))
    from environment_seed import derive_seed
from fetch import (
    FetchError,
    HttpSession,
    captured_page_context,
    captured_profile,
    fetch,
    loader_url,
    DEFAULT_RUNTIME_CONFIG,
)
from lift import disassemble, lift
from read_vm import bytes_capture, decode_vm
from unpack import unpack
from progress import emit

OLD_PROFILE = "local lce=16777213 local lcf=4317622 local lcg=1862748"


def resolve_input_and_key(
    input_value: str | None,
    positional_script: str | None,
    option_key: str,
) -> tuple[str | None, str]:
    """Resolve legacy input and optional ``KEY SCRIPT`` positional syntax."""
    if positional_script is None:
        return input_value, option_key
    if input_value is None:
        raise ValueError("A script key and loader must be provided together")
    if option_key:
        raise ValueError("Use either a positional script key or --script-key, not both")
    return positional_script, input_value


def recover(
    payload: Path,
    captures: Path,
    output: Path,
    *,
    vm_lift: bool = False,
    entry_ip: int | None = None,
    root_id: int | None = None,
    fetch_terminal_payload: bool = True,
    external_timeout: float = 30.0,
    select_output: Callable[[str, Path], Path] | None = None,
    inspect_document: Callable[[dict], None] | None = None,
) -> dict:
    from standalone_reader import supports_profile as standalone_profile

    source = payload.read_text(encoding="utf-8-sig")
    if not source.lstrip().startswith("(function(...)"):
        try:
            chunks = unpack(source)
        except ValueError:
            if "local function la(" not in source and not standalone_profile(source):
                raise
        else:
            source = max(chunks, key=len).decode("utf-8")
            print(f"Unpacked {len(chunks)} embedded chunks", flush=True)

    standalone = standalone_profile(source)
    if not standalone:
        session_file = captures / "session_key.txt"
        split_file = captures / "split.bin"
        legacy_key_file = captures / "cap_newglobal_25.txt"
        legacy_split_file = captures / "cap_newglobal_26.txt"
        session_key = None
        if session_file.is_file() and split_file.is_file():
            session_key = session_file.read_text(encoding="ascii").strip()
            split_blob = split_file.read_bytes()
        elif legacy_key_file.is_file() and legacy_split_file.is_file():
            session_key = (
                legacy_key_file.read_text(encoding="utf-8-sig")
                .rsplit(":", 1)[-1]
                .strip()
            )
            split_blob = bytes_capture(legacy_split_file)
        if ((session_key is None or not re.fullmatch(r"[0-9a-fA-F]{48}", session_key))
                and (captures / "pages_response.txt").is_file()):
            # A fetch can preserve the complete response before a local
            # decoder error, and its key sidecar may later be damaged. Recover
            # that transport in memory; keep the original capture untouched.
            # Authentication and the VM checksum still apply as usual.
            from response import decode_response

            nonce_file = captures / "page_nonce_response.txt"
            bundle = decode_response(
                (captures / "pages_response.txt").read_bytes(),
                nonce=(nonce_file.read_text(encoding="ascii").strip()
                       if nonce_file.is_file() else None),
                source=source,
            )
            session_key = bundle.session_key
            split_blob = bundle.split_blob
        elif session_key is None:
            raise ValueError(
                "Offline decoding requires a matching capture with session_key.txt and "
                "split.bin; pass it with --captures"
            )

    print("Decoding the VM, instructions and constants", flush=True)
    emit("seed")
    if standalone:
        from standalone_reader import decode_vm as standalone_decode

        document = standalone_decode(source)
    elif OLD_PROFILE in source:
        seed = derive_seed(source)
        emit("prototypes")
        document = decode_vm(source, session_key, split_blob, seed)
    else:
        from adaptive_seed import derive_seed as adaptive_seed
        from adaptive_reader import decode_vm as adaptive_decode

        seed = adaptive_seed(source)
        document = adaptive_decode(source, session_key, split_blob, seed)

    emit("decode", len(document["functions"]), len(document["functions"]))
    if inspect_document is not None:
        inspect_document(document)
    if vm_lift:
        emit("source")
        result = lift(document)
    else:
        from extract_user import extract_with_dependencies, validate_independent_entry
        from rename import rename
        from source import decompile

        entry = entry_ip
        root_fallback = False
        inline_protection_boundary = False
        entry_root_id = (
            root_id
            if root_id is not None
            else document.get("entry", document["functions"][0]["id"])
        )
        emit("boundary")
        if entry is None and root_id is None:
            if document.get("integrity") == 796652508:
                entry = 2844
            else:
                from adaptive_opcodes import find_user_entry, find_user_module

                try:
                    # Prefer the complete independent tail. A closed helper
                    # inside that tail (for example HWID lookup) can otherwise
                    # be mistaken for the entire user module.
                    entry = find_user_entry(document)
                except ValueError:
                    try:
                        entry_root_id, entry = find_user_module(document)
                    except ValueError as module_error:
                        try:
                            from adaptive_opcodes import find_inline_protection_entry

                            entry = find_inline_protection_entry(document)
                            inline_protection_boundary = True
                        except ValueError:
                            entry_root_id = document.get(
                                "entry", document["functions"][0]["id"]
                            )
                            entry = 1
                            root_fallback = True
                            try:
                                root_candidate = extract_with_dependencies(
                                    document, entry, root_id=entry_root_id
                                )
                                validate_independent_entry(root_candidate)
                            except (ValueError, KeyError, IndexError) as root_error:
                                raise module_error from root_error
        if entry is None:
            entry = 1
        emit("dependencies")
        user_document = extract_with_dependencies(
            document, entry, root_id=entry_root_id
        )
        validate_independent_entry(user_document)
        emit("source", 0, len(user_document["functions"]))
        result = rename(decompile(user_document))
        print(f"Recovered {len(user_document['functions'])} functions", flush=True)
    if select_output is not None:
        output = Path(select_output(result, output))
    output.parent.mkdir(parents=True, exist_ok=True)
    mixed_manifest = None
    if (not vm_lift and not root_fallback and not inline_protection_boundary
            and user_document.get("extraction", {}).get("numeric_dependencies")):
        from mixed_output import prepare_user_tail_output

        emit("mixed_source")
        full_document = extract_with_dependencies(
            document, 1, root_id=document.get("entry", document["functions"][0]["id"])
        )
        validate_independent_entry(full_document)
        full_source = rename(decompile(full_document))
        result, mixed_manifest, warning = prepare_user_tail_output(
            result, full_source, output, extraction=user_document["extraction"],
            source_functions=len(full_document["functions"]),
            result_functions=len(user_document["functions"]),
        )
        print(warning, flush=True)
        print(
            f"Mixed source: {output.with_suffix('.mixed.lua').resolve()}; "
            f"manifest: {output.with_suffix('.manifest.json').resolve()}", flush=True,
        )
    if not vm_lift and inline_protection_boundary:
        from mixed_output import prepare_loader_core_output

        emit("mixed_source")
        full_document = extract_with_dependencies(
            document,
            1,
            root_id=document.get("entry", document["functions"][0]["id"]),
        )
        validate_independent_entry(full_document)
        full_source = rename(decompile(full_document))
        result, mixed_manifest, warning = prepare_loader_core_output(
            result,
            full_source,
            output,
            extraction=user_document["extraction"],
            source_functions=len(full_document["functions"]),
            result_functions=len(user_document["functions"]),
        )
        print(warning, flush=True)
        print(
            f"Mixed source: {output.with_suffix('.mixed.lua').resolve()}; "
            f"manifest: {output.with_suffix('.manifest.json').resolve()}",
            flush=True,
        )
    if not vm_lift and root_fallback:
        from mixed_output import prepare_mixed_output

        emit("save")
        result, mixed_manifest, warning = prepare_mixed_output(
            result, output, root_fallback=True
        )
        if mixed_manifest is not None:
            print(
                f"Mixed source: {output.with_suffix('.mixed.lua').resolve()}; "
                f"manifest: {output.with_suffix('.manifest.json').resolve()}",
                flush=True,
            )
            if not fetch_terminal_payload:
                print(warning, flush=True)
    if (
        fetch_terminal_payload
        and not vm_lift
        and mixed_manifest is not None
        and mixed_manifest.get("status") == "terminal_loader_extracted"
    ):
        from external_source import ExternalSourceError, fetch_terminal_loader
        from mixed_output import unique_terminal_http_loader

        loader = unique_terminal_http_loader(result)
        manifest_path = output.with_suffix(".manifest.json")
        if loader is not None:
            try:
                fetched = fetch_terminal_loader(loader, timeout=external_timeout)
                loader_output = output.with_name(output.stem + ".loader.lua")
                loader_output.write_text(result, encoding="utf-8")
                result = fetched.source
                mixed_manifest.update(
                    {
                        "status": "external_source_fetched",
                        "loader": loader_output.name,
                        "external_url": fetched.url,
                        "final_url": fetched.final_url,
                        "bytes": fetched.byte_count,
                        "sha256": fetched.sha256,
                        "remote_body_fetched": True,
                        "executed": False,
                        "syntax_check": "not_performed",
                        "note": "External source was fetched as text without compilation or execution.",
                    }
                )
                print(
                    f"Fetched external source as text ({fetched.byte_count} bytes); "
                    "it was not executed",
                    flush=True,
                )
            except ExternalSourceError as error:
                mixed_manifest.update(
                    {
                        "status": "terminal_loader_only",
                        "remote_body_fetched": False,
                        "executed": False,
                        "fetch_error": str(error),
                        "note": "The complete mixed decompilation is in the sidecar; the main result remains a clean terminal loader stub.",
                    }
                )
                print(
                    "External source was not fetched; keeping the clean terminal "
                    "loader as result.lua",
                    flush=True,
                )
            manifest_path.write_text(
                json.dumps(mixed_manifest, ensure_ascii=True, indent=2) + "\n",
                encoding="utf-8",
            )
    emit("save")
    output.write_text(result, encoding="utf-8")
    output.with_suffix(".ir.json").write_text(
        json.dumps(document, ensure_ascii=True, indent=2) + "\n", encoding="utf-8"
    )
    output.with_suffix(".asm.txt").write_text(disassemble(document), encoding="utf-8")
    return document


def _stage_reference(path: Path, run_directory: Path) -> str:
    try:
        return path.resolve().relative_to(run_directory.resolve()).as_posix()
    except ValueError:
        return str(path.resolve())


def _write_stages(run_directory: Path, manifest: dict) -> None:
    run_directory.mkdir(parents=True, exist_ok=True)
    (run_directory / "stages.manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=True, indent=2) + "\n", encoding="utf-8"
    )


def _has_key_loader_markers(document: dict) -> bool:
    """Conservatively retain key-loader failures during an explicit-mode probe."""
    from clean import decode_string

    markers = set()
    for function in document.get("functions", []):
        for instruction in function.get("instructions", []):
            constant = instruction.get("constant")
            if not isinstance(constant, dict):
                continue
            value = constant.get("text")
            if not isinstance(value, str):
                literal = constant.get("lua", "")
                if not isinstance(literal, str) or len(literal) > 128:
                    continue
                try:
                    value = decode_string(literal).decode("utf-8")
                except (ValueError, UnicodeError, IndexError):
                    continue
            if value == "/keyvalidate/":
                return True
            if value in {"Load", "token", "slug", "main"}:
                markers.add(value)
    return markers == {"Load", "token", "slug", "main"}


class _UseExplicitRecovery(Exception):
    """Stop a successful ordinary-VM probe before it creates output files."""


def recover_with_script_key(
    payload: Path,
    captures: Path,
    output: Path,
    *,
    run_directory: Path,
    script_key: str,
    profile,
    page_context: dict,
    session,
    initial_capture_owned: bool = False,
    environment_factory: Callable[[], tuple] | None = None,
    **options,
) -> dict:
    """Recover a key client first, then fetch its authorized main script.

    Source selection happens before any result files are written, so the key
    client cannot be mistaken for a successfully recovered main script.
    """
    from key_flow import extract_config, fetch_authorized

    config = None
    decoded = None
    selection_started = False
    core_output = run_directory / "key_system" / "result.lua"

    def choose(source: str, default: Path) -> Path:
        nonlocal config, selection_started
        selection_started = True
        config = extract_config(source)
        if config is None:
            if explicit_mode:
                raise _UseExplicitRecovery()
            return default
        if core_output.exists():
            raise ValueError("Key-system output already exists; choose a fresh run")
        return core_output

    def inspected(document: dict) -> None:
        nonlocal decoded
        decoded = document

    explicit_mode = (options.get("vm_lift") or options.get("entry_ip") is not None
                     or options.get("root_id") is not None)
    first_options = dict(options)
    first_options["vm_lift"] = False
    first_options["entry_ip"] = None
    first_options["root_id"] = None
    if explicit_mode:
        first_options["fetch_terminal_payload"] = False
    try:
        document = recover(
            payload, captures, output, select_output=choose,
            inspect_document=inspected, **first_options,
        )
    except _UseExplicitRecovery:
        return recover(payload, captures, output, **options)
    except (ValueError, NotImplementedError):
        # Explicit diagnostic/entry modes can work when automatic source
        # extraction cannot. Decoder failures occur before inspected(); routing
        # failures occur after choose() starts. Neither may use this fallback.
        if (not explicit_mode or decoded is None or selection_started
                or _has_key_loader_markers(decoded)):
            raise
        return recover(payload, captures, output, **options)
    if config is None:
        # A key can also be supplied directly to an ordinary transport VM.
        # Preserve that established single-stage mode and its output options.
        if explicit_mode:
            return recover(payload, captures, output, **options)
        return document

    core_capture = captures
    if initial_capture_owned:
        core_capture = run_directory / "key_system" / "capture"
        if core_capture.exists():
            raise ValueError("Key-system capture already exists; choose a fresh run")
        captures.rename(core_capture)
    main_capture = run_directory / "capture"
    manifest = {
        "kind": "keyed_recovery",
        "mode": "authorized_http",
        "status": "key_system_recovered",
        "key_system": {
            "result": _stage_reference(core_output, run_directory),
            "capture": _stage_reference(core_capture, run_directory),
            "integrity": document["integrity"],
        },
        "main": None,
        "script_key_supplied": True,
        "executed": False,
    }
    _write_stages(run_directory, manifest)
    print(f"Key system: {core_output.resolve()}", flush=True)
    try:
        if environment_factory is not None:
            profile, page_context, session = environment_factory()
        if profile is None:
            raise ValueError("A runtime environment is required for the authorized main fetch")
        fetch_authorized(
            config,
            main_capture,
            profile,
            session,
            page_context=page_context,
            script_key=script_key,
        )
        document = recover(
            main_capture / "payload.lua", main_capture, output, **options
        )
    except (FetchError, OSError, ValueError, RuntimeError) as error:
        manifest["status"] = "main_failed"
        manifest["main_capture"] = _stage_reference(main_capture, run_directory)
        manifest["note"] = "Main recovery failed; the recovered key system is preserved."
        _write_stages(run_directory, manifest)
        raise FetchError(
            f"Main recovery failed; key system preserved at {core_output.resolve()}: {error}"
        ) from error
    manifest["status"] = "complete"
    manifest["main"] = {
        "result": _stage_reference(output, run_directory),
        "capture": _stage_reference(main_capture, run_directory),
        "integrity": document["integrity"],
    }
    _write_stages(run_directory, manifest)
    return document


def recover_keyed_capture(
    source_capture: Path,
    imported: dict,
    output: Path,
    *,
    run_directory: Path,
    **options,
) -> dict:
    """Recover both stages already present in a saved HTTP capture, offline."""
    from import_http import validate_keyed_capture_identity
    from key_flow import extract_config

    core = run_directory / imported["stages"]["key_system"]["capture"]
    main = run_directory / imported["stages"]["main"]["capture"]
    core_output = run_directory / "key_system" / "result.lua"
    document = recover(
        core / "payload.lua", core, core_output, fetch_terminal_payload=False
    )
    manifest = {
        "kind": "keyed_recovery",
        "mode": "saved_http_capture",
        "status": "key_system_recovered",
        "key_system": {
            "result": _stage_reference(core_output, run_directory),
            "capture": _stage_reference(core, run_directory),
            "integrity": document["integrity"],
        },
        "main": None,
        "executed": False,
    }
    _write_stages(run_directory, manifest)
    print(f"Key system: {core_output.resolve()}", flush=True)
    try:
        config = extract_config(core_output.read_text(encoding="utf-8-sig"))
        if config is None:
            raise ValueError("No static key-system Load configuration was proven")
        validate_keyed_capture_identity(
            source_capture, main_token=config.main, origin=config.origin
        )
        # The captured main VM is decoded offline. External terminal loaders
        # retain the caller's usual explicit fetch/keep option.
        document = recover(main / "payload.lua", main, output, **options)
    except (FetchError, OSError, ValueError, RuntimeError):
        manifest["status"] = "main_failed"
        manifest["note"] = "Main recovery failed; the recovered key system is preserved."
        _write_stages(run_directory, manifest)
        raise
    manifest["status"] = "complete"
    manifest["main"] = {
        "result": _stage_reference(output, run_directory),
        "capture": _stage_reference(main, run_directory),
        "integrity": document["integrity"],
    }
    _write_stages(run_directory, manifest)
    return document


def main() -> None:
    project = Path(__file__).resolve().parent
    if project.name == "deobf":
        project = project.parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "input",
        nargs="?",
        help="Loader, saved Lua file, or HTTP capture JSON; with a second positional, this is the script key",
    )
    parser.add_argument(
        "script",
        nargs="?",
        help="Loader or saved Lua file when the first positional is a script key",
    )
    parser.add_argument(
        "--captures",
        type=Path,
        help="Optional captured environment, or saved key/pages for a Lua file",
    )
    parser.add_argument(
        "--config",
        type=Path,
        default=DEFAULT_RUNTIME_CONFIG,
        help="Bundled or custom runtime configuration JSON for online fetches",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=project / "output",
        help="Root folder for new runs",
    )
    parser.add_argument(
        "-o", "--output", type=Path, help="Explicit result.lua path or result directory"
    )
    parser.add_argument(
        "--vm-lift",
        action="store_true",
        help="Emit the complete VM lift for diagnostics",
    )
    parser.add_argument(
        "--keep-terminal-loader",
        action="store_true",
        help=(
            "Do not fetch an external terminal Pastebin/Pastefy loader; write the "
            "clean loader stub instead"
        ),
    )
    parser.add_argument(
        "--entry-ip",
        type=int,
        help="Explicit independent user entry in the selected decoded function",
    )
    parser.add_argument(
        "--root-id",
        type=int,
        help="Explicit decoded function ID to use as the source root",
    )
    parser.add_argument("--uid")
    parser.add_argument("--place-id")
    parser.add_argument("--player")
    parser.add_argument("--executor")
    parser.add_argument("--hwid")
    parser.add_argument("--origin")
    parser.add_argument("--job")
    parser.add_argument("--failure-suffix")
    parser.add_argument(
        "--script-key", default="",
        help="Script license key; save both the key system and its authorized main script",
    )
    parser.add_argument("--timeout", type=float, default=30)
    parser.add_argument("--user-agent", default="Roblox/WinInet")
    args = parser.parse_args()

    try:
        value, script_key = resolve_input_and_key(
            args.input, args.script, args.script_key
        )
        if value is None:
            value = input("Paste a loader, URL, Lua file or HTTP capture JSON path: ").strip()
        if not value:
            raise ValueError("No loader or Lua file provided")
        online = (
            "https://" in value.replace(r"\:", ":")
            or re.match(r"\s*loadstring\s*\(", value) is not None
            or value.isdecimal()
        )
        timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        imported_keyed = None
        initial_capture_owned = False
        if online:
            url = loader_url(value)
            script_id = re.search(r"/scripts/(\d+)", url)
            label = script_id[1] if script_id else "script"
            run_directory = args.output_dir / f"{label}_{timestamp}"
            captures = run_directory / "capture"
            environment = args.captures or args.config
            profile = captured_profile(environment)
            for attribute in ("uid", "place_id", "player", "executor", "hwid"):
                override = getattr(args, attribute)
                if override is not None:
                    setattr(profile, attribute, override)
            print("Fetching the payload, session key and instruction pages", flush=True)
            page_context = captured_page_context(environment)
            for attribute in ("origin", "job", "failure_suffix"):
                override = getattr(args, attribute)
                if override is not None:
                    page_context[attribute] = override
            session = HttpSession(args.timeout, args.user_agent)
            fetch(
                url,
                captures,
                profile,
                session,
                page_context=page_context,
                script_key=script_key,
            )
            initial_capture_owned = True
            payload = captures / "payload.lua"
            print(f"Saved capture: {captures.resolve()}", flush=True)
        else:
            payload = Path(value)
            if not payload.is_file():
                raise FileNotFoundError(f"Input file does not exist: {payload}")
            run_directory = args.output_dir / f"{payload.stem}_{timestamp}"
            if payload.suffix.lower() == ".json":
                from import_http import detect_keyed_capture, import_capture, import_keyed_capture

                captures = run_directory / "capture"
                source_capture = payload
                if detect_keyed_capture(source_capture):
                    print("Extracting the key system and main VM from the HTTP capture", flush=True)
                    imported_keyed = import_keyed_capture(source_capture, run_directory)
                else:
                    print("Extracting the VM and transport from the HTTP capture", flush=True)
                    import_capture(source_capture, captures)
                initial_capture_owned = True
                payload = captures / "payload.lua"
                print(f"Saved capture: {captures.resolve()}", flush=True)
            else:
                captures = args.captures or payload.parent
        output = args.output or run_directory / "result.lua"
        if args.output and output.suffix.lower() not in (".lua", ".luau"):
            output /= "result.lua"
        recovery_options = {
            "vm_lift": args.vm_lift,
            "entry_ip": args.entry_ip,
            "root_id": args.root_id,
            "fetch_terminal_payload": not args.keep_terminal_loader,
            "external_timeout": args.timeout,
        }
        if imported_keyed is not None:
            document = recover_keyed_capture(
                source_capture, imported_keyed, output,
                run_directory=run_directory, **recovery_options,
            )
        elif script_key:
            environment_factory = None
            if not online:
                # An ordinary saved transport needs no live runtime config.
                # Resolve it only if recovery proves a key-system Load call.
                profile = page_context = session = None

                def environment_factory():
                    profile = captured_profile(args.config)
                    page_context = captured_page_context(args.config)
                    for attribute in ("uid", "place_id", "player", "executor", "hwid"):
                        override = getattr(args, attribute)
                        if override is not None:
                            setattr(profile, attribute, override)
                    for attribute in ("origin", "job", "failure_suffix"):
                        override = getattr(args, attribute)
                        if override is not None:
                            page_context[attribute] = override
                    return profile, page_context, HttpSession(args.timeout, args.user_agent)
            document = recover_with_script_key(
                payload, captures, output,
                run_directory=run_directory,
                script_key=script_key,
                profile=profile,
                page_context=page_context,
                session=session,
                initial_capture_owned=initial_capture_owned,
                environment_factory=environment_factory,
                **recovery_options,
            )
        else:
            document = recover(payload, captures, output, **recovery_options)
        print(f"Verified VM integrity {document['integrity']}; syntax check not performed")
        print(f"Result: {output.resolve()}")
        emit("complete")
    except EOFError:
        parser.exit(1, "No input provided. Pass a loader or Lua file as an argument.\n")
    except KeyboardInterrupt:
        parser.exit(130, "\nCancelled.\n")
    except (FetchError, OSError, ValueError, RuntimeError) as error:
        parser.exit(1, f"Deobfuscation failed: {error}\n")


if __name__ == "__main__":
    from progress import console_reporter, progress_scope

    with progress_scope(console_reporter()):
        main()
