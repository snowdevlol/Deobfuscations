"""Bounded, independently checked experiments on a *lazy string* key candidate.

A matching string reference is not proof of a VM key, prototype, bytecode, or
program. Nothing in this module executes a Luast input or retrieves references.
"""
from __future__ import annotations

import hashlib
import hmac
from dataclasses import dataclass

from .level2_cipher import MAX_BUFFER_BYTES, decrypt_lazy_string


@dataclass(frozen=True)
class LazyStringCandidate:
    """Candidate material supplied by the caller; None means unresolved."""
    key_words: tuple[int, int, int, int] | None = None
    seed_mix: int | None = None
    trailer_skip: int | None = None
    provenance: str = ""


@dataclass(frozen=True)
class IndependentReference:
    """Caller-asserted reference to a plaintext, not extracted from a guess."""
    sha256: str
    source: str
    length: int | None = None


@dataclass(frozen=True)
class KeyCheck:
    status: str
    reason: str
    supplied: tuple[str, ...] = ()
    unresolved: tuple[str, ...] = ()
    reference_matched: bool = False
    verified_key_fields: tuple[str, ...] = ()
    # Even a reference match does not establish the VM key provenance or that
    # a candidate decodes any other string/VM payload correctly.
    vm_key_verified: bool = False
    vm_payload_validated: bool = False


def validate_lazy_candidate(ciphertext: bytes, candidate: LazyStringCandidate,
                            reference: IndependentReference | None = None) -> KeyCheck:
    """Check a candidate against a separately supplied plaintext digest.

    `source` records caller-asserted provenance; it cannot be verified here.
    A digest/length match is scoped to this one lazy string only. The plaintext
    and candidate words are never returned or logged. A missing reference is
    never substituted by a printability or output-shape heuristic.
    """
    if not isinstance(ciphertext, bytes):
        return KeyCheck("INVALID_LEVEL2_PAYLOAD", "Lazy-string ciphertext must be bytes.")
    if len(ciphertext) < 10:
        return KeyCheck("INVALID_LEVEL2_PAYLOAD", "Lazy-string ciphertext is truncated (minimum 10 bytes).")
    if len(ciphertext) > MAX_BUFFER_BYTES:
        return KeyCheck("INVALID_LEVEL2_PAYLOAD", "Lazy-string ciphertext exceeds the size limit.")
    if not isinstance(candidate, LazyStringCandidate):
        return KeyCheck("VM_KEY_VALIDATION_FAILED", "Invalid candidate record.")
    # A valid comparison must actually exercise the first encrypted block.
    # Otherwise the two-byte length field is never decrypted and a matching
    # plaintext could not provide any evidence about the candidate key.
    if (isinstance(candidate.trailer_skip, int) and not isinstance(candidate.trailer_skip, bool)
            and candidate.trailer_skip >= 0 and len(ciphertext) - candidate.trailer_skip < 16):
        return KeyCheck("INVALID_LEVEL2_PAYLOAD", "No complete encrypted block covers the lazy-string length field.")
    known = tuple(name for name, present in (
        ("key_words", candidate.key_words is not None),
        ("seed_mix", candidate.seed_mix is not None),
        ("trailer_skip", candidate.trailer_skip is not None),
    ) if present)
    unresolved = tuple(name for name in ("key_words", "seed_mix", "trailer_skip") if name not in known)
    if unresolved:
        return KeyCheck("LEVEL2_ANALYSIS_INCOMPLETE", "Candidate material is missing; no key was guessed.",
                        known, unresolved)
    if (not isinstance(candidate.provenance, str) or not candidate.provenance.strip()
            or len(candidate.provenance) > 512):
        return KeyCheck("LEVEL2_ANALYSIS_INCOMPLETE", "Candidate provenance is missing or invalid.", known)
    if reference is None:
        return KeyCheck("LEVEL2_ANALYSIS_INCOMPLETE", "An independent reference is required; decryption alone is not validation.", known)
    if (not isinstance(reference, IndependentReference) or not isinstance(reference.source, str)
            or not reference.source.strip() or len(reference.source) > 512
            or not isinstance(reference.sha256, str) or len(reference.sha256) != 64
            or any(ch not in "0123456789abcdefABCDEF" for ch in reference.sha256)
            or (reference.length is not None and
                (isinstance(reference.length, bool) or not isinstance(reference.length, int)
                 or not 0 <= reference.length <= MAX_BUFFER_BYTES))):
        return KeyCheck("VM_KEY_VALIDATION_FAILED", "Invalid independently supplied reference.", known)
    try:
        plain = decrypt_lazy_string(ciphertext, candidate.key_words, candidate.seed_mix, candidate.trailer_skip)
    except (TypeError, ValueError, OverflowError) as exc:
        return KeyCheck("VM_KEY_VALIDATION_FAILED", f"Candidate could not decode the lazy string: {exc}", known)
    digest = hashlib.sha256(plain).hexdigest()
    if (reference.length is not None and len(plain) != reference.length) or not hmac.compare_digest(
            digest, reference.sha256.lower()):
        return KeyCheck("VM_KEY_VALIDATION_FAILED", "Candidate plaintext does not match the independent reference.", known)
    return KeyCheck("PARTIAL_SUCCESS", "One lazy string matched the caller-supplied reference; reference provenance, VM keys and VM payload remain unverified.",
                    known, (), True)


def validate_derived_material(ciphertext: bytes, material, trailer_skip: int | None,
                              provenance: str, reference: IndependentReference | None = None) -> KeyCheck:
    """Evaluate supplied wrapper material against one caller-asserted reference.

    Material is neither recovered nor authenticated. This never runs untrusted
    input and never asserts that a single-string match verifies a VM key.
    """
    if reference is None:
        return KeyCheck("LEVEL2_ANALYSIS_INCOMPLETE", "An independent reference is required before deriving or decoding a candidate.")
    if material is None or trailer_skip is None or not isinstance(provenance, str) or not provenance.strip():
        return KeyCheck("LEVEL2_ANALYSIS_INCOMPLETE", "Wrapper material, trailer or provenance is unresolved.")
    from .level2_material import derive_lazy_material
    try:
        keys, seed = derive_lazy_material(material)
    except (TypeError, ValueError, OverflowError) as exc:
        return KeyCheck("VM_KEY_VALIDATION_FAILED", f"Invalid supplied wrapper material: {exc}")
    return validate_lazy_candidate(ciphertext, LazyStringCandidate(keys, seed, trailer_skip, provenance), reference)
