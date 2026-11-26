"""Compatibility bridge to the Python/TypeScript universal static backend."""
import asyncio
from pathlib import Path
import shutil
import sys

from obfuscators.base import Obfuscator


class Generic(Obfuscator):
    name = 'generic'
    label = 'universal static recovery'
    doc = ''

    def detect(self, source):
        return 0.01

    def deobfuscate(self, job):
        project = Path(__file__).resolve().parents[3]
        sys.path.insert(0, str(project))
        from universal.runner import run_universal
        source = job.source
        try:
            source = source.encode('latin1').decode('utf-8')
        except (UnicodeError, AttributeError):
            pass
        output, summary = asyncio.run(run_universal(source, job.args.timeout))
        try:
            job.write(job.trace_path, output.read_text(encoding='utf-8'))
            print('[*] ' + summary['status'], file=sys.stderr)
            return job.trace_path
        finally:
            shutil.rmtree(output.parent)
