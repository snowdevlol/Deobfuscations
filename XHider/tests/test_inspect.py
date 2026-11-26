# SPDX-License-Identifier: MIT
import base64
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import inspect_xhider as xh


class StaticInspection(unittest.TestCase):
    @unittest.skipUnless(os.environ.get('XHIDER_UPSTREAM'), 'requires trusted pinned upstream checkout')
    def test_vendored_engine_files_match_upstream(self):
        checkout = Path(os.environ['XHIDER_UPSTREAM'])
        revision = subprocess.check_output(['git', '-C', str(checkout), 'rev-parse', 'HEAD'], text=True).strip()
        self.assertEqual(revision, 'd14f8520a8191a71f0049ea6af82da252d8a7c08')
        for name in ('Core/HandlerSemanticAnalyzer.cs', 'Core/WrapperAnalyzer.cs', 'Core/XHiderDecoder.cs',
                     'Emit/LuaSourceEmitter.cs', 'Model/XHiderModels.cs', 'XHiderDeobfuscator.csproj'):
            with self.subTest(file=name):
                original = subprocess.check_output(['git', '-C', str(checkout), 'show', revision+':xhider/src/'+name])
                current = (ROOT/'engine'/name).read_bytes()
                # Only the documented public image parser and runtime-analysis
                # extraction differ; restore those edits for byte comparison.
                if name == 'Core/XHiderDecoder.cs':
                    old = b'public static XHiderImage ParseVmImage(byte[] bytes)'
                    self.assertEqual(current.count(old), 1)
                    current = current.replace(old, b'private static XHiderImage ParseVmImage(byte[] bytes)')
                if name == 'Emit/LuaSourceEmitter.cs':
                    modified = (b'        IReadOnlyDictionary<byte, HandlerSemantic> handlers)\n    {\n'
                                b'        var functions = BuildFunctions(image);\n'
                                b'        // Never discard code or child functions based on a protection heuristic:\n'
                                b'        // they may contain external dependencies or application behavior.\n'
                                b'        var scaffold = ProtectionScaffold.Empty;')
                    upstream = (b'        IReadOnlyDictionary<byte, HandlerSemantic> handlers)\n    {\n'
                                b'        var functions = BuildFunctions(image);\n'
                                b'        var scaffold = AnalyzeProtectionScaffold(functions, image, handlers);')
                    self.assertEqual(current.count(modified), 1)
                    current = current.replace(modified, upstream)
                    inline_fix = (b'                    var expression = $"function({string.Join(", ", parameters)})\\n{indentedBody}\\n{baseIndent}end";\n'
                                  b'                    // A Lua function literal must be parenthesized when it is\n'
                                  b'                    // used directly as a callable expression.\n'
                                  b'                    var following = match.Index + match.Length;\n'
                                  b"                    return following < output[ownerIndex].Length && output[ownerIndex][following] == '('\n"
                                  b'                        ? $"({expression})" : expression;')
                    upstream_inline = b'                    return $"function({string.Join(", ", parameters)})\\n{indentedBody}\\n{baseIndent}end";'
                    self.assertEqual(current.count(inline_fix), 1)
                    current = current.replace(inline_fix, upstream_inline)
                if name == 'Core/WrapperAnalyzer.cs':
                    added = (b'        return AnalyzeRuntime(source, key, ParseHex(trimMatch.Groups["trim"].Value), decoderMatch.Groups["name"].Value);\n'
                             b'    }\n\n    // Reuse the upstream runtime/handler analysis for separately recovered\n'
                             b'    // VM images. Container metadata is irrelevant in that path.\n'
                             b'    public static WrapperAnalysis AnalyzeRuntime(string source, byte[] key, int trim, string decoderName)\n    {\n')
                    self.assertEqual(current.count(added), 1)
                    current = current.replace(added, b'')
                    current = current.replace(b'            trim,\n            decoderName,',
                                              b'            ParseHex(trimMatch.Groups["trim"].Value),\n            decoderMatch.Groups["name"].Value,')
                self.assertEqual(current, original)

    def test_ascii85_generated_cases_and_bounds(self):
        for data in (b'abcd', b'hello world!', bytes(range(256))):
            encoded = base64.a85encode(data)
            # Upstream pads the group to four bytes, then trims the remainder.
            trim = (-len(data)) % 4
            self.assertEqual(xh.base85(encoded, trim), data)
        for value, trim in ((b'', 0), (b'v', 0), (b'uuuuu', 0), (b'!!!!!', 5)):
            with self.subTest(value=value), self.assertRaises(xh.Unsupported):
                xh.base85(value, trim)

    def test_real_fibo_static_image(self):
        data = (ROOT/'tests/fixtures/fibo.lua').read_bytes()
        report = xh.inspect(data)
        self.assertEqual(hashlib.sha256(data).hexdigest(), '99464a510b3fa28406bcb8c8221c38e4437f9c240ad019a296d491a871e36c8e')
        self.assertEqual(report['classification'], 'unverified-xhider-static-inspection')
        self.assertEqual(report['referenced_entries'], 9)
        self.assertEqual(len(report['image_candidates']), 1)
        image = report['image_candidates'][0]
        self.assertEqual(image['image_sha256'], '474076fe18b58d24d1559b41da180ddcc19f8918655c19b09bd85a70a15aaec3')
        self.assertEqual(image['instruction_count'], 53)
        self.assertEqual(image['constant_candidates'][2], {'type': 'string', 'base64': 'cHJpbnQ='})
        self.assertIn('Not source recovery', report['warning'])

    def test_other_variant_and_corrupt_inputs_fail_closed(self):
        data = (ROOT/'tests/fixtures/fibo.lua').read_bytes()
        for bad in ((ROOT/'tests/fixtures/other_variant.lua').read_bytes(), b'', b'\x00',
                    data + b'XHD:', data.replace(b'XHD:', b'XHDX', 1), data[:500], b'x'*(xh.MAX_INPUT+1)):
            with self.subTest(size=len(bad)), self.assertRaises(xh.Unsupported):
                xh.inspect(bad)
        command = [sys.executable, str(ROOT/'inspect_xhider.py'), str(ROOT/'tests/fixtures/other_variant.lua')]
        result = subprocess.run(command, capture_output=True, text=True, timeout=10)
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(result.stdout)

    def test_bounded_image_parser(self):
        # One function and one string constant; no instructions.
        image = bytes.fromhex('010000 010000 010000 00000000 000000 00 03000000 616263')
        report = xh.parse_image(image)
        self.assertEqual(report['function_entries'], [1])
        self.assertEqual(report['constant_candidates'], [{'type':'string','base64':'YWJj'}])
        for bad in (image[:8], image[:-1], bytes.fromhex('000000'), bytes.fromhex('010000010000 ffffff')):
            with self.assertRaises(xh.Unsupported):
                xh.parse_image(bad)


if __name__ == '__main__':
    unittest.main()
