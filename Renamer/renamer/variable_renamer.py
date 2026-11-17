"""High-level safe renaming pipeline."""
from dataclasses import dataclass
from .cleanup import cleanup_unused_empty_locals
from .collision_handler import choose_renames
from .scope_analyzer import analyze
from .semantic_engine import assign_semantic_names
from .source_writer import apply_renames
from .type_inference import infer_types
from .validation import validate_source, validate_transformation


@dataclass
class RenameResult:
    source: str
    analysis: object
    renames: dict[int, str]
    cleanup_count: int = 0
    warnings: list[str] | None = None
    validated: bool = True
    validation_errors: list[str] | None = None


def rename_source(source: str, *, preserve_names: bool = False,
                  rename_registers: bool = True, rename_all: bool = False,
                  cleanup: bool = False) -> RenameResult:
    input_report = validate_source(source)
    if not input_report.valid:
        return RenameResult(source, None, {}, warnings=input_report.errors,
                            validated=False, validation_errors=input_report.errors)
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
    report = validate_transformation(source, transformed, len(renames) if not cleanup_count else 0)
    if report.valid and renames:
        # Cleanup has its own earlier validation; compare renames against the
        # cleaned source so the identifier-only invariant remains meaningful.
        report = validate_transformation(working_source, transformed, len(renames), renames=renames)
    if not report.valid:
        rollback_warnings = warning_list + ["transformation rolled back: " + error for error in report.errors]
        return RenameResult(source, analysis, {}, cleanup_count, rollback_warnings,
                            validated=False, validation_errors=report.errors)
    warning_list.extend(report.warnings)
    return RenameResult(transformed, analysis, renames, cleanup_count, warning_list,
                        validated=True, validation_errors=[])
