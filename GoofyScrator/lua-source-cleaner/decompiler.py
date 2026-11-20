#!/usr/bin/env python3
"""Conservative, static Lua/Luau source cleaner. Never executes the input."""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable


KEYWORDS = {
    "and", "break", "continue", "do", "else", "elseif", "end", "export",
    "false", "for", "function", "goto", "if", "in", "local", "nil", "not",
    "or", "repeat", "return", "then", "true", "type", "typeof", "until", "while",
}
OPERATORS = (
    "...", "//=", "<<=", ">>=", "..=", "+=", "-=", "*=", "/=", "%=", "^=",
    "&=", "|=", "::", "->", "==", "~=", "<=", ">=", "<<", ">>", "//", "..",
    "+", "-", "*", "/", "%", "^", "#", "&", "~", "|", "<", ">", "=", "?",
    "(", ")", "{", "}", "[", "]", ";", ":", ",", ".",
)
NOTE_PREFIXES = (
    "-- This File Deobfuscation By ",
    "-- UNVERIFIED ",
    "-- Tuple helpers simplified ",
    "-- Heuristic payload view:",
    "-- This can change errors, side effects ",
    "-- Arena Goofy ",
)
GENERATED = {
    "callback": re.compile(r"^callback_\d+(?:_\d+)?$"),
    "argument": re.compile(r"^argument_\d+$"),
    "value": re.compile(r"^values?_\d+$"),
}


@dataclass(frozen=True)
class Token:
    kind: str
    text: str
    start: int
    end: int
    line: int
    end_line: int


def _long_bracket_end(source: str, start: int) -> tuple[int, int] | None:
    """Return (content start, equals count) for a Lua long bracket opener."""
    if start >= len(source) or source[start] != "[":
        return None
    cursor = start + 1
    while cursor < len(source) and source[cursor] == "=":
        cursor += 1
    if cursor < len(source) and source[cursor] == "[":
        return cursor + 1, cursor - start - 1
    return None


def _scan_long_bracket(source: str, start: int, content_start: int, equals: int) -> int:
    closer = "]" + ("=" * equals) + "]"
    end = source.find(closer, content_start)
    return len(source) if end < 0 else end + len(closer)


def lex(source: str) -> list[Token]:
    """Tokenize enough Lua syntax to inspect identifiers without touching strings/comments."""
    tokens: list[Token] = []
    i = 0
    line = 1
    length = len(source)

    def add(kind: str, start: int, end: int, start_line: int) -> None:
        nonlocal line
        text = source[start:end]
        end_line = start_line + text.count("\n")
        tokens.append(Token(kind, text, start, end, start_line, end_line))
        line = end_line

    while i < length:
        char = source[i]
        if char.isspace():
            if char == "\n":
                line += 1
            i += 1
            continue

        start = i
        start_line = line

        if source.startswith("--", i):
            opener = _long_bracket_end(source, i + 2)
            if opener:
                content_start, equals = opener
                i = _scan_long_bracket(source, i, content_start, equals)
            else:
                newline = source.find("\n", i)
                i = length if newline < 0 else newline
            add("comment", start, i, start_line)
            continue

        if char in ("'", '"', "`"):
            quote = char
            i += 1
            while i < length:
                if source[i] == "\\":
                    i = min(length, i + 2)
                    continue
                if source[i] == quote:
                    i += 1
                    break
                i += 1
            add("string", start, i, start_line)
            continue

        opener = _long_bracket_end(source, i)
        if opener:
            content_start, equals = opener
            i = _scan_long_bracket(source, i, content_start, equals)
            add("string", start, i, start_line)
            continue

        if char.isalpha() or char == "_":
            i += 1
            while i < length and (source[i].isalnum() or source[i] == "_"):
                i += 1
            text = source[start:i]
            add("keyword" if text in KEYWORDS else "identifier", start, i, start_line)
            continue

        if char.isdigit():
            i += 1
            while i < length and (source[i].isalnum() or source[i] in "._"):
                i += 1
            add("number", start, i, start_line)
            continue

        operator = next((candidate for candidate in OPERATORS if source.startswith(candidate, i)), None)
        if operator:
            i += len(operator)
            add("symbol", start, i, start_line)
            continue

        i += 1
        add("symbol", start, i, start_line)

    return tokens


def strip_known_tool_notes(source: str) -> str:
    kept = []
    for line in source.splitlines():
        if line.lstrip().startswith(NOTE_PREFIXES):
            continue
        kept.append(line)
    return "\n".join(kept) + ("\n" if source.endswith("\n") else "")


def _needs_space(previous: Token | None, current: Token) -> bool:
    if previous is None:
        return False
    left, right = previous.text, current.text

    if right in {")", "]", "}", ",", ";", ".", ":"}:
        return False
    if left in {".", ":"}:
        return False
    if right == "(":
        if left in {",", "return", "=", "+", "-", "*", "/", "//", "%", "^", "==", "~=", "<=", ">=", "<", ">", ".."}:
            return True
        return previous.kind == "keyword" and left in {"if", "while", "for", "function"}
    if right == "[":
        return left in {"return", "local", "then", "else", "do", "in"}
    if left == "(" or left == "[":
        return False
    if left == "{":
        return True
    if right == "{":
        return True
    if left == ",":
        return True
    if left == ";":
        return True
    if left in {"=", "+", "-", "*", "/", "//", "%", "^", "#", "==", "~=", "<=", ">=", "<", ">", "..", "&", "|", "~", "<<", ">>",
                "+=", "-=", "*=", "/=", "//=", "%=", "^=", "..=", "&=", "|=", "<<=", ">>=", "->"}:
        if left == "#":
            return False
        return True
    if right in {"=", "+", "-", "*", "/", "//", "%", "^", "==", "~=", "<=", ">=", "<", ">", "..", "&", "|", "~", "<<", ">>",
                 "+=", "-=", "*=", "/=", "//=", "%=", "^=", "..=", "&=", "|=", "<<=", ">>=", "->"}:
        return True
    if left in {"not", "and", "or"} or right in {"not", "and", "or"}:
        return True
    if current.kind == "keyword" and left in {")", "]", "}"}:
        return True
    if previous.kind in {"identifier", "keyword", "number"} and current.kind in {"identifier", "keyword", "number"}:
        return True
    return False


def _render_tokens(tokens: list[Token]) -> str:
    rendered = ""
    previous: Token | None = None
    for token in tokens:
        if token.kind == "comment":
            rendered = rendered.rstrip()
            rendered += ("  " if rendered else "") + token.text.strip()
            break
        if _needs_space(previous, token):
            rendered += " "
        rendered += token.text
        previous = token
    return rendered.rstrip()


def _line_block_delta(tokens: list[Token]) -> int:
    delta = 0
    code_tokens = [token for token in tokens if token.kind != "comment"]
    skip_first = bool(code_tokens and code_tokens[0].text in {"end", "until", "elseif"})
    leading_else = bool(code_tokens and code_tokens[0].text == "else")
    for index, token in enumerate(tokens):
        if skip_first and token is code_tokens[0]:
            continue
        if token.kind != "keyword":
            continue
        if token.text in {"function", "do", "then", "repeat"}:
            delta += 1
        elif token.text == "else" and leading_else and token is code_tokens[0]:
            delta += 1
        elif token.text in {"end", "until"}:
            delta -= 1
    return delta


def _line_delimiter_delta(tokens: list[Token]) -> int:
    delta = 0
    code_tokens = [token for token in tokens if token.kind != "comment"]
    leading_closers = 0
    for token in code_tokens:
        if token.text not in {")", "]", "}"}:
            break
        leading_closers += 1
    skipped = 0
    for token in tokens:
        if token.kind == "comment":
            continue
        if skipped < leading_closers and token.text in {")", "]", "}"}:
            skipped += 1
            continue
        elif token.text in {"(", "[", "{"}:
            delta += 1
        elif token.text in {")", "]", "}"}:
            delta -= 1
    return delta


def format_source(source: str) -> str:
    """Normalize whitespace and indentation while preserving Lua statement boundaries."""
    source = source.replace("\r\n", "\n").replace("\r", "\n")
    lines = source.split("\n")
    tokens = lex(source)
    by_line: dict[int, list[Token]] = defaultdict(list)
    protected_lines: set[int] = set()
    for token in tokens:
        if token.end_line > token.line:
            protected_lines.update(range(token.line, token.end_line + 1))
        by_line[token.line].append(token)

    result: list[str] = []
    depth = 0
    delimiter_depth = 0
    last_was_blank = False
    for number, original in enumerate(lines, 1):
        stripped = original.strip()
        if not stripped:
            if result and not last_was_blank:
                result.append("")
            last_was_blank = True
            continue

        line_tokens = by_line.get(number, [])
        if number in protected_lines:
            output = ("    " * (depth + delimiter_depth)) + stripped
        else:
            code_tokens = [token for token in line_tokens if token.kind != "comment"]
            leading = next((token.text for token in code_tokens), "")
            if leading in {"end", "until", "else", "elseif"}:
                depth = max(0, depth - 1)
            leading_closers = 0
            for token in code_tokens:
                if token.text not in {")", "]", "}"}:
                    break
                leading_closers += 1
            delimiter_depth = max(0, delimiter_depth - leading_closers)
            output = _render_tokens(line_tokens)
            if output:
                output = ("    " * (depth + delimiter_depth)) + output
            else:
                output = ("    " * (depth + delimiter_depth)) + stripped

        result.append(output.rstrip())
        last_was_blank = False
        if number not in protected_lines:
            depth = max(0, depth + _line_block_delta(line_tokens))
            delimiter_depth = max(0, delimiter_depth + _line_delimiter_delta(line_tokens))

    while result and not result[-1]:
        result.pop()
    return "\n".join(result) + "\n"


def _matching_function_end(tokens: list[Token], function_index: int) -> int | None:
    depth = 1
    pending_if = False
    for index in range(function_index + 1, len(tokens)):
        token = tokens[index]
        if token.kind != "keyword":
            continue
        word = token.text
        if word == "function":
            depth += 1
        elif word == "if":
            pending_if = True
        elif word == "elseif":
            pending_if = False
        elif word == "then":
            if pending_if:
                depth += 1
                pending_if = False
        elif word in {"for", "while"}:
            pass
        elif word == "do":
            depth += 1
        elif word == "repeat":
            depth += 1
        elif word == "end":
            depth -= 1
            if depth == 0:
                return index
        elif word == "until":
            depth -= 1
            if depth == 0:
                return index
    return None


def _function_records(source: str, tokens: list[Token]) -> list[dict]:
    records = []
    for index, token in enumerate(tokens):
        if token.kind != "keyword" or token.text != "function":
            continue
        cursor = index + 1
        name = None
        if cursor < len(tokens) and tokens[cursor].kind == "identifier":
            name = tokens[cursor].text
            cursor += 1
        while cursor < len(tokens) and tokens[cursor].text not in {"(", "\n"}:
            cursor += 1
        if cursor >= len(tokens) or tokens[cursor].text != "(":
            continue
        paren_depth = 1
        params = []
        cursor += 1
        while cursor < len(tokens) and paren_depth:
            current = tokens[cursor]
            if current.text == "(":
                paren_depth += 1
            elif current.text == ")":
                paren_depth -= 1
            elif paren_depth == 1 and current.kind == "identifier":
                params.append(current)
            cursor += 1
        end_index = _matching_function_end(tokens, index)
        if end_index is None:
            continue
        body_tokens = tokens[cursor:end_index]
        body_text = " ".join(item.text for item in body_tokens)
        records.append({
            "name": name,
            "token": tokens[index + 1] if name else token,
            "params": params,
            "body_tokens": body_tokens,
            "body_text": body_text,
            "line": token.line,
        })
    return records


def _add_suggestion(
    suggestions: dict[str, dict], original: str, proposed: str, confidence: str, reason: str
) -> None:
    if original == proposed:
        return
    priority = {"high": 3, "medium": 2, "low": 1}
    existing = suggestions.get(original)
    if existing and priority[existing["confidence"]] >= priority[confidence]:
        return
    suggestions[original] = {
        "from": original,
        "to": proposed,
        "confidence": confidence,
        "reason": reason,
        "applied": False,
    }


def infer_names(source: str, tokens: list[Token]) -> list[dict]:
    suggestions: dict[str, dict] = {}
    visible = list(tokens)
    identifier_names = {token.text for token in visible if token.kind == "identifier"}
    masked = list(source)
    for token in visible:
        if token.kind in {"string", "comment"}:
            for position in range(token.start, token.end):
                if masked[position] != "\n":
                    masked[position] = " "
    masked_source = "".join(masked)

    for event, replacement in (("PlayerAdded", "onPlayerAdded"), ("PlayerRemoving", "onPlayerRemoving")):
        pattern = rf"\b{event}\s*\.\s*Connect\s*\(\s*[^,]*,\s*(callback_\d+(?:_\d+)?)"
        for match in re.finditer(pattern, masked_source):
            _add_suggestion(suggestions, match.group(1), replacement, "high", f"connected to {event}")

    for match in re.finditer(r"\.\s*(Set|Get|Remove|Count|new)\s*=\s*(callback_\d+(?:_\d+)?)", masked_source):
        prop, callback = match.groups()
        replacement = {"Set": "set", "Get": "get", "Remove": "remove", "Count": "count", "new": "create"}[prop]
        _add_suggestion(suggestions, callback, replacement, "high", f"assigned to the {prop} method")

    for prop, replacement in (("Calculate", "calculate"), ("Encode", "encode"), ("Decode", "decode")):
        for match in re.finditer(rf"\b{prop}\s*=\s*(callback_\d+(?:_\d+)?)", masked_source):
            _add_suggestion(suggestions, match.group(1), replacement, "high", f"exported as {prop}")

    if re.search(r"game\s*:\s*GetService\s*\(\s*[\"']Players[\"']\s*\)", source):
        for token in visible:
            if token.kind == "identifier" and re.fullmatch(r"GetService_\d+", token.text):
                _add_suggestion(suggestions, token.text, "playersService", "high", "holds the Players service")
                break
    for token in visible:
        if token.kind == "identifier" and re.fullmatch(r"time_\d+", token.text):
            _add_suggestion(suggestions, token.text, "capturedTime", "medium", "holds a timestamp")
            break

    for record in _function_records(source, visible):
        old_name = record["name"]
        body = record["body_text"]
        if old_name and GENERATED["callback"].fullmatch(old_name):
            inferred = None
            reason = ""
            confidence = "medium"
            if "Player joined:" in body:
                inferred, reason, confidence = "onPlayerAdded", "prints a player-joined event", "high"
            elif "Player left:" in body:
                inferred, reason, confidence = "onPlayerRemoving", "prints a player-left event", "high"
            elif "========== REPORT ==========" in body:
                inferred, reason = "printReport", "prints a report header"
            elif "string . byte" in body or "string.byte" in body:
                inferred, reason = "encodeBytes", "converts text characters to byte values"
            elif "string . char" in body and "table . concat" in body:
                inferred, reason = "decodeBytes", "joins characters reconstructed from byte values"
            elif "UserId" in body:
                inferred, reason = "calculateScore", "uses the player's UserId"
            elif "pairs" in body and ". Data" in body:
                inferred, reason = "countData", "counts entries in a data table"
            if inferred:
                _add_suggestion(suggestions, old_name, inferred, confidence, reason)

        params = [parameter.text for parameter in record["params"]]
        if not params:
            continue
        inferred_params: list[tuple[int, str, str]] = []
        if "Player joined:" in body or "Player left:" in body or "UserId" in body:
            inferred_params.append((0, "player", "used as a player object"))
        elif "string . byte" in body or "string.byte" in body:
            inferred_params.append((0, "text", "read by string.byte"))
        elif "string . char" in body and "ipairs" in body:
            inferred_params.append((0, "encodedBytes", "iterated as byte values"))
        elif "pairs" in body and ". Data" in body:
            inferred_params.append((0, "record", "read through its Data field"))
        elif ". Data [" in body and len(params) >= 2:
            inferred_params.extend([
                (0, "manager", "owns the Data table"),
                (1, "key", "indexes the Data table"),
            ])
            if len(params) >= 3:
                inferred_params.append((2, "value", "assigned into the Data table"))
        for param_index, proposed, reason in inferred_params:
            if param_index < len(params) and GENERATED["argument"].fullmatch(params[param_index]):
                _add_suggestion(suggestions, params[param_index], proposed, "medium", reason)

    # Make generated local names more descriptive when their structure is explicit.
    for index, token in enumerate(visible):
        if token.kind != "identifier" or not GENERATED["value"].fullmatch(token.text):
            continue
        window = visible[index + 1:index + 12]
        texts = [item.text for item in window]
        proposed = None
        reason = ""
        if ".__index" in " ".join(texts) or ("." in texts and "__index" in texts):
            proposed, reason = "managerClass", "used as a metatable __index table"
        elif any(item.text == "Username" for item in visible[index + 1:index + 80]):
            proposed, reason = "playerData", "contains player profile fields"
        elif any(item.text == "Data" for item in visible[index + 1:index + 50]) and any(
            item.text == "Name" for item in visible[index + 1:index + 50]
        ):
            proposed, reason = "profileData", "contains both Name and Data fields"
        if proposed:
            _add_suggestion(suggestions, token.text, proposed, "medium", reason)

    # Avoid suggestions that would overwrite a real identifier already in the file.
    reserved = identifier_names - set(suggestions)
    used: set[str] = set()
    for suggestion in suggestions.values():
        base = suggestion["to"]
        candidate = base
        suffix = 2
        while candidate in reserved or candidate in used:
            candidate = f"{base}{suffix}"
            suffix += 1
        suggestion["to"] = candidate
        used.add(candidate)
    return sorted(suggestions.values(), key=lambda item: (item["from"], item["to"]))


def _call_name(tokens: list[Token], index: int) -> tuple[str, int] | None:
    if tokens[index].kind != "identifier":
        return None
    parts = [tokens[index].text]
    cursor = index + 1
    while cursor + 1 < len(tokens) and tokens[cursor].text in {".", ":"} and tokens[cursor + 1].kind == "identifier":
        parts.extend([tokens[cursor].text, tokens[cursor + 1].text])
        cursor += 2
    if cursor < len(tokens) and (
        tokens[cursor].text in {"(", "{"} or tokens[cursor].kind == "string"
    ):
        return "".join(parts), cursor
    return None


def find_calls(tokens: list[Token]) -> list[dict]:
    calls = []
    seen = set()
    for index, token in enumerate(tokens):
        if index > 0 and tokens[index - 1].kind == "keyword" and tokens[index - 1].text == "function":
            continue
        if index > 0 and tokens[index - 1].text in {".", ":"}:
            continue
        found = _call_name(tokens, index)
        if not found:
            continue
        name, _ = found
        key = (name, token.line)
        if key in seen:
            continue
        seen.add(key)
        calls.append({"name": name, "line": token.line})
    return calls


def find_vm_indicators(source: str, tokens: list[Token]) -> list[dict]:
    masked = list(source)
    for token in tokens:
        if token.kind in {"string", "comment"}:
            for position in range(token.start, token.end):
                if masked[position] != "\n":
                    masked[position] = " "
    visible = "".join(masked)
    rules = [
        (r"\bloadstring\b|\bload\s*\(", "dynamic code-loading API reference"),
        (r"\bstring\s*\.\s*dump\b", "bytecode serialization reference"),
        (r"\bdebug\s*\.", "debug-library reference"),
        (r"\b(?:getfenv|setfenv)\b", "environment-manipulation reference"),
        (r"\bwhile\s+true\s+do\b", "unbounded loop pattern often used by dispatchers"),
        (r"\b(?:opcode|opcodes|dispatch|dispatcher)\b", "VM or dispatcher-related identifier"),
    ]
    findings = []
    for pattern, message in rules:
        for match in re.finditer(pattern, visible, flags=re.IGNORECASE):
            line = visible.count("\n", 0, match.start()) + 1
            findings.append({"line": line, "signal": message})
    return findings


def find_duplicate_functions(records: list[dict]) -> list[dict]:
    groups: dict[tuple[str, ...], list[dict]] = defaultdict(list)
    for record in records:
        signature = []
        for token in record["body_tokens"]:
            if token.kind == "comment":
                continue
            value = token.text
            if token.kind == "identifier":
                for category, pattern in GENERATED.items():
                    if pattern.fullmatch(value):
                        value = category.upper()
                        break
            signature.append(value)
        if signature:
            groups[tuple(signature)].append(record)
    return [
        {"functions": [item["name"] or "(anonymous)" for item in group],
         "lines": [item["line"] for item in group]}
        for group in groups.values() if len(group) > 1
    ]


def apply_name_suggestions(source: str, tokens: list[Token], suggestions: list[dict]) -> tuple[str, list[dict]]:
    mapping = {item["from"]: item["to"] for item in suggestions}
    edits = [
        token for token in tokens
        if token.kind == "identifier" and token.text in mapping
    ]
    for suggestion in suggestions:
        suggestion["applied"] = suggestion["from"] in mapping
    output = source
    for token in reversed(edits):
        output = output[:token.start] + mapping[token.text] + output[token.end:]
    return output, suggestions


def _output_path(input_path: Path, suffix: str) -> Path:
    return input_path.with_name(f"{input_path.stem}{suffix}")


def process_file(args: argparse.Namespace) -> int:
    input_path = Path(args.input)
    try:
        source = input_path.read_text(encoding="utf-8")
    except OSError as error:
        print(f"Error: cannot read input: {error}", file=sys.stderr)
        return 2
    except UnicodeError:
        print("Error: input is not UTF-8 text.", file=sys.stderr)
        return 2

    if args.strip_tool_notes:
        source = strip_known_tool_notes(source)

    original_tokens = lex(source)
    suggestions = infer_names(source, original_tokens)
    records = _function_records(source, original_tokens)
    calls_before = find_calls(original_tokens)
    vm_indicators = find_vm_indicators(source, original_tokens)
    duplicate_functions = find_duplicate_functions(records)

    if args.apply_names:
        source, suggestions = apply_name_suggestions(source, original_tokens, suggestions)
    formatted = format_source(source)
    formatted = "-- Cleaned candidate; original behavior is not verified.\n" + formatted
    final_tokens = lex(formatted)

    output_path = Path(args.output) if args.output else _output_path(input_path, ".cleaned.lua")
    report_path = Path(args.report) if args.report else _output_path(input_path, ".report.json")
    calls_path = Path(args.calls) if args.calls else _output_path(input_path, ".calls.txt")
    destinations = [output_path, report_path, calls_path]
    normalized_destinations = [path.resolve() for path in destinations]
    if len(set(normalized_destinations)) != len(normalized_destinations):
        print("Error: output, report, and calls must use different paths.", file=sys.stderr)
        return 2
    if input_path.resolve() in normalized_destinations:
        print("Error: an output path cannot overwrite the input file.", file=sys.stderr)
        return 2
    existing = [path for path in destinations if path.exists()]
    if existing and not args.force:
        print("Error: output already exists; use --force to replace it.", file=sys.stderr)
        return 2

    report = {
        "tool": "Lua Source Cleaner",
        "analysis_mode": "static text analysis; input was not executed",
        "input": input_path.name,
        "name_suggestions": suggestions,
        "calls": find_calls(final_tokens),
        "vm_indicators": vm_indicators,
        "duplicate_function_candidates": duplicate_functions,
        "notes": [
            "Name suggestions are heuristic and should be reviewed.",
            "VM indicators are search signals, not proof that code is virtualized.",
            "The tool does not remove VM code or unknown control-flow blocks.",
            "The output is a cleaned candidate, not a verified original source.",
        ],
    }

    try:
        for path in destinations:
            path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_text(formatted, encoding="utf-8")
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        calls_text = "Calls found in cleaned output\n"
        calls_text += "============================\n"
        calls_text += "".join(f"line {call['line']:>4}: {call['name']}\n" for call in report["calls"])
        if not report["calls"]:
            calls_text += "No direct call expressions found.\n"
        calls_path.write_text(calls_text, encoding="utf-8")
    except OSError as error:
        print(f"Error: cannot write output: {error}", file=sys.stderr)
        return 2

    print(f"Clean source: {output_path}")
    print(f"Analysis report: {report_path}")
    print(f"Call list: {calls_path}")
    print(f"Name suggestions: {len(suggestions)}")
    print(f"VM-related signals: {len(vm_indicators)}")
    print(f"Possible duplicate functions: {len(duplicate_functions)}")
    if args.apply_names:
        applied = sum(item["applied"] for item in suggestions)
        print(f"Applied name suggestions: {applied}")
    print("Reminder: review the output; no original behavior is guaranteed.")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Clean and inspect Lua/Luau source statically. The input is never executed."
    )
    parser.add_argument("input", help="Lua or Luau source file")
    parser.add_argument("-o", "--output", help="cleaned output path (default: <name>.cleaned.lua)")
    parser.add_argument("--report", help="JSON analysis report path")
    parser.add_argument("--calls", help="call list output path")
    parser.add_argument("--apply-names", action="store_true", help="apply heuristic generated-name replacements")
    parser.add_argument("--strip-tool-notes", action="store_true", help="remove only recognized decompiler header comments")
    parser.add_argument("--force", action="store_true", help="replace existing output/report/call files")
    return parser


def main(argv: Iterable[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return process_file(args)


if __name__ == "__main__":
    raise SystemExit(main())
