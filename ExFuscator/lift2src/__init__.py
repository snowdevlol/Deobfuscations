"""Conservative static readability pass for ExFuscator partial lifts.

This package never executes Lua.  It is deliberately separate from the
security-sensitive bot output path.
"""
from .pipeline import convert

__all__ = ["convert"]
