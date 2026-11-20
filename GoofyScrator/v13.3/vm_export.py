#!/usr/bin/env python3
"""Static, hypothesis-dependent raw VM data export, not decompilation.

Never executes input or output. The exported second stage, constants, opcode
semantics and parent links are candidates, not proven runtime behavior. The
export contains private input data and should never be committed or logged.
"""
import argparse
import dataclasses
import json
import os
from pathlib import Path
import sys

from candidate_listing import extract_candidate_data
from constants_v13 import legacy_v11_shape
from codec_research import derive_contexts, decode_descriptor, decode_stage_transport, decode_constant_bytes
from inspect_v13 import (MAX_INPUT, MAX_VALUES, Unsupported, decode_descriptor as bootstrap_descriptor,
                         decode_transport, decode_typed_layer, inspect, inspect_vm_graph, resource_limits)
from vm_model import _BINARY, _UNARY, Expr, ExpressionModel
from vm_statements import VERIFIED_FUSED_HANDLERS, StatementModel, Stmt

MAX_OUTPUT = 16 * 1024 * 1024
MAX_WALK = MAX_VALUES * 40

# These are compiler roles, not Lua bytecode opcodes. Some nodes are containers
# and some opcodes have specialized handlers or multiple semantic effects.
ROLES = {
    'J': 'constant expression', 't': 'register or captured-cell read',
    'sk': 'register or captured-cell assignment target', 'ij': 'closure expression',
    'bw': 'vararg expression', 'wC': 'environment lookup expression',
    'Bp': 'table index expression', 'Ro': 'table index assignment target',
    'KX': 'environment assignment target', 'aL': 'function call expression',
    'w': 'method call expression', 'mc': 'conditional expression',
    'PZ': 'table constructor expression', 'Pz': 'keyed table field',
    'xh': 'force single expression value', 'LF': 'initializing assignment',
    'zE': 'assignment', 'Ed': 'initialize then assign', 'nm': 'expression statement',
    'cm': 'fused handler; see fused_handlers', 'aC': 'cached assignment setup',
    'QU': 'cached assignment', 'dU': 'unconditional control transfer',
    'op': 'conditional branch', 'ng': 'return', 'ST': 'tail return',
    'IA': 'numeric loop initialization', 'rS': 'numeric loop check',
    'xi': 'numeric loop advance', 'Yd': 'generic loop initialization',
    'fu': 'generic loop check',
}
ROLES.update({name: 'binary operation ' + operator for name, operator in _BINARY.items()})
ROLES.update({name: 'unary operation ' + operator for name, operator in _UNARY.items()})


def raw_value(value, depth=0, budget=None):
    """Typed map encoding retains Lua's distinction between bytes/int keys."""
    if budget is None:
        budget = [0]
    budget[0] += 1
    if budget[0] > MAX_VALUES * 10 or depth > 80:
        raise Unsupported('raw export structure limit exceeded')
    if value is None or type(value) in (bool, int):
        return value
    if isinstance(value, bytes):
        return {'$bytes_hex': value.hex()}
    if isinstance(value, (list, tuple)):
        return [raw_value(x, depth + 1, budget) for x in value]
    if isinstance(value, dict):
        def order(key):
            if type(key) is int:
                return (0, key)
            if isinstance(key, bytes):
                return (1, key)
            raise Unsupported('unsupported raw map key')
        entries = []
        for key in sorted(value, key=order):
            encoded_key = {'integer': key} if type(key) is int else {'bytes_hex': key.hex()}
            entries.append([encoded_key, raw_value(value[key], depth + 1, budget)])
        return {'$map': entries}
    raise Unsupported('unsupported raw value')


def flatten(root, constant_opcode):
    result, byte_constants = [], {}
    for item in root[b'B']:
        if isinstance(item, list):
            result.extend(item)
        elif isinstance(item, bytes):
            result.append(constant_opcode)
            byte_constants[len(result)] = item
        elif type(item) is int:
            result.append(item)
        else:
            raise Unsupported('unsupported slot data')
        if len(result) > MAX_VALUES:
            raise Unsupported('slot limit exceeded')
    return result, byte_constants


def ir_value(obj, depth=0):
    if depth > 128:
        raise Unsupported('IR depth limit exceeded')
    if isinstance(obj, (Stmt, Expr)):
        value = None if obj.kind == 'constant-lazy-bytes' else raw_value(obj.value)
        out = {'kind': obj.kind, 'value': value}
        if isinstance(obj, Stmt):
            out['expressions'] = [ir_value(v, depth + 1) for v in obj.expressions]
        out['children'] = [ir_value(v, depth + 1) for v in obj.children]
        return out
    raise Unsupported('invalid IR value')


def vm_view(root, opcode_mapping, *, constant_slots=(), ir_constants=None):
    """Expose block labels, graph edges and raw slot references without guessing."""
    counts = inspect_vm_graph(root)
    operands, metadata, transitions = root[b'M'], root[b'w'], root[b'h']
    if not isinstance(metadata, dict):
        raise Unsupported('invalid VM metadata')
    names = {code: name for name, code in opcode_mapping.items()}
    if len(names) != len(opcode_mapping) or 'J' not in opcode_mapping or 'ij' not in opcode_mapping:
        raise Unsupported('ambiguous opcode mapping')
    slots, byte_constants = flatten(root, opcode_mapping['J'])
    ir_model = None
    if ir_constants is not None:
        ir_model = StatementModel(ExpressionModel(slots, operands, metadata, opcode_mapping, ir_constants), verified_fused=True)
    constants = set(constant_slots) | set(byte_constants)
    slot_view = []
    for idx, opcode in enumerate(slots, 1):
        slot_view.append({'slot': idx, 'opcode_candidate': opcode,
                          'compiler_symbol_candidate': names.get(opcode),
                          'operand_slot_refs': raw_value(operands.get(idx, [])),
                          'metadata': raw_value(metadata.get(idx)),
                          'constant_record_slot': idx if idx in constants else None,
                          'raw_constant_descriptor_hex': byte_constants[idx].hex() if idx in byte_constants else None})
    protos = root[b's']
    parent_candidates = {pid: set() for pid in protos}
    results, work = [], 0
    for pid, proto in sorted(protos.items()):
        blocks = proto[b'G']
        links, block_records, refs, registers = set(), [], set(), set()
        def trace(nodes):
            nonlocal work
            todo, seen, local_refs, local_links = list(nodes), set(), set(), set()
            while todo:
                slot = todo.pop()
                if type(slot) is not int or not 1 <= slot <= len(slots):
                    raise Unsupported('invalid slot reference')
                if slot in seen:
                    continue
                seen.add(slot)
                work += 1
                if work > MAX_WALK:
                    raise Unsupported('VM reference walk limit exceeded')
                op = slots[slot - 1]
                meta = metadata.get(slot)
                if op == opcode_mapping['ij']:
                    if (isinstance(meta, list) and len(meta) == 1 and type(meta[0]) is int
                            and meta[0] in protos and operands.get(slot, []) == []):
                        links.add(meta[0])
                        local_links.add(meta[0])
                if names.get(op) in ('t', 'sk') and isinstance(meta, list) and len(meta) == 2:
                    if type(meta[0]) is int and meta[1] == 0:
                        registers.add(meta[0])
                if slot in constants:
                    refs.add(slot)
                    local_refs.add(slot)
                children = operands.get(slot, [])
                if not isinstance(children, list) or len(todo) + len(children) > MAX_VALUES * 4:
                    raise Unsupported('invalid VM operand graph')
                todo.extend(children)
            return sorted(local_refs), sorted(local_links)
        for pc, block in sorted(blocks.items()):
            node, mode, direct, fourth = block
            successors = [direct] if mode == 27 else transitions[node]
            block_constants, block_children = trace([node])
            ir = None
            if ir_model is not None:
                try:
                    ir = {'status': 'candidate', 'statement': ir_value(ir_model.statement(node))}
                except Unsupported:
                    ir = {'status': 'unmodeled', 'reason': 'unsupported or unresolved statement or expression'}
            block_records.append({'pc_label': pc, 'instruction_slot': node,
                                  'opcode_candidate': slots[node - 1],
                                  'compiler_symbol_candidate': names.get(slots[node - 1]),
                                  'operand_slot_refs': raw_value(operands.get(node, [])),
                                  'metadata': raw_value(metadata.get(node)),
                                  'referenced_constant_slots_candidate': block_constants,
                                  'closure_prototypes_candidate': block_children,
                                  'statement_ir_candidate': ir,
                                  'block_mode': mode, 'raw_block': block,
                                  'successor_labels_raw': successors})
        for child in links:
            parent_candidates[child].add(pid)
        results.append({'prototype_id': pid, 'entry_pc_label': proto[b'n'],
                        'parameter_slots': raw_value(proto.get(b'X')),
                        'parameter_count': len(proto[b'X']) if isinstance(proto.get(b'X'), list) else None,
                        'vararg_candidate': proto.get(b'j') == 1 if type(proto.get(b'j')) is int and proto.get(b'j') in (0, 1) else None,
                        'argument_mode_raw': raw_value(proto.get(b'j')),
                        'upvalue_cell_ids': raw_value(proto.get(b'p')),
                        'upvalue_count': len(proto[b'p']) if isinstance(proto.get(b'p'), list) else None,
                        'parameter_cell_map_raw': raw_value(proto.get(b'J')),
                        'register_count': None, 'register_capacity_hint_raw': raw_value(proto.get(b'P')),
                        'register_ids_observed_candidate': sorted(registers),
                        'referenced_constant_slots_candidate': sorted(refs),
                        'child_prototypes_candidate': sorted(links),
                        'blocks_sorted_by_label_not_execution_order': block_records})
    for item in results:
        item['parent_prototypes_candidate'] = sorted(parent_candidates[item['prototype_id']])
    return {'entry_prototype_id': root[b'v'], 'counts': counts, 'slots': slot_view,
            'prototypes': results, 'raw_root': raw_value(root)}


def bootstrap_candidate_constants(details):
    """Keep decoder tags and raw bytes; never equate unknown tags to nil."""
    _, entries = flatten(details['bootstrap_root'], details['opcode_mapping']['J'])
    output = []
    for slot, item in sorted(entries.items()):
        if not item:
            raise Unsupported('empty bootstrap descriptor')
        marker = item[0]
        record = {'slot': slot, 'marker': marker, 'raw_descriptor_hex': item.hex(),
                  'proven_runtime_value': False}
        if marker == 3:
            record.update({'candidate_type': 'literal-string', 'candidate_value_hex': item[1:].hex(),
                           'tag': None, 'descriptor': None})
        elif marker in (1, 2):
            seed, length, start = bootstrap_descriptor(item[1:], slot, details['byte_map'], details['prefix1'])
            tag, candidate = decode_typed_layer(details['encoded'], details['alphabet1'], details['byte_map'], seed, length, start)
            record.update({'descriptor': {'seed': seed, 'length': length, 'start': start}, 'tag': tag,
                           'transport_bytes_hex': decode_transport(details['encoded'], details['alphabet1'], length, start).hex(),
                           'candidate_type': {53:'string', 25:'number', 239:'boolean'}.get(tag, 'unknown-tag'),
                           'candidate_value_hex': candidate.hex()})
        else:
            raise Unsupported('unsupported bootstrap constant marker')
        output.append(record)
    return output


def stage1_candidate_constants(root, details):
    """Best-effort unverified descriptors; preserve raw failures explicitly."""
    mapping = details['opcode_mapping']
    slots, strings = flatten(root, mapping['J'])
    contexts = derive_contexts(slots, root[b'M'], {mapping['J'], mapping['h'], mapping['z']})
    result, work = [], 0
    for slot, item in sorted(strings.items()):
        record = {'slot': slot, 'raw_descriptor_hex': item.hex(), 'proven_runtime_value': False,
                  'status': 'unresolved', 'candidate_type': None, 'candidate_value_hex': None}
        try:
            if not item or item[0] not in (1, 2) or slot not in contexts:
                raise Unsupported('unsupported stage-1 descriptor')
            descriptor = decode_descriptor(item[1:], slot, contexts[slot], details['seed_words'],
                                           details['byte_map'], details['prefix2'])
            work += descriptor['length'] + len(item)
            if work > 2_000_000:
                raise Unsupported('stage-1 decoding work limit exceeded')
            transport = decode_stage_transport(details['encoded'], details['alphabet2'],
                                               descriptor['start'], descriptor['length'])
            record.update({'descriptor': descriptor, 'context': contexts[slot], 'marker': item[0],
                           'transport_bytes_hex': transport.hex()})
            if descriptor['mode'] == 0:
                plain = decode_constant_bytes(transport, details['byte_map'], descriptor['seed'], descriptor['codec'])
                if not plain:
                    raise Unsupported('empty candidate')
                tag = plain[-1]
                record.update({'status': 'candidate', 'tag': tag,
                               'candidate_type': {69:'string', 119:'number', 133:'boolean'}.get(tag, 'unknown-tag'),
                               'candidate_value_hex': plain[:-1].hex(), 'candidate_value_utf8': None})
                try:
                    record['candidate_value_utf8'] = plain[:-1].decode('utf-8')
                except UnicodeDecodeError:
                    pass
            else:
                record['status'] = 'unresolved-mode-' + str(descriptor['mode'])
        except Unsupported as exc:
            if str(exc) == 'stage-1 decoding work limit exceeded':
                raise
            record['reason'] = 'descriptor or transport did not match the candidate schema'
        result.append(record)
    return result


def export_document(text):
    root, model, records, details = extract_candidate_data(text, include_details=True)
    maps = details['opcode_mapping']
    decoded_constants = []
    for slot, (kind, tag, value) in sorted(records.items()):
        detail = details['descriptors'][slot]
        derivation = {'descriptor': detail['descriptor'], 'context': detail['context'],
                      'marker': detail['marker'], 'descriptor_ciphertext_hex': detail['descriptor_ciphertext'].hex(),
                      'transport_bytes_hex': detail['transport_bytes'].hex()}
        if 'candidate_plain_tagged_bytes' in detail:
            derivation['candidate_plain_tagged_bytes_hex'] = detail['candidate_plain_tagged_bytes'].hex()
        entry = {'slot': slot, 'candidate_type': kind, 'tag': tag,
                 'candidate_value_hex': value.hex() if kind != 'unresolved-lazy' else None,
                 'candidate_value_utf8': None, 'proven_runtime_value': False,
                 'derivation': derivation}
        if kind != 'unresolved-lazy':
            try:
                entry['candidate_value_utf8'] = value.decode('utf-8')
            except UnicodeDecodeError:
                pass
        else:
            lazy = details['descriptors'][slot]['candidate_lazy_bytes']
            entry['candidate_lazy_result'] = {'bytes_hex': lazy.hex(), 'length': len(lazy),
                'is_permutation_of_0_to_255': len(lazy) == 256 and len(set(lazy)) == 256,
                'assumed_key_words': [59010, 38580, 46771, 7734],
                'warning': 'Key words and runtime binding are unverified; this is not a proven runtime value.'}
        decoded_constants.append(entry)
    names = [{'opcode': code, 'compiler_symbol': name, 'role_candidate': ROLES.get(name, 'unknown / custom'),
              'lua_bytecode_equivalent': None} for name, code in sorted(maps.items(), key=lambda x: x[1])]
    bootstrap_constants = details['bootstrap_constants']
    roots = details['stage_roots']
    if not isinstance(roots, list) or len(roots) != 2:
        raise Unsupported('unsupported stage root layout')
    stage1_constants = stage1_candidate_constants(roots[1], details)
    bootstrap_records = bootstrap_candidate_constants(details)
    safe_stage0 = {slot: (kind, value) for slot, (kind, _, value) in records.items()
                   if kind in ('string', 'number', 'boolean')}
    safe_stage0.update({slot: ('lazy-bytes', b'') for slot, (kind, _, _) in records.items()
                        if kind == 'unresolved-lazy'})
    safe_stage1 = {item['slot']: (item['candidate_type'], bytes.fromhex(item['candidate_value_hex']))
                   for item in stage1_constants if item['status'] == 'candidate'
                   and item['candidate_type'] in ('string', 'number', 'boolean')}
    safe_boot = {item['slot']: (item['candidate_type'], bytes.fromhex(item['candidate_value_hex']))
                 for item in bootstrap_records if item['marker'] == 2
                 and item['candidate_type'] in ('string', 'number', 'boolean')}
    return {
        'schema': 'goofy-v13-vm-export-v1',
        'status': 'unverified_static_candidates_not_decompiled',
        'field_guide': {
            'pc_label': 'VM block label, not a sequential Lua bytecode PC. Blocks are sorted by label only.',
            'successor_labels_raw': 'Ordered targets encoded by the VM; zero may represent exit. Actual path depends on runtime.',
            'instruction_slot': '1-based index into the VM slots graph.',
            'operand_slot_refs': 'References into slots, not Lua A/B/C/Bx/sBx operands.',
            'metadata': 'Raw w table entry. Its meaning varies by custom compiler symbol.',
            'statement_ir_candidate': 'Best-effort symbolic IR, not recovered source. Unmodeled nodes remain in raw slots and block data.',
            'opcode_candidate': 'Flattened B value or constant opcode for byte-string descriptors; slots also include non-opcode containers.',
            'compiler_symbol_candidate': 'Source-local symbol matched to numeric opcode; role is conditional on compiler fingerprint.',
            'constant_record_slot': 'Slot of a raw constant descriptor within this VM; each VM has its corresponding candidate-constants list.',
            'child_prototypes_candidate': 'Syntactic closure references in transitive slot graph, including potentially unreachable/container nodes; not a proved lexical tree.',
            'register_count': 'Unknown; registers are sparse keyed tables. A raw capacity hint, if present, is not assumed to be a count.',
            'raw_root': 'Lossless decoded data model: $map contains typed integer or bytes_hex keys; bytes values use $bytes_hex.',
            'serialized_hex': 'Original decoded K-serialization bytes, preserving serialized tags and ordering.',
            'candidate_value_hex': 'Bytes after hypothesized data transforms, not necessarily plaintext or the final runtime value.',
        },
        'limitations': [
            'No linear runtime order, A/B/C/Bx/sBx, standard Lua opcode equivalence or proven register count can be inferred for this graph-based custom VM.',
            'Candidate parent and child references are not proven nesting and may include false positives or unreachable slots.',
            'The bootstrap-to-stage transform, literals, environment functions and lazy key words are unverified hypotheses.',
            'Bootstrap and stage-1 candidates use unverified shared decoder assumptions; unresolved records retain their raw bytes.',
            'Candidate bytes_hex may be binary strings, ciphertext, or decoys; no further decryption is claimed.',
            'No Lua input, embedded function, output or Roblox runtime was executed.',
        ],
        'opcode_map': names,
        'fused_handlers': {str(k): list(v) for k, v in sorted(VERIFIED_FUSED_HANDLERS.items())},
        'vm_stages': {
            'bootstrap': {'serialized_hex': details['bootstrap_bytes'].hex(),
                'vm': vm_view(details['bootstrap_root'], maps, constant_slots=bootstrap_constants, ir_constants=safe_boot)},
            'stage_0_candidate': {'vm': vm_view(root, maps, constant_slots=records, ir_constants=safe_stage0)},
            'stage_1_candidate': {'vm': vm_view(roots[1], maps, ir_constants=safe_stage1)},
            'two_root_serialized_hex': details['stage_bytes'].hex(),
        },
        'constants_stage_0_candidate': decoded_constants,
        'constants_stage_1_candidate': stage1_constants,
        'constants_bootstrap_candidate': bootstrap_records,
        'decoder_research': {
            'warning': 'All stage-2 transform/key bindings and outputs are experimental candidates.',
            'source_encoded_bytes_hex': details['encoded'].hex(),
            'byte_map_hex': details['byte_map'].hex(),
            'bootstrap_alphabet_hex': details['alphabet1'].hex(),
            'stage_alphabet_hex': details['alphabet2'].hex(),
            'bootstrap_prefix_hex': details['prefix1'].hex(), 'stage_prefix_hex': details['prefix2'].hex(),
            'bootstrap_arguments': details['bootstrap_arguments'],
            'stage_transport': {'start': details['stage_transport']['start'], 'length': details['stage_transport']['length'],
                                'decoded_bytes_hex': details['stage_transport']['decoded'].hex()},
            'bootstrap_stream_transform_candidate': dataclasses.asdict(details['transform']),
            'bootstrap_stream_final_state_candidate': details['final_state'],
            'descriptor_seed_words_candidate': details['seed_words'],
            'algorithms_source': 'GoofyScrator/v13.3/codec_research.py (decode_stage_transport, decode_bootstrap_stream, derive_contexts, decode_descriptor, decode_constant_bytes, decode_lazy_bytes)',
            'candidate_algorithms': {
                'bootstrap_transport': 'For zero-based alphabet index j, lookup=(j-6)*6%85. For each character pair at 1-based position p within the input, a=(lookup[char[p]]-(p-start)*33)%85 and b=(lookup[char[p+1]]-(p+1-start)*33)%85; v=b+a*85; add v shifted by pending bit count, add 12 bits if v%4096>3128 else 13 bits, emit low bytes while possible. For an odd final character at position last, output (accumulator+((lookup[char[last]]-(last-start)*33)%85)*2**pending_bits)%256.',
                'bootstrap_typed': 'After bootstrap_transport, for 1-based i: seed=(seed*173+seed//25+104+i*18)%65521; decoded[i]=byte_map[(((seed+seed//256)%256-input[i])*217)%256]. The type tag is decoded[(length-1)//2] using a zero-based index; remove it and retain the remaining bytes. Candidate tags: 53 string, 25 numeric bytes, 239 boolean bytes, others unknown.',
                'stage_transport': '5 base-85 characters encode up to 4 bytes little endian. Alphabet digit for zero-based alphabet index j is ((j-72)*29)%85. For each 1-based character position i within the segment subtract (i-1)*25 modulo 85, then accumulate base 85. For a group of n chars write n-1 little-endian bytes; reject values exceeding that width.',
                'bootstrap_stream': 'Start state at transform.seed. For 1-based i: state=(state*331+212+(i%251)*((i%251)+22))%65521; output[i]=byte_map[(input[i]-(state+state//256)%256)%256].',
                'context': 'For protected slot i with opcode v start context=(i*17+v*31)%65521. For each parent slot p and each 1-based operand position j referencing i, add p*131+opcode[p]*17+j*7+operand_count*13 modulo 65521.',
                'descriptor': 'words[j]=(seed_words[j]+slot*(180+j)+context*[45,117,235,226][j])%65521. For 1-based i, j=i%4, key=(words[j]+words[(j+1)%4]*20)%65521; key=(key*173+192+(i%251)*((i%251)+13))%65521; words[j]=key; v=((input[i]-key%256)*25)%256; append byte_map[v//128+(v%128)*2] after stage_prefix. Decode K data to 5 integers, adjust seed by context*197 modulo 65521, validate checksum and mode.',
                'constant_codec_1': 'For 1-based i: state=(state*277+142+(i%251)*((i%251)+13))%65521; v=(input[i]-(state+(state//16)*13+142)%256)%256; output[i]=byte_map[(v%16)*16+v//16].',
                'constant_codec_2': 'For 1-based i: state=((state+i)*463+149)%65521; v=(input[i]-state%256)%256; output[i]=byte_map[v].',
                'constant_codec_3': 'For 1-based i: state=(state*211+25+(i%251)*((i%251)+9))%65521; v=((input[i]-state%256)*179)%256; output[i]=byte_map[v//64+(v%64)*4].',
                'type_tag': 'For mode 0, last decoded byte is the candidate tag (69 string, 119 numeric bytes, 133 boolean bytes; other tags remain unknown). Remaining bytes are not necessarily plaintext or final runtime values.',
            },
            'lazy_algorithm': 'state[j]=(key_words[j]+seed*(19+j))%65521; for 1-based i, j=i%4, key=(state[j]+state[(j+1)%4]*6)%65521; key=(key*419+45+i*21)%65521; state[j]=key; v=((input[i]-(key+(key//16)*21+45)%256)*21)%256; output[i]=byte_map[v//4+(v%4)*64].',
        },
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description='Static, unverified raw VM data export, not a decompiler.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, required=True)
    parser.add_argument('--accept-unverified-candidates', action='store_true', required=True)
    parser.add_argument('--bot-probe', action='store_true', help=argparse.SUPPRESS)
    args = parser.parse_args(argv)
    created = False
    try:
        resource_limits()
        with args.input.open('rb') as source:
            raw = source.read(MAX_INPUT + 1)
        if not raw or len(raw) > MAX_INPUT:
            raise Unsupported('input size limit exceeded')
        try:
            text = raw.decode('ascii')
        except UnicodeDecodeError:
            if args.bot_probe:
                try:
                    legacy_text = raw.decode('utf-8')
                except UnicodeDecodeError:
                    raise Unsupported('unsupported input encoding') from None
                if legacy_v11_shape(legacy_text):
                    print('GOOFY_V13_UNRECOGNIZED', file=sys.stderr)
                    return 2
            raise Unsupported('non-ASCII input is unsupported') from None
        if args.bot_probe:
            try:
                inspect(text)
            except Unsupported as exc:
                if str(exc) == 'inspection time limit exceeded':
                    raise
                if legacy_v11_shape(text):
                    print('GOOFY_V13_UNRECOGNIZED', file=sys.stderr)
                    return 2
                raise Unsupported('neither supported v13 nor a legacy entry shape') from None
        document = export_document(text)
        encoder = json.JSONEncoder(ensure_ascii=True, indent=2)
        fd = os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        created = True
        with os.fdopen(fd, 'w', encoding='ascii', newline='\n') as out:
            size = 0
            for chunk in encoder.iterencode(document):
                size += len(chunk)
                if size > MAX_OUTPUT:
                    raise Unsupported('JSON output limit exceeded')
                out.write(chunk)
            out.write('\n')
        print('Wrote unverified static VM data; not decompiled source.')
        return 0
    except Exception:
        if created:
            try:
                args.output.unlink()
            except OSError:
                pass
        print('VM export failed or is unsupported.', file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
