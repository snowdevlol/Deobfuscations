"""High-level safe renaming pipeline."""
from dataclasses import dataclass
from .cleanup import cleanup_unused_empty_locals
from .collision_handler import choose_renames
from .scope_analyzer import analyze
from .semantic_engine import assign_semantic_names
from .source_writer import apply_renames
from .type_inference import infer_types


@dataclass
class RenameResult:
    source: str
    analysis: object
    renames: dict[int, str]
    cleanup_count: int = 0
    warnings: list[str] | None = None


def rename_source(source: str, *, preserve_names: bool = False,
                  rename_registers: bool = True, rename_all: bool = False,
                  cleanup: bool = False) -> RenameResult:
    analysis = analyze(source)
    warning_list = list(analysis.warnings)
    cleanup_count = 0
    working_source = source
    if cleanup:
        working_source, cleanup_count, extra = cleanup_unused_empty_locals(analysis)
        warning_list.extend(extra)
        if cleanup_count:
            analysis = analyze(working_source)
    infer_types(analysis)
    assign_semantic_names(analysis, rename_all=rename_all)
    renames = choose_renames(analysis, preserve_names, rename_registers, rename_all)
    transformed = apply_renames(analysis, renames)
    return RenameResult(transformed, analysis, renames, cleanup_count, warning_list)
