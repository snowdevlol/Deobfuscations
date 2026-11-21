"""Strip Lua comments without changing string contents or joining tokens.

Comment removal is a presentation step, not a deobfuscator. Apply it only
*after* passes that use lifter metadata in comments. Invalid lexing is rejected.
"""
from antlr4 import InputStream
from antlr4.error.ErrorListener import ErrorListener
from luaparser.parser.LuaLexer import LuaLexer


class _LexError(ErrorListener):
    def syntaxError(self, recognizer, offendingSymbol, line, column, msg, exc):
        raise ValueError(f'invalid Lua token at {line}:{column}')


def strip_comments(source, keep_prefixes=(), *, keep_contains=(), return_count=False):
    """Remove comments, retaining selected whole-line notices and string bytes.

    Non-string blank lines are collapsed to at most one. A removed block
    comment is replaced with whitespace so neighboring tokens cannot merge.
    """
    lexer = LuaLexer(InputStream(source))
    lexer.removeErrorListeners()
    lexer.addErrorListener(_LexError())
    tokens = lexer.getAllTokens()
    if ''.join(token.text for token in tokens) != source:
        raise ValueError('incomplete Lua tokenization')

    pieces = []  # (text, is_string)
    removed = 0
    i = 0
    line_start = True
    while i < len(tokens):
        token = tokens[i]
        text = token.text
        is_string = token.type in (LuaLexer.NORMALSTRING, LuaLexer.CHARSTRING, LuaLexer.LONGSTRING)
        if token.type in (LuaLexer.COMMENT, LuaLexer.LINE_COMMENT):
            if ((line_start and any(text.startswith(prefix) for prefix in keep_prefixes))
                    or any(marker in text for marker in keep_contains)):
                pieces.append((text, True))
                line_start = False
            elif line_start:
                removed += 1
                # The comment is the first non-space text on this line. Remove
                # indentation and whitespace after it; consume an empty line.
                while pieces and not pieces[-1][1] and pieces[-1][0] and all(c in ' \t\r' for c in pieces[-1][0]):
                    pieces.pop()
                i += 1
                while i < len(tokens) and tokens[i].type == LuaLexer.WS:
                    i += 1
                if i < len(tokens) and tokens[i].type == LuaLexer.NL:
                    i += 1
                continue
            else:
                removed += 1
                while pieces and not pieces[-1][1] and pieces[-1][0] and all(c in ' \t\r' for c in pieces[-1][0]):
                    pieces.pop()
                if token.type == LuaLexer.COMMENT:
                    # Newlines prevent a following preserved line comment from
                    # accidentally commenting out an earlier statement.
                    pieces.append(('\n' * text.count('\n') if '\n' in text else ' ', False))
                    line_start = text.endswith('\n')
        else:
            pieces.append((text, is_string))
            if is_string:
                line_start = False
            elif token.type == LuaLexer.NL:
                line_start = True
            elif token.type != LuaLexer.WS:
                line_start = False
        i += 1

    # Format only lines wholly outside string tokens: trimming even an empty
    # line inside a long string would change the Lua value.
    lines, fragments, protected = [], [], False
    for text, is_string in pieces:
        parts = text.split('\n')
        for index, part in enumerate(parts):
            fragments.append(part)
            protected |= is_string
            if index != len(parts) - 1:
                lines.append((''.join(fragments), protected))
                fragments, protected = [], is_string
    lines.append((''.join(fragments), protected))
    output, blank = [], True
    for line, protected in lines:
        if protected:
            output.append(line)
            blank = False
        else:
            line = line.rstrip()
            if line:
                output.append(line)
                blank = False
            elif not blank:
                output.append('')
                blank = True
    while output and output[-1] == '' and not lines[-1][1]:
        output.pop()
    result = '\n'.join(output) + '\n'
    return (result, removed) if return_count else result
