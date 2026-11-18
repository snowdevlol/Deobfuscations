#!/usr/bin/env python3
"""Write a bounded static wire/CFG link inventory without executing the input."""
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deobfuscator'))
from deobfhercules.deserializer import deserialize
from deobfhercules.payload import decode_payload, find_payload
from deobfhercules.vm_trace import trace_vm


def main():
    if len(sys.argv) != 3:
        raise SystemExit('usage: trace_vm.py INPUT OUTPUT.json')
    source = Path(sys.argv[1]).read_bytes()
    payload = find_payload(source.decode('utf-8'))
    if payload is None:
        raise SystemExit('no recognized direct VM wrapper')
    raw = decode_payload(payload[2], payload[3])
    data = trace_vm(deserialize(raw))
    data['input_sha256'] = hashlib.sha256(source).hexdigest()
    data['payload_sha256'] = hashlib.sha256(raw).hexdigest()
    data['payload_bytes'] = len(raw)
    Path(sys.argv[2]).write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


if __name__ == '__main__': main()
