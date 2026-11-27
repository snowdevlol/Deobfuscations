# SPDX-License-Identifier: AGPL-3.0-only
"""Repeatable synthetic-source smoke test; never executes Lua artifacts."""

import argparse, json, random, re, subprocess, sys, pathlib, collections, tempfile

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[2]
EAT = REPO / "Eatfuscator"
sys.path.insert(0, str(EAT))
import inspect_eat as outer, inner_image as inner, image_structure as structure
import forge, word_fields, seed_profile

parser = argparse.ArgumentParser()
parser.add_argument("--upstream", required=True, type=pathlib.Path)
parser.add_argument("--luac", required=True, type=pathlib.Path)
parser.add_argument("--workdir", type=pathlib.Path, help="retain generated artifacts")
parser.add_argument("--upstream-revision", help="explicitly pin a different upstream Git commit for compatibility testing")
parser.add_argument("--profile", choices=("legacy", "0.51.1"), default="legacy", help="explicit cipher and operand profile")
parser.add_argument("--random-seed", type=int, default=114922, help="seed for synthetic inputs and build seeds")
parser.add_argument("--linear-count", type=int, default=100, choices=range(1, 1001), metavar="1..1000")
parser.add_argument("--outside-count", type=int, default=30, choices=range(0, 1001), metavar="0..1000")
style = parser.add_mutually_exclusive_group()
style.add_argument("--optimize", action="store_true", help="test the AST optimizer")
style.add_argument(
    "--readable", action="store_true", help="test source-like presentation"
)
args = parser.parse_args()
upstream = str(args.upstream.resolve())
luac = str(args.luac.resolve())
manifest = json.loads((EAT / "samples/manifest.json").read_text())
revision = subprocess.check_output(
    ["git", "-C", upstream, "rev-parse", "HEAD"], text=True
).strip()
expected_revision = args.upstream_revision or manifest["upstream_commit"]
if not re.fullmatch(r'[0-9a-f]{40}', expected_revision) or revision != expected_revision:
    raise SystemExit("upstream revision differs from the pinned commit")
tmp = tempfile.TemporaryDirectory() if args.workdir is None else None
root = pathlib.Path(tmp.name if tmp else args.workdir.resolve())
root.mkdir(parents=True, exist_ok=True)
R = random.Random(args.random_seed)
samples = []
for i in range(args.linear_count):
    a = "".join(R.choice("abcXYZ0123") for _ in range(R.randint(1, 15)))
    b = "".join(R.choice("mnPQ789") for _ in range(R.randint(1, 8)))
    c = R.randrange(1, len(a) + 1)
    n = R.randrange(-30, 101)
    templates = [
        f'print("{a}", "{b}")',
        f'local a="{a}"\nprint(#a,a,a)',
        f'local a="{a}"\nlocal b="{b}"\nprint(a..b,#a,#b)',
        f'local a="{a}"\nprint(#a, a:byte(1,#a))',
        f'local a="{a}"\nlocal b=a:upper().."{b}"\nprint(b,a:lower())',
        f'local a="{a}"\nlocal b=a:sub(1,{c})\nprint(b,#a)',
        f'local a="{a}"\nprint(a:reverse(),"{b}")',
        f'print({n}, true, false, nil, "{a}")',
        f'local a="{a}"\nprint(a)\nprint(#a,"{b}")',
        f'local a="{a}"\nlocal b=a\nprint(a,b,#b)',
    ]
    samples.append(
        dict(
            category="linear",
            template=i % len(templates),
            source=templates[i % len(templates)],
            seed=R.randrange(0, 2**32),
        )
    )
for i in range(args.outside_count):
    n = R.randrange(1, 25)
    templates = [
        f'local x={n}\nif x>2 then print("yes") else print("no") end',
        f"for i=1,{n} do print(i) end",
        f"local function f(x) return x end\nprint(f({n}))",
        f'local t={{"{n}"}}\nprint(t[1])',
        f"local x={n}\nprint(x+2)",
    ]
    samples.append(
        dict(
            category="outside",
            template=i % len(templates),
            source=templates[i % len(templates)],
            seed=R.randrange(0, 2**32),
        )
    )
(root / "input.json").write_text(json.dumps(samples))
subprocess.run(
    ["node", str(HERE / "make.js"), upstream, str(root)], check=True, timeout=120
)
samples = json.loads((root / "generated.json").read_text())
parsed = []
stats = collections.Counter()
details = []
layouts = collections.Counter()
for i, s in enumerate(samples):
    if "generation_error" in s:
        stats["generation_error"] += 1
        details.append((i, s["generation_error"]))
        continue
    layouts[tuple(s["layout"])] += 1
    # Compare every decoded prototype word and the opcode map with the upstream
    # build-time dump, before word encryption. This is separate from the AST oracle.
    try:
        dump = json.loads((root / f"{i:03}.bc").read_text())
        loader, _ = outer.extract((root / f"{i:03}.lua").read_bytes())
        image, info = inner.extract_image(loader)
        vals = inner.constants(loader)
        report = structure.inspect_structure(
            image,
            info["header_permutation_code"],
            info["tag_permutation_code"],
            constant_keys=(vals[12], vals[25], vals[27]),
            cipher_profile=args.profile,
        )
        programs, tags, sealed = forge.infer_and_recover(image, report["prototypes"])
        legacy = forge.is_fixed_legacy(programs, tags)
        keys = (vals[12], vals[25], vals[24])
        masked = forge.open_masked(programs, sealed, keys, legacy_layout=s["layout"] if legacy else None)
        raw = (word_fields.unmask_legacy(masked, keys, s["layout"]) if legacy else
               word_fields.unmask(masked, keys, s["layout"], profile=args.profile))
        expected = {}

        def visit(proto):
            expected[proto["i"]] = proto["code"]
            for child in proto["child"]:
                visit(child)

        visit(dump["proto"])
        if (
            seed_profile.opcode_map(s["seed"]) != dump["opmap"]
            or len(expected) != len(raw)
            or any(code != expected.get(index) for index, code in enumerate(raw))
        ):
            raise ValueError("decoded words or opcodes differ from upstream dump")
        stats["dump_match"] += 1
        stats["words_matched"] += sum(map(len, raw))
    except Exception as e:
        stats["dump_error"] += 1
        details.append((i, "dump: " + str(e)))
    cmd = [
        sys.executable,
        str(EAT / "inner_image.py"),
        str(root / f"{i:03}.lua"),
        "--profile",
        args.profile,
        "--source",
        "--seed",
        str(s["seed"]),
        "--layout",
        ",".join(map(str, s["layout"])),
    ]
    if args.optimize:
        cmd.append("--optimize")
    if args.readable:
        cmd.append("--readable")
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
    except subprocess.TimeoutExpired:
        stats["timeout"] += 1
        details.append((i, "timeout"))
        continue
    should_reject = False
    if p.returncode:
        stats[s["category"] + "_rejected"] += 1
        details.append((i, "rejected: " + p.stderr.strip()))
        if (
            not should_reject
            or p.stdout
            or "Eatfuscator image extraction failed:" not in p.stderr
        ):
            stats["unexpected_cli"] += 1
            details.append((i, "unexpected or non-explicit rejection"))
        continue
    if should_reject or not p.stdout or "Warning:" not in p.stderr:
        stats["unexpected_cli"] += 1
        details.append((i, "unexpected success or invalid CLI response"))
    if (args.optimize or args.readable) and (
        "AST optimization skipped" in p.stderr
        or "AST readability pass skipped" in p.stderr
        or "AST parser unavailable" in p.stderr
    ):
        if (args.readable and s['category'] == 'outside' and s['template'] == 2
                and 'AST readability pass skipped (Unsupported)' in p.stderr):
            stats['readability_skipped_closure'] += 1
        else:
            stats["optimization_skipped"] += 1
            details.append((i, "AST pass unexpectedly skipped"))
    candidate = p.stdout
    (root / f"{i:03}.candidate").write_text(candidate)
    ck = subprocess.run(
        [luac, "-p", "-"], input=candidate, text=True, capture_output=True
    )
    if ck.returncode:
        stats["syntax_error"] += 1
        details.append((i, "syntax: " + ck.stderr))
    parsed.append(
        dict(
            i=i,
            source=s["source"],
            candidate=candidate,
            category=s["category"],
            template=s["template"],
        )
    )
(root / "to_parse.json").write_text(json.dumps(parsed))
subprocess.run(["node", str(HERE / "parse.js"), upstream, str(root)], check=True)


# Tiny whitelist evaluator; it interprets the AST data, not Lua, bytecode, loaders,
# or any process supplied by a sample. No unknown operations or globals allowed.
def evaluate(tree):
    env = {"print": ("global", "print")}
    log = []

    def expr(x):
        values = unwrapped_expr(x)
        # Lua parentheses force a function call to produce exactly one value.
        if x.get("parenthesized") and x["type"] == "CallExpression":
            return [values[0] if values else None]
        return values

    def unwrapped_expr(x):
        t = x["type"]
        if t in ("StringLiteral", "NumericLiteral", "BooleanLiteral", "NilLiteral"):
            return [x["value"]]
        if t == "Identifier":
            return [env[x["name"]]]
        if t == "UnaryExpression" and x["operator"] == "#":
            return [len(one(x["argument"]))]
        if t == "UnaryExpression" and x["operator"] == "-":
            value = one(x["argument"])
            assert type(value) in (int, float)
            return [-value]
        if t == "BinaryExpression" and x["operator"] == "..":
            return [one(x["left"]) + one(x["right"])]
        if t == "BinaryExpression" and x["operator"] in ("+", ">"):
            left, right = one(x["left"]), one(x["right"])
            assert type(left) in (int, float) and type(right) in (int, float)
            return [left + right if x["operator"] == "+" else left > right]
        if t == "TableConstructorExpression":
            assert all(field["type"] == "TableValue" for field in x["fields"])
            return [{i + 1: one(field["value"]) for i, field in enumerate(x["fields"])}]
        if t == "IndexExpression":
            obj = one(x["base"])
            key = one(x["index"])
            if isinstance(obj, dict):
                return [obj.get(key)]
            assert isinstance(obj, str) and key in (
                "byte",
                "sub",
                "upper",
                "lower",
                "reverse",
            )
            return [("method", key)]
        if t == "MemberExpression" and x["indexer"] in (":", "."):
            obj = one(x["base"])
            key = x["identifier"]["name"]
            assert isinstance(obj, str) and key in (
                "byte",
                "sub",
                "upper",
                "lower",
                "reverse",
            )
            return [("bound", key, obj) if x["indexer"] == ":" else ("method", key)]
        if t == "CallExpression":
            fn = one(x["base"])
            args = []
            for j, v in enumerate(x["arguments"]):
                args.extend(expr(v) if j == len(x["arguments"]) - 1 else [one(v)])
            if fn[0] == "bound":
                args.insert(0, fn[2])
                fn = ("method", fn[1])
            if fn == ("global", "print"):
                log.append(args)
                return []
            assert fn[0] == "method"
            name = fn[1]
            s = args[0]
            assert isinstance(s, str)
            if name == "upper":
                return [s.upper()]
            if name == "lower":
                return [s.lower()]
            if name == "reverse":
                return [s[::-1]]
            if name == "sub":
                return [s[args[1] - 1 : args[2] if len(args) > 2 else len(s)]]
            if name == "byte":
                return [
                    ord(c)
                    for c in s[args[1] - 1 : (args[2] if len(args) > 2 else args[1])]
                ]
        raise ValueError("unrecognized AST " + str(x))

    def one(x):
        v = expr(x)
        return v[0] if v else None

    def statements(body):
        for st in body:
            if st["type"] == "LocalStatement":
                assert len(st["variables"]) == len(st["init"]) == 1
                env[st["variables"][0]["name"]] = one(st["init"][0])
            elif st["type"] == "CallStatement":
                expr(st["expression"])
            elif st["type"] == "AssignmentStatement":
                assert len(st["variables"]) == len(st["init"]) == 1
                target = st["variables"][0]
                assert target["type"] == "IndexExpression"
                table, key = one(target["base"]), one(target["index"])
                assert isinstance(table, dict)
                table[key] = one(st["init"][0])
            elif st["type"] == "ForNumericStatement":
                start, stop = one(st["start"]), one(st["end"])
                step = one(st["step"]) if st.get("step") else 1
                assert all(type(v) is int for v in (start, stop, step)) and step != 0
                values = range(start, stop + (1 if step > 0 else -1), step)
                assert len(values) <= 100
                variable = st["variable"]["name"]
                absent = object()
                previous = env.get(variable, absent)
                for value in values:
                    env[variable] = value
                    statements(st["body"])
                if previous is absent:
                    env.pop(variable, None)
                else:
                    env[variable] = previous
            elif st["type"] == "IfStatement":
                for clause in st["clauses"]:
                    assert clause["type"] in ("IfClause", "ElseClause")
                    condition = True if clause["type"] == "ElseClause" else one(clause["condition"])
                    if condition is not None and condition is not False:
                        statements(clause["body"])
                        break
            elif st["type"] == "ReturnStatement":
                assert not st["arguments"]
                return
            else:
                raise ValueError("unrecognized statement " + str(st))
    statements(tree["body"])
    return log


for a in json.loads((root / "asts.json").read_text()):
    try:
        if "source_error" in a or "candidate_error" in a:
            raise ValueError(
                str(a.get("source_error")) + " " + str(a.get("candidate_error"))
            )
        if a['category'] == 'outside' and a.get('template') == 2:
            import branches
            expected = branches.interpret(a['source_ast'])
            actual = branches.interpret(a['candidate_ast'])
        else:
            expected = evaluate(a["source_ast"])
            actual = evaluate(a["candidate_ast"])
        if expected != actual:
            stats["mismatch"] += 1
            details.append((a["i"], f"{expected!r} != {actual!r}"))
        else:
            stats[a["category"] + "_match"] += 1
    except Exception as e:
        stats[a["category"] + "_oracle_unsupported"] += 1
        details.append((a["i"], "oracle: " + str(e)[:400]))
print("STATS", dict(stats))
print("LAYOUTS", len(layouts), sorted(layouts.items()))
print("DETAILS")
print("\n".join(map(str, details)))
(root / "results.json").write_text(
    json.dumps(
        dict(
            stats=stats,
            layouts={str(k): v for k, v in layouts.items()},
            details=details,
        ),
        indent=2,
    )
)
# These particular closure templates are capture-free identity functions.
expected_rejected = 0
if (
    stats["dump_match"] != len(samples)
    or stats["linear_match"] != args.linear_count
    or stats["linear_rejected"] != 0
    or stats["outside_match"] != args.outside_count - expected_rejected
    or stats["outside_rejected"] != expected_rejected
    or any(
        stats[k]
        for k in (
            "generation_error",
            "timeout",
            "unexpected_cli",
            "syntax_error",
            "optimization_skipped",
            "dump_error",
            "mismatch",
            "linear_oracle_unsupported",
            "outside_oracle_unsupported",
        )
    )
):
    raise SystemExit(
        "randomized smoke test did not meet expected outcomes; retain --workdir for investigation"
    )
