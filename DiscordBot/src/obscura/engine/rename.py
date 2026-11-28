"""Assign short, collision-free names to variables emitted by the source stage."""

import argparse
from pathlib import Path
import re

try:
    from clean import tokenize
except ImportError:
    import sys

    sys.path.insert(0, str(Path(__file__).resolve().parent / "deobf"))
    from clean import tokenize


GENERATED_NAME = re.compile(r"[vt]\d+_\d+(?:_d\d+)?\Z")


def rename(source: str) -> str:
    tokens = tokenize(source)
    candidates = []
    delimiters = []
    blocks = []
    function_depth = 0
    for index, token in enumerate(tokens):
        previous = tokens[index - 1].text if index else ""
        following = tokens[index + 1].text if index + 1 < len(tokens) else ""
        table_field = (
            delimiters
            and delimiters[-1] == ("{", function_depth)
            and previous in ("{", ",")
            and following == "="
        )
        field = previous in (".", ":") or table_field
        if GENERATED_NAME.fullmatch(token.text) and not field:
            candidates.append(index)
        text = token.text
        if text in ("{", "[", "("):
            delimiters.append((text, function_depth))
        elif text in ("}", "]", ")"):
            delimiters.pop()
        elif text == "function":
            function_depth += 1
            blocks.append("function")
        elif text in ("if", "repeat"):
            blocks.append(text)
        elif text in ("for", "while"):
            blocks.append("pending_loop")
        elif text == "do":
            if blocks and blocks[-1] == "pending_loop":
                blocks[-1] = "loop"
            else:
                blocks.append("do")
        elif text in ("end", "until"):
            if blocks.pop() == "function":
                function_depth -= 1
    candidate_set = set(candidates)
    reserved = {
        token.text for index, token in enumerate(tokens) if index not in candidate_set
    }
    names = {}
    result = []
    previous_end = 0
    next_index = 0
    for index in candidates:
        token = tokens[index]
        if token.text not in names:
            while f"v{next_index}" in reserved:
                next_index += 1
            names[token.text] = f"v{next_index}"
            next_index += 1
        result.extend((source[previous_end : token.start], names[token.text]))
        previous_end = token.start + len(token.text)
    result.append(source[previous_end:])
    return "".join(result)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    result = rename(args.input.read_text(encoding="utf-8"))
    args.output.write_text(result, encoding="utf-8")


if __name__ == "__main__":
    main()
