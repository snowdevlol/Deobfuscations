'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { formatLuau } = require('../src/lua-formatter');
const { maskNonCode, rewriteReturnOnlyGotos } = require('../src/adapters/wearedevs-luau-compat.cjs');

test('rewrites chained WeAreDevs labels that lead directly to return into Luau', async () => {
  const source = `local function read(flag, value)
  if flag then
    return value
  else
    goto Empty
  end
  ::Empty::
  ::Fallback::
  return { message = "مرحبا" }
end
return read`;
  const rewritten = rewriteReturnOnlyGotos(source);

  assert.doesNotMatch(rewritten, /\bgoto\b|::[A-Za-z_][A-Za-z0-9_]*::/);
  assert.match(rewritten, /else\s+return \{ message = "مرحبا" \}/);
  const formatted = await formatLuau(rewritten);
  assert.doesNotMatch(formatted, /\bgoto\b|::[A-Za-z_][A-Za-z0-9_]*::/);
});

test('fails closed when a goto target is not an immediate return', () => {
  const source = `local function f()
  goto Work
  ::Work::
  local answer = 42
  return answer
end`;
  assert.equal(rewriteReturnOnlyGotos(source), source);
});

test('does not interpret goto-looking text in strings, long strings, or comments as control flow', () => {
  const source = `local text = "goto Fake ::Fake::"
local block = [=[
::LongString::
goto LongString
]=]
-- goto Commented
--[[
::CommentedLabel::
goto CommentedLabel
]]
return text, block`;
  assert.equal(rewriteReturnOnlyGotos(source), source);
});

test('rewrites only code tokens when strings/comments resemble labels', async () => {
  const source = `local lookalike = [=[
::Empty::
goto Empty
]=]
-- ::Empty::
local function f(flag)
  if flag then
    return "goto Empty ::Empty::"
  else
    goto Empty
  end
  ::Empty::
  return {}
end
return lookalike, f`;
  const rewritten = rewriteReturnOnlyGotos(source);
  assert.match(rewritten, /\[=\[\n::Empty::\ngoto Empty\n\]=\]/);
  assert.match(rewritten, /-- ::Empty::/);
  const codeOnly = maskNonCode(rewritten);
  assert.doesNotMatch(codeOnly, /\bgoto\s+Empty\b/);
  assert.doesNotMatch(codeOnly, /::Empty::/);
  await formatLuau(rewritten);
});
