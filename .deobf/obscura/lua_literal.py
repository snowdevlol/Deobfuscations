import re
MAP = {'a':7,'b':8,'f':12,'n':10,'r':13,'t':9,'v':11,'\\':92,'"':34,"'":39,'\n':10}
def unescape(lit):
    out = bytearray(); i = 0; n = len(lit)
    while i < n:
        ch = lit[i]
        if ch != '\\':
            out += ch.encode('utf-8', 'surrogateescape'); i += 1; continue
        i += 1
        if i >= n: break
        c = lit[i]
        if c.isdigit():
            d = ''
            while i < n and len(d) < 3 and lit[i].isdigit():
                d += lit[i]; i += 1
            v = int(d)
            out.append(v & 0xFF if v <= 255 else 63)
        else:
            out.append(MAP.get(c, ord(c) & 0xFF)); i += 1
    return bytes(out)
