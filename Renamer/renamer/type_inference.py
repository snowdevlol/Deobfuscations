"""Public type-inference facade for the bounded data-flow hints."""
from .dataflow import analyze_dataflow


def infer_types(analysis):
    analyze_dataflow(analysis)
    return analysis
