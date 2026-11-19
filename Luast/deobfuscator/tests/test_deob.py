"""Test suite for luast-deob.  Run with:  python3 -m pytest tests -q   (or plain python3 tests/test_deob.py)"""
from __future__ import annotations

import random
import struct
import sys
import io
import tempfile
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from luastdeob.crypto import (DEFAULT_MIX, MASK, decrypt_with_key, recover_keys,
                              score_plaintext, seed_from_key, zstd_decompress)
from luastdeob.parser import parse
from luastdeob.pipeline import UnsupportedLuastVersion, deobfuscate
from luastdeob.printer import to_source

SAMPLE = ROOT / "samples" / "hello.obf.lua"
SAMPLE_V113_LEVEL1 = ROOT / "samples" / "hello.v1.1.3.level1.obf.lua"
SAMPLE_V113_LEVEL2 = ROOT / "tests" / "fixtures" / "luast_v113_level2.obf.lua"
MUL, ADD = 1597, 51749


# ------------------------------------------------------------------ helpers

def lua_encrypt(pt: bytes, k1: int) -> bytes:
    """Inverse of luast's decryptor, for round-trip testing."""
    plen = len(pt)
    if 1 <= plen <= 3:
        return bytes(((pt[i] + ((k1 >> (8 * i)) & 0xFF)) & 0xFF) for i in range(plen))
    buf = bytearray(pt + b"\x00" * (-plen % 4))
    k, n = k1, 0
    while n <= plen - 4:
        v = struct.unpack_from("<I", buf, n)[0]
        struct.pack_into("<I", buf, n, (v + k) & MASK)
        k = (k * MUL + ADD) & MASK
        n += 4
    if n < plen:
        j = 0
        while n < plen:
            buf[n] = (buf[n] + ((k >> (8 * j)) & 0xFF)) & 0xFF
            n += 1
            j += 1
    return bytes(buf[:plen])


def run_lua(src: str) -> list[str]:
    import lupa
    L = lupa.LuaRuntime(unpack_returned_tuples=True)
    out: list[str] = []
    L.globals().print = lambda *a: out.append(
        "\t".join("%g" % x if isinstance(x, (int, float)) else str(x) for x in a))
    L.execute(src)
    return out


# ------------------------------------------------------------------ tests

def test_lexer_terminates_on_truncated_tokens():
    # Run in a child with a timeout so a regression fails instead of hanging.
    import subprocess
    snippets = ["0b", "0x", '"\\z', '"\\u{12', '"\\u{', '"\\z   ', "0e+"]
    code = "from luastdeob.lexer import tokenize\nimport sys\ntry: tokenize(sys.argv[1])\nexcept Exception: pass"
    for src in snippets:
        subprocess.run([sys.executable, "-c", code, src], cwd=ROOT,
                       timeout=3, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    from luastdeob.lexer import tokenize
    assert tokenize("0")[0].value == 0
    assert tokenize("0b101")[0].value == 5
    assert tokenize("1e2")[0].value == 100


def test_walk_is_preorder_and_handles_deep_trees():
    from luastdeob import ast_nodes as A
    expr = A.Name("leaf")
    for _ in range(5000):
        expr = A.Paren(expr)
    nodes = list(A.walk(expr))
    assert len(nodes) == 5001 and nodes[-1].name == "leaf"
    tree = A.Block([A.CallStat(A.Call(A.Name("print"), [A.String(b"a"), A.Number(1)]))])
    assert [type(n).__name__ for n in A.walk(tree)] == [
        "Block", "CallStat", "Call", "Name", "String", "Number"]
    # Mutation during traversal retains the previous iterator behavior.
    tree = A.Block([A.Name("old")])
    walker = A.walk(tree)
    assert next(walker) is tree
    tree.stmts = [A.Name("new")]
    assert next(walker).name == "new"


def test_parser_roundtrip():
    src = SAMPLE.read_text()
    a = to_source(parse(src))
    b = to_source(parse(a))
    assert a == b, "printer/parser round-trip is not stable"


def test_keystream_recovery_roundtrip():
    """Strings of a realistic length must come back exactly."""
    rng = random.Random(1234)
    texts = [
        b"Hello from luast",
        b"https://example.com/api/webhook?id=99",
        b"ReplicatedStorage",
        b"a much longer sentence that should pin the key down uniquely",
        b"Successfully loaded",
    ]
    for pt in texts:
        k1 = rng.randrange(1 << 32)
        ct = lua_encrypt(pt, k1)
        keys = recover_keys(ct, len(pt), MUL, ADD)
        assert k1 in keys, f"true key missing for {pt!r}"
        best = max(keys, key=lambda k: score_plaintext(
            decrypt_with_key(ct, len(pt), k, MUL, ADD)))
        got = decrypt_with_key(ct, len(pt), best, MUL, ADD)
        assert got == pt, f"scored the wrong candidate for {pt!r}: got {got!r}"


def test_true_key_always_survives_the_lift():
    """Even when ranking cannot pick it, the real key must be in the set."""
    rng = random.Random(99)
    for pt in (b"Players", b"Humanoid", b"Part name"):
        k1 = rng.randrange(1 << 32)
        ct = lua_encrypt(pt, k1)
        keys = recover_keys(ct, len(pt), MUL, ADD, limit=20_000_000)
        assert k1 in keys, f"lift lost the true key for {pt!r}"


def test_short_strings_are_flagged_not_guessed():
    """4-byte ciphertexts cannot be resolved; the tool must admit it."""
    from luastdeob.crypto import Underdetermined, shortlist
    ct = lua_encrypt(b"Part", 0x1234)
    try:
        shortlist(ct, 4, MUL, ADD)
    except Underdetermined:
        return
    raise AssertionError("a 4-byte string should be reported under-determined")


def test_ambiguity_is_reported():
    from luastdeob.crypto import decrypt_string
    ct = lua_encrypt(b"Players", 0x20001)
    r = decrypt_string(ct, 0, MUL, ADD)
    assert r is not None and r.ambiguous, "7-byte result should be flagged ambiguous"


def test_long_strings_are_unique():
    """8+ blocks should leave exactly one printable candidate."""
    pt = b"this is a reasonably long constant used inside a roblox script"
    ct = lua_encrypt(pt, 0xDEADBEEF)
    keys = recover_keys(ct, len(pt), MUL, ADD)
    assert len(keys) == 1 and keys[0] == 0xDEADBEEF


def test_short_tail_strings():
    """Lengths that are not a multiple of 4 exercise the tail path."""
    for pt in (b"abc", b"abcde", b"Players!", b"xy"):
        ct = lua_encrypt(pt, 0x12345678)
        got = decrypt_with_key(ct, len(pt), 0x12345678, MUL, ADD)
        assert got == pt, f"{pt!r} -> {got!r}"


def test_mix_is_invertible():
    for w in (0, 1, 0xFFFFFFFF, 0x780E5D65, 123456789):
        assert DEFAULT_MIX.invert(DEFAULT_MIX(w)) == w
    k1 = 0x780E5D65
    seed = seed_from_key(k1, MUL, ADD, DEFAULT_MIX)
    assert (DEFAULT_MIX(seed) * MUL + ADD) & MASK == k1


def test_zstd_payload():
    import base64
    blob = base64.b64decode("KLUv/SAavQAAosEEjUEREAAQARAAQTAQx+EREkVnAQA=")
    assert len(zstd_decompress(blob)) == 26


def test_end_to_end_recovers_program():
    text, rep = deobfuscate(SAMPLE.read_text())
    norm = " ".join(text.split())
    assert norm == 'for i = 1, 3 do print(i, "Hello from luast") end', text
    assert len(rep.strings) == 1
    assert rep.strings[0].plaintext == b"Hello from luast"
    assert rep.strings[0].ambiguous is False
    assert rep.branches_folded >= 30
    assert rep.shuffles == 6


def test_alias_collection_visits_shared_states_once_and_resolves_cycles():
    from unittest.mock import patch
    from luastdeob import ast_nodes as A, analysis
    from luastdeob.devirt import Program, State
    root = A.Block([A.LocalAssign(["a"], [A.Name("pool")]),
                    A.LocalAssign(["b"], [A.Name("a")]),
                    A.LocalAssign(["a"], [A.Name("b")])])
    program = Program(table_var="pool", states={i: State(i, i, [root]) for i in range(1000)})
    real_walk = A.walk
    with patch.object(analysis.A, "walk", wraps=real_walk) as walk:
        assert analysis.collect_aliases(program) == {"pool", "a", "b"}
        assert walk.call_count == 1


def test_guarded_entry_pool_is_limited_to_initial_straight_line():
    from luastdeob.level2 import _guarded_entry_pool
    src = """local pool
pool = {1, 2, 3}
local state, guard
guard = false
state = 10
while true do
  if guard then state = 10
  elseif state == 10 then
    local a = pool
    a[1], a[2] = a[2], a[1]
    guard = true
    a[1], a[2] = a[2], a[1]
    state = 11
  else state = 10 end
end"""
    constants, count = _guarded_entry_pool(parse(src))
    assert count == 1 and [constants[i] for i in (1, 2, 3)] == [2, 1, 3]
    assert _guarded_entry_pool(parse(src.replace('guard = false', 'guard = true'))) is None
    assert _guarded_entry_pool(parse(src.replace('local state, guard', 'local state, guard\nlocal leaked = pool'))) is None
    assert _guarded_entry_pool(parse(src.replace('local state, guard', 'local state, guard\nunknown()'))) is None
    assert _guarded_entry_pool(parse(src.replace('local state, guard', 'local state, guard\nunknown[1] = 0'))) is None
    assert _guarded_entry_pool(parse(src.replace('a[2], a[1]', 'a[2], a[2]', 1))) is None
    assert _guarded_entry_pool(parse(src.replace('local a = pool', 'unknown()\n    local a = pool'))) is None
    assert _guarded_entry_pool(parse(src.replace('local a = pool', 'if guard then local a = pool end'))) is None


def test_guarded_level2_synthetic_format_never_claims_source():
    from luastdeob.printer import quote
    alphabet = b"0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#"
    def base85(data):
        out = bytearray()
        for i in range(0, len(data), 4):
            n = int.from_bytes(data[i:i+4].ljust(4, b"\0"), "little")
            digits = [0] * 5
            for j in range(4, -1, -1):
                n, digits[j] = divmod(n, 85)
            out.extend(alphabet[d] for d in digits)
        return bytes(out)
    rows = []
    for i in range(3):
        rows.append(i.to_bytes(2, "little") + b"\1" + min(i, 1).to_bytes(2, "little")
                    + bytes([0 if i == 1 else 1]) + b"\0" * 9)
    records = b"".join(rows)
    instructions = bytes([2, 0, 0, 0, 3, 0, 0, 0, 2, 0, 0, 0])
    links = b"\x01\0\x03\0"
    blobs = [base85(b) for b in (records, instructions, links)]
    src = "-- generated by luast v1.1.3\nlocal pool\npool = {1, 2, " + quote(alphabet)
    src += ", " + ", ".join(quote(b) for b in blobs) + "}\n"
    src += "local state, guard\nguard = false\nstate = 10\nwhile true do\n"
    src += "if guard then state = 10 elseif state == 10 then local a = pool; "
    src += "a[1], a[2] = a[2], a[1]; guard = true; state = 11 else state = 10 end\nend\n"
    src += "local x = decode(" + quote(blobs[0]) + ", 45)\n"
    src += "local y = decode(" + quote(blobs[1]) + ", 12)\n"
    src += "local z = decode(" + quote(blobs[2]) + ", 4)\n"
    text, report = deobfuscate(src)
    assert report.static_recovery == "v1.1.3-level2-entry-pool-only"
    assert report.output_kind == "static-data" and report.shuffles == 1
    assert 'source_recovered = false' in text and 'value = 2' in text
    assert 'kind = "number"' in text and 'decoded_arrays' not in text
    from luastdeob import ast_nodes as A
    assert not any(isinstance(n, (A.Call, A.MethodCall)) for n in A.walk(parse(text)))
    # A corrupted terminal opcode must not qualify as this layout.
    damaged = src.replace(quote(blobs[1]), quote(base85(bytes([2, 0, 0, 0] * 3))))
    try:
        deobfuscate(damaged)
    except UnsupportedLuastVersion:
        pass
    else:
        raise AssertionError("corrupt VM layout was accepted")
    # Byte 2 is the number of operations, not unused padding.
    bad_records = bytearray(records)
    bad_records[2] = 2
    damaged = src.replace(quote(blobs[0]), quote(base85(bytes(bad_records))))
    try:
        deobfuscate(damaged)
    except UnsupportedLuastVersion:
        pass
    else:
        raise AssertionError("corrupt scheduler operation count was accepted")


def test_level2_known_key_lazy_string_vectors():
    # Independently generated from the 27-round wrapper formulas, with only
    # synthetic inputs. No Luast script or recovered source is executed.
    from luastdeob.level2_cipher import decrypt_lazy_string
    key = (0x10203040, 0x50607080, 0x90A0B0C0, 0xD0E0F000)
    mask = 0xFEDCBA98
    vectors = [
        ("78563412efcdab895152def84e343549", b"67"),
        ("78563412efcdab897b52a9ef3c51542d9266b402a4e292fbb78fe4b75237c39610210c73ab75c722c1f9c5f7a124f910d22908dd5d7f9270", b"A readable string longer than one block!"),
        ("78563412efcdab895352e8cf4e343549", b""),
    ]
    for encoded, expected in vectors:
        assert decrypt_lazy_string(bytes.fromhex(encoded), key, mask) == expected
    # The unencrypted trailer is not treated as another encrypted block.
    assert decrypt_lazy_string(bytes.fromhex(vectors[0][0]) + b"trailer!", key, mask, 8) == b"67"


def test_level2_known_key_against_independent_synthetic_lua():
    # This is a trusted, synthetic reference only. Never pass an obfuscated
    # input to Lua, the deobfuscator output, or a Roblox script.
    try:
        import lupa
    except ImportError:
        return
    from luastdeob.level2_cipher import decrypt_lazy_string
    lua = lupa.LuaRuntime(encoding=None)
    reference = lua.execute(b"""
        local mask = 0xffffffff
        local function rot(x, n)
            return ((x << n) | (x >> (32 - n))) & mask
        end
        return function(plain, words, iv, nonce, seed)
            local schedule = {words[1]}
            local rest = {words[2], words[3], words[4]}
            for i = 1, 26 do
                rest[i + 3] = ((schedule[i] + rot(rest[i], 24)) ~ (i - 1)) & mask
                schedule[i + 1] = (rot(schedule[i], 3) ~ rest[i + 3]) & mask
            end
            local padded = string.pack('<I2', #plain) .. plain
            padded = padded .. string.rep('\\0', (-#padded) % 8)
            local out = {string.pack('<I4I4', iv, nonce)}
            local counter = (iv ~ seed) & mask
            for offset = 1, #padded, 8 do
                local x, y = nonce, counter
                counter = (counter + 1) & mask
                for i = 1, 27 do
                    x = ((rot(x, 24) + y) ~ schedule[i]) & mask
                    y = (rot(y, 3) ~ x) & mask
                end
                local a, b = string.unpack('<I4I4', padded, offset)
                out[#out + 1] = string.pack('<I4I4', (a ~ x) & mask, (b ~ y) & mask)
            end
            return table.concat(out)
        end
    """)
    rng = random.Random(348216)
    for length in [0, 1, 2, 6, 7, 8, 14, 15, 16, 63, 128]:
        for _ in range(4):
            plain = rng.randbytes(length)
            words = tuple(rng.getrandbits(32) for _ in range(4))
            seed = rng.getrandbits(32)
            # Include a wrap of the 32-bit counter across blocks.
            iv = seed ^ 0xFFFFFFFF if length > 8 else rng.getrandbits(32)
            nonce = rng.getrandbits(32)
            cipher = reference(plain, lua.table_from(words), iv, nonce, seed)
            assert decrypt_lazy_string(cipher, words, seed) == plain
            assert decrypt_lazy_string(cipher + b"tail", words, seed, 4) == plain


def test_level2_key_word_and_seed_fixed_vectors():
    from luastdeob.level2_cipher import decode_key_word, derive_seed_word
    # Values cross-checked against the independent synthetic Lua reference.
    vectors = [
        (0, 0, 0, 0, 0x2BB9C642, 0),
        (0x12345678, 0x9ABCDEF0, 0x31415926, 0xFEDCBA98, 0x3C4EEDDB, 0x6854F4C2),
        (0xFFFFFFFF, 0x87654321, 0xAAAAAAAA, 0x55555555, 0xE7D085C5, 0xE9F0A528),
    ]
    for left, right, word, state, expected_word, expected_seed in vectors:
        assert decode_key_word(left, right, word) == expected_word
        assert derive_seed_word(left, right, state) == expected_seed


def test_level2_key_word_and_seed_against_synthetic_lua():
    try:
        import lupa
    except ImportError:
        return
    from luastdeob.level2_cipher import decode_key_word, derive_seed_word
    lua = lupa.LuaRuntime()
    reference = lua.execute("""
        local m16, m32 = 0xffff, 0xffffffff
        local function rot(x, n) return ((x << n) | (x >> (32 - n))) & m32 end
        return function(k0, k1, v, state)
            local keys = {k0 & m16}
            local rest = {(k0 >> 16) & m16, k1 & m16, (k1 >> 16) & m16}
            for i = 0, 20 do
                local q = ((rest[i + 1] >> 7) ~ (rest[i + 1] << 9)) & m16
                rest[i + 4] = ((q + keys[i + 1]) & m16) ~ i
                local a = ((keys[i + 1] << 2) ~ (keys[i + 1] >> 14)) & m16
                keys[i + 2] = a ~ rest[i + 4]
            end
            local a, b = (v >> 16) & m16, v & m16
            for i = 1, 22 do
                a = ((((a >> 7) ~ (a << 9)) & m16) + b) & m16
                a = a ~ keys[i]
                b = (((b << 2) ~ (b >> 14)) & m16) ~ a
            end
            local x = ((state ~ k0) + k1) & m32
            x = x ~ (x >> 15)
            local mult = ((x ~ k0) & 0xfffff) | 1
            x = (x * mult) & m32
            x = x ~ rot(x, 13)
            return (a << 16) ~ b, (x ~ (x >> 16)) & m32
        end
    """)
    rng = random.Random(72945)
    for _ in range(100):
        left, right, word, state = (rng.getrandbits(32) for _ in range(4))
        expected_key_word, expected_seed = reference(left, right, word, state)
        assert decode_key_word(left, right, word) == expected_key_word
        assert derive_seed_word(left, right, state) == expected_seed


def test_level2_known_key_decoder_rejects_unproven_or_malformed_values():
    from luastdeob.level2_cipher import (decode_key_word, decrypt_lazy_string,
                                         derive_seed_word, expand_round_keys)
    key = (0, 1, 2, 3)
    assert len(expand_round_keys(key)) == 27
    for thunk in (
        lambda: decode_key_word(-1, 0, 0),
        lambda: derive_seed_word(0, 1 << 32, 0),
        lambda: expand_round_keys(None),
        lambda: expand_round_keys((0, 1, 2)),
        lambda: expand_round_keys((0, 1, 2, True)),
        lambda: expand_round_keys((0, 1, 2, 1 << 32)),
        lambda: decrypt_lazy_string(b"short", key, 0),
        lambda: decrypt_lazy_string(bytearray(16), key, 0),
        lambda: decrypt_lazy_string(bytes(16), key, -1),
        lambda: decrypt_lazy_string(bytes(16), key, 0, 9),
        lambda: decrypt_lazy_string(bytes.fromhex("0000000000000000ffff"), key, 0, 2),
    ):
        try:
            thunk()
        except ValueError:
            pass
        else:
            raise AssertionError("unsafe decoder input was accepted")


def test_v113_level1_recovers_print_67_statically():
    text, report = deobfuscate(SAMPLE_V113_LEVEL1.read_text())
    assert text.strip() == 'print("67")', text
    assert report.static_recovery == "v1.1.3-level1-constant-shuffle"
    parse(text)


def test_v113_dispatch_level1_unrolls_synthetic_program_without_executing_input():
    src = (ROOT / "tests" / "fixtures" / "level1_dispatch_synthetic.lua").read_text()
    text, report = deobfuscate(src)
    assert report.static_recovery == "v1.1.3-level1-dispatch-unrolled"
    assert 'printRef("hello")' in text
    assert '{' not in text and 'e[' not in text
    assert "while true" not in text
    parse(text)
    # Only this deliberately constructed, trusted synthetic script is executed.
    try:
        import lupa  # noqa: F401
    except ImportError:
        return
    assert run_lua(src) == run_lua(text) == ["hello"]


def test_v113_dispatch_preserves_synthetic_property_read_order():
    src = (ROOT / "tests" / "fixtures" / "level1_dispatch_synthetic.lua").read_text()
    src = src.replace('{print, "hello", 1, 3}', '{source.first, "hello", 1, source.last}')
    text, _ = deobfuscate(src)
    try:
        import lupa
    except ImportError:
        return

    def run(program):
        lua = lupa.LuaRuntime(unpack_returned_tuples=True)
        events = []
        lua.globals().record = lambda event: events.append(event)
        lua.execute("""source = setmetatable({}, {__index = function(_, key)
            record(key)
            if key == 'first' then return function(v) record(v) end end
            return 3
        end})""")
        lua.execute(program)  # trusted synthetic fixture only
        return events
    assert run(src) == run(text) == ['first', 'last', 'hello']


def test_v113_dispatch_names_do_not_shadow_input_globals():
    src = (ROOT / "tests" / "fixtures" / "level1_dispatch_synthetic.lua").read_text()
    src = src.replace('{print,', '{Arena1,')
    text, _ = deobfuscate(src)
    assert 'local Arena1 =' not in text
    assert '= Arena1' in text
    try:
        import lupa
    except ImportError:
        return
    def run(program):
        lua = lupa.LuaRuntime(unpack_returned_tuples=True)
        result = []
        lua.globals().Arena1 = lambda value: result.append(value)
        lua.execute(program)  # trusted synthetic fixture only
        return result
    assert run(src) == run(text) == ['hello']


def test_v113_dispatch_keeps_synthetic_method_call_semantics():
    src = (ROOT / "tests" / "fixtures" / "level1_dispatch_synthetic.lua").read_text()
    src = src.replace('{print, "hello", 1, 3}', '{source, "hello", "speak", 3}')
    src = src.replace('e[1](e[4])', 'local o = e[1]\n        o[e[3]](o, e[4])')
    text, _ = deobfuscate(src)
    assert ('["speak"](' in text or '.speak(' in text) and '"hello"' in text
    try:
        import lupa
    except ImportError:
        return
    def run(program):
        lua = lupa.LuaRuntime(unpack_returned_tuples=True)
        result = []
        lua.globals().record = lambda value: result.append(value)
        lua.execute('source = { speak = function(self, value) record(value) end }')
        lua.execute(program)  # trusted synthetic fixture only
        return result
    assert run(src) == run(text) == ['hello']


def test_v113_dispatch_captured_global_call_survives_later_reassignment():
    src = (ROOT / "tests" / "fixtures" / "level1_dispatch_synthetic.lua").read_text()
    src = src.replace('e[1](e[4])', 'print = source\n        e[1](e[4])')
    text, _ = deobfuscate(src)
    assert 'local printRef = print' in text
    assert 'printRef("hello")' in text
    try:
        import lupa
    except ImportError:
        return
    def run(program):
        lua = lupa.LuaRuntime(unpack_returned_tuples=True)
        result = []
        lua.globals().print = lambda value: result.append(('old', value))
        lua.globals().source = lambda value: result.append(('new', value))
        lua.execute(program)  # trusted synthetic fixture only
        return result
    assert run(src) == run(text) == [('old', 'hello')]


def test_v113_dispatch_semantic_names_never_shadow_globals():
    src = (ROOT / "tests" / "fixtures" / "level1_dispatch_synthetic.lua").read_text()
    src = src.replace('e[1](e[4])', 'e[1](printRef)')
    text, _ = deobfuscate(src)
    assert 'local printRef = ' not in text
    assert 'local printRef2 = print' in text
    try:
        import lupa
    except ImportError:
        return
    def run(program):
        lua = lupa.LuaRuntime(unpack_returned_tuples=True)
        result = []
        lua.globals().printRef = 'global value'
        lua.globals().print = lambda value: result.append(value)
        lua.execute(program)  # trusted synthetic fixture only
        return result
    assert run(src) == run(text) == ['global value']


def test_v113_dispatch_service_names_and_calls_from_synthetic_ast():
    src = """-- generated by luast v1.1.3
local d
d = {source, "GetService", "Players", "LocalPlayer", print}
local a, b = nil, nil
local s = nil
s = 0
while true do
    s = 10 - s
    if s == 10 then
        local e = d
        a = e[1][e[2]](e[1], e[3])
        s = 1
    elseif s == 9 then
        b = a[d[4]]
        s = 2
    elseif s == 8 then
        d[5](b)
        s = 3
    elseif s == 7 then
        break
    else
        break
    end
end
"""
    text, report = deobfuscate(src)
    assert report.static_recovery == 'v1.1.3-level1-dispatch-unrolled'
    assert ('["GetService"](' in text or '.GetService(' in text) and '"Players"' in text
    assert 'playersService' in text and 'localPlayer' in text
    assert 'printRef(localPlayer)' in text
    parse(text)
    try:
        import lupa
    except ImportError:
        return
    def run(program):
        lua = lupa.LuaRuntime(unpack_returned_tuples=True)
        result = []
        lua.globals().print = lambda value: result.append(value)
        lua.execute('source = { GetService = function(self, name) return { LocalPlayer = name } end }')
        lua.execute(program)  # trusted synthetic fixture only
        return result
    assert run(src) == run(text) == ['Players']


def test_v113_dispatch_evaluates_synthetic_conditional_after_shuffle():
    src = (ROOT / "tests" / "fixtures" / "level1_dispatch_synthetic.lua").read_text()
    src = src.replace('        s = 1\n', '        s = if e[2] == 3 then 1 else 2\n')
    text, report = deobfuscate(src)
    assert report.static_recovery == 'v1.1.3-level1-dispatch-unrolled'
    assert 'printRef("hello")' in text
    assert '{' not in text and 'e[' not in text
    parse(text)


def test_v113_dispatch_unresolved_cases_fail_closed():
    src = (ROOT / "tests" / "fixtures" / "level1_dispatch_synthetic.lua").read_text()
    variants = [
        src.replace('        s = 1\n', '        s = runtime_value\n'),
        src.replace('e[1](e[4])', 'e[1](e)'),  # pool escapes
        src.replace('e[1](e[4])', 'e[1](s)'),  # state escapes
        src.replace('e[1](e[4])', 'e[1](e[runtime_value])'),
        src.replace('e[2], e[4] = e[4], e[2]', 'e[2] = 7'),
        src.replace('e[2], e[4] = e[4], e[2]', 'e[2], e[2] = e[4], e[2]'),
        src.replace('s = 2', 's = 1'),  # infinite cycle
        src.replace('s == 9', 's == runtime_value'),
    ]
    for sample in variants:
        try:
            deobfuscate(sample)
        except UnsupportedLuastVersion:
            continue
        raise AssertionError("unsupported dispatcher accepted: " + sample)


def test_v113_level1_bot_adapter_emits_source_mode():
    import bot_adapter

    with tempfile.TemporaryDirectory() as tmp:
        output = Path(tmp) / "level1.lua"
        stdout, stderr = io.StringIO(), io.StringIO()
        with redirect_stdout(stdout), redirect_stderr(stderr):
            code = bot_adapter.main(["bot_adapter.py", str(SAMPLE_V113_LEVEL1), str(output)])
        assert code == 0, stderr.getvalue()
        assert output.read_text().endswith('print("67")\n')
        assert "LUAST_V1:MODE=source" in stdout.getvalue()


def test_v113_unknown_control_flow_is_not_guessed():
    src = "-- generated by luast v1.1.3\nlocal t = {}\nwhile true do break end\n"
    try:
        deobfuscate(src)
    except UnsupportedLuastVersion:
        return
    raise AssertionError("unsupported v1.1.3 control flow must fail closed")


def test_v113_level2_static_data_dump_is_complete_and_not_source():
    import hashlib
    from luastdeob.level2 import extract_level2_constants

    tree = parse(SAMPLE_V113_LEVEL2.read_text())
    dump = extract_level2_constants(tree)
    assert dump is not None
    assert len(dump.constants) == 1768
    assert (dump.state_count, dump.reachable_states, dump.shuffles) == (410, 407, 6)
    assert [(b.pool_index, b.encoded_length, len(b.decoded)) for b in dump.blobs] == [
        (1247, 7650, 6120), (64, 2040, 1632), (375, 1020, 814),
    ]
    assert len(dump.layout.records) == 408
    assert len(dump.layout.instructions) == 408
    assert len(dump.layout.dependency_links) == 407
    assert dump.layout.shuffle_instructions == 407
    assert dump.layout.terminal_instruction == 204
    assert dump.layout.instructions[204].opcode == 3
    assert dump.layout.instructions[204].value == 0
    assert [hashlib.sha256(b.decoded).hexdigest() for b in dump.blobs] == [
        "9bf507aac58bf147ce2061a7864a13be7dd8232d704558b1ab6efb2d5c01dedd",
        "1c9cb90049588faa3e57349e1b9f090227a765f146b0aa3d0c48ab80eadb99fd",
        "a85c36c116d3d18187378e372c44ed367da66aabee650697efec0efc317bb7b4",
    ]
    text = dump.render_lua()
    assert "source_recovered = false" in text
    assert "recovery_blocker" in text
    parse(text)

    # The pipeline advertises the artifact honestly and keeps source recovery incomplete.
    output, report = deobfuscate(SAMPLE_V113_LEVEL2.read_text())
    assert report.static_recovery == "v1.1.3-level2-static-data-only"
    assert report.output_kind == "static-data"
    assert any("not source" in warning.lower() for warning in report.warnings)
    assert "source_recovered = false" in output
    assert "constants = {" in output
    assert 'value = "leaderstats"' in output
    assert 'print("67")' not in output
    parse(output)


def test_level2_readable_pool_omits_opaque_values_and_never_invents_code():
    from luastdeob import ast_nodes as A
    from luastdeob.level2 import DecodedBlob, Level2Dump
    from luastdeob.values import Builtin, UNKNOWN

    values = {1: Builtin("print"), 2: 67, 3: b'hello "world"',
              4: b"\x00secret", 5: b"encoded", 6: UNKNOWN,
              7: b"A" * 257, 8: True}
    dump = Level2Dump(values, (DecodedBlob(5, 7, b""),), 0, 0, 0, None)
    result = dump.render_readable_constants()
    assert 'kind = "builtin-reference", value = "print"' in result
    assert 'kind = "number", value = 67' in result
    assert r'hello \"world\"' in result
    assert 'omitted_entries = 4' in result
    assert 'secret' not in result and 'encoded' not in result
    assert 'print("67")' not in result
    tree = parse(result)
    assert not any(isinstance(n, (A.Call, A.MethodCall)) for n in A.walk(tree))


def test_v113_level2_bot_adapter_refuses_constants_and_removes_stale_output():
    import bot_adapter

    with tempfile.TemporaryDirectory() as tmp:
        output = Path(tmp) / "level2.lua"
        output.write_text("stale output")
        stdout, stderr = io.StringIO(), io.StringIO()
        with redirect_stdout(stdout), redirect_stderr(stderr):
            code = bot_adapter.main(["bot_adapter.py", str(SAMPLE_V113_LEVEL2), str(output)])
        assert code == 3
        assert "LUAST_V1:ERROR=PARTIAL" in stderr.getvalue()
        assert "LUAST_V1:ERROR=PARTIAL;REASON=LEVEL2" in stderr.getvalue()
        assert not output.exists()
        assert "LUAST_V1:MODE=source" not in stdout.getvalue()


def test_v113_level2_source_only_does_not_render_constants():
    from unittest.mock import patch
    from luastdeob.level2 import Level2Dump
    with patch.object(Level2Dump, "render_readable_constants", side_effect=AssertionError("must not render")):
        output, report = deobfuscate(SAMPLE_V113_LEVEL2.read_text(), emit_static_data=False)
    assert output == ""
    assert report.output_kind == "static-data"
    assert report.static_recovery == "v1.1.3-level2-static-data-only"


def test_v113_level2_unsupported_input_writes_no_output():
    import bot_adapter

    with tempfile.TemporaryDirectory() as tmp:
        input_path = Path(tmp) / "unsupported.lua"
        output_path = Path(tmp) / "unsupported.out.lua"
        input_path.write_text("-- generated by luast v1.1.3\nlocal t = {}\nwhile true do break end\n")
        stdout, stderr = io.StringIO(), io.StringIO()
        with redirect_stdout(stdout), redirect_stderr(stderr):
            code = bot_adapter.main(["bot_adapter.py", str(input_path), str(output_path)])
        assert code != 0
        assert not output_path.exists()
        assert "LUAST_V1:ERROR=PARTIAL" in stderr.getvalue()


def test_output_is_valid_lua_and_matches_original():
    original = (
        'local msg = "Hello from luast"\n'
        "local n = 3\n"
        "for i = 1, n do\n"
        "    print(i, msg)\n"
        "end\n"
    )
    text, _ = deobfuscate(SAMPLE.read_text())
    parse(text)                       # must still be syntactically valid
    try:
        import lupa  # noqa: F401
    except ImportError:
        return
    assert run_lua(text) == run_lua(original)


def test_keep_dead_preserves_more():
    lean, _ = deobfuscate(SAMPLE.read_text())
    fat, _ = deobfuscate(SAMPLE.read_text(), keep_dead=True)
    assert len(fat) > len(lean)
    assert "bit32" in fat and "bit32" not in lean


def test_raw_mode_still_parses():
    text, _ = deobfuscate(SAMPLE.read_text(), do_polish=False)
    parse(text)
    assert "Hello from luast" in text


def test_rejects_non_luast_input():
    try:
        deobfuscate("local x = 1\nprint(x)\n")
    except RuntimeError as exc:
        assert "luast" in str(exc) or "dispatcher" in str(exc)
    else:
        raise AssertionError("should have refused a non-luast script")


if __name__ == "__main__":
    fails = 0
    for name, fn in sorted(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print(f"  PASS  {name}")
            except Exception as exc:
                fails += 1
                print(f"  FAIL  {name}: {type(exc).__name__}: {exc}")
    print("\nall green" if not fails else f"\n{fails} failing test(s)")
    raise SystemExit(1 if fails else 0)
