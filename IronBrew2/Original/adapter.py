#!/usr/bin/env python3
"""Entry point for the existing Original AXOM adapter."""
import runpy
from pathlib import Path

runpy.run_path(str(Path(__file__).resolve().parent.parent / 'bot_adapter.py'), run_name='__main__')
