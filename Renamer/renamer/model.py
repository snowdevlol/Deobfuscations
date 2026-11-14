"""Shared data structures for the conservative Lua/Luau renamer."""
from __future__ import annotations
from dataclasses import dataclass, field
from typing import Optional


@dataclass(frozen=True)
class Token:
    kind: str
    value: str
    start: int
    end: int
    line: int


@dataclass
class Scope:
    start: int
    end: int
    parent: Optional["Scope"] = None
    children: list["Scope"] = field(default_factory=list)
    symbols: list["Symbol"] = field(default_factory=list)
    label: str = "block"

    def contains(self, offset: int) -> bool:
        return self.start <= offset <= self.end


@dataclass
class Symbol:
    original_name: str
    token: Token
    scope: Scope
    kind: str = "local"
    declaration_end: int = 0
    statement_start: int = 0
    statement_end: int = 0
    has_initializer: bool = False
    references: list[Token] = field(default_factory=list)
    initial_tokens: list[Token] = field(default_factory=list)
    assignment_tokens: list[list[Token]] = field(default_factory=list)
    assignment_value_indices: list[int] = field(default_factory=list)
    inferred_type: str = "Unknown"
    suggested_name: Optional[str] = None
    protected_by_type: bool = False
    declared_type: str = ""
    type_parameters: list[str] = field(default_factory=list)
    function_parameters: list["Symbol"] = field(default_factory=list)
    function_like: bool = False
    return_type: str = ""
    return_expressions: list[list[Token]] = field(default_factory=list)
    return_value_groups: list[list[list[Token]]] = field(default_factory=list)
    value_index: int = 0
    read_count: int = 0
    write_count: int = 0
    returned: bool = False
    captured: bool = False
    mutated_in_closure: bool = False
    update_by_one: bool = False
    operator_uses: set[str] = field(default_factory=set)
    usage_properties: set[str] = field(default_factory=set)
    semantic_confidence: str = "low"
    semantic_signals: list[str] = field(default_factory=list)
    role_hint: Optional[str] = None
    flow_conflicted: bool = False

    @property
    def use_count(self) -> int:
        return len(self.references)


@dataclass
class Analysis:
    source: str
    tokens: list[Token]
    root_scope: Scope
    symbols: list[Symbol]
    warnings: list[str] = field(default_factory=list)
    parser_errors: list[str] = field(default_factory=list)
    type_token_indices: set[int] = field(default_factory=set)
    reference_tokens: dict[int, Symbol] = field(default_factory=dict)
    type_aliases: dict[str, tuple[list[str], list[str]]] = field(default_factory=dict)

    @property
    def renamed_count(self) -> int:
        return sum(1 for s in self.symbols if s.suggested_name and s.suggested_name != s.original_name)
