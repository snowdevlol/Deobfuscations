"""Known-input lazy-string material derivation for one observed v1.1.3 shape.

This is not an extractor or a VM: callers must supply every input separately.
It never executes a script, tries key guesses, validates provenance, proves
reachability, or declares a recovered program. See key_validation.py for the
separate, partial comparison against caller-asserted independent evidence.
"""
from __future__ import annotations

from dataclasses import dataclass

from .crypto import MixSpec
from .level2_cipher import _u32, decode_key_word, derive_seed_word


@dataclass(frozen=True)
class KnownMaterial:
    """Externally supplied values for the observed word/shuffle/seed sequence.

    `key_slots` use one-based indices into the *shuffled* eight-word table.
    All of the numbers, the hash operations and the control-flow state must be
    independently established by the caller; the API does not obtain them.
    """
    left: int
    right: int
    seed_words: tuple[int, int]
    base_words: tuple[int, int, int, int]
    shuffle_key_words: tuple[int, int]
    shuffle_seeds: tuple[int, int, int, int, int, int, int]
    shuffle_table: tuple[int, int, int, int, int, int, int, int]
    key_slots: tuple[int, int, int, int]
    state: int
    mix_ops: tuple[tuple[str, int], ...]


def _word_tuple(value, size: int, name: str) -> tuple[int, ...]:
    if not isinstance(value, tuple) or len(value) != size:
        raise ValueError(f"{name} must contain exactly {size} words")
    return tuple(_u32(item) for item in value)


def derive_lazy_material(material: KnownMaterial) -> tuple[tuple[int, ...], int]:
    """Return four candidate key words and seed mix for the recognized shape.

    The arithmetic and Fisher-Yates permutation match the wrapper formulas;
    providing plausible inputs does not make those inputs, or the output, a
    proven VM key. No sample data is embedded in the function.
    """
    if not isinstance(material, KnownMaterial):
        raise ValueError("expected known material")
    left, right, state = map(_u32, (material.left, material.right, material.state))
    seeds = _word_tuple(material.seed_words, 2, "seed_words")
    bases = _word_tuple(material.base_words, 4, "base_words")
    shuffle_keys = _word_tuple(material.shuffle_key_words, 2, "shuffle_key_words")
    shuffle_seeds = _word_tuple(material.shuffle_seeds, 7, "shuffle_seeds")
    table = _word_tuple(material.shuffle_table, 8, "shuffle_table")
    slots = material.key_slots
    if (not isinstance(slots, tuple) or len(slots) != 4 or
            any(isinstance(slot, bool) or not isinstance(slot, int) or not 1 <= slot <= 8 for slot in slots)):
        raise ValueError("key_slots must contain four one-based indices in 1..8")
    ops = material.mix_ops
    if not isinstance(ops, tuple) or not 1 <= len(ops) <= 64:
        raise ValueError("mix_ops must be a nonempty bounded tuple")
    for op in ops:
        if not isinstance(op, tuple) or len(op) != 2:
            raise ValueError("invalid mix operation")
        kind, arg = op
        if (not isinstance(kind, str) or isinstance(arg, bool) or not isinstance(arg, int)
                or (kind == "add" and not 0 <= arg <= 0xffffffff)
                or (kind in ("xorshr", "xorshl") and not 1 <= arg <= 31)
                or (kind == "rotl" and not 0 <= arg <= 31)
                or kind not in ("add", "xorshr", "xorshl", "rotl")):
            raise ValueError("invalid mix operation")
    seed_left, seed_right = (decode_key_word(left, right, word) for word in seeds)
    decoded_bases = [decode_key_word(left, right, word) for word in bases]
    shuffle_left, shuffle_right = (decode_key_word(left, right, word) for word in shuffle_keys)

    # Wrapper shuffles [1..8], then selects table[permutation[slot]], not the
    # table values directly. Lua indices are converted only at the boundary.
    permutation = list(range(8))
    for i, encrypted_seed in enumerate(shuffle_seeds):
        tail = 7 - i
        other = decode_key_word(shuffle_left, shuffle_right, encrypted_seed) % (tail + 1)
        permutation[tail], permutation[other] = permutation[other], permutation[tail]
    keys = tuple((base + table[permutation[slot - 1]]) & 0xffffffff
                 for base, slot in zip(decoded_bases, slots))
    seed = MixSpec(list(ops))(derive_seed_word(seed_left, seed_right, state))
    return keys, seed
