import math
from luai import LuaTable, LuaError, mk, Sym

class V3:
    def __init__(s, x=0, y=0, z=0): s.x, s.y, s.z = x, y, z
    def lget(s, k):
        if k == 'X': return s.x
        if k == 'Y': return s.y
        if k == 'Z': return s.z
        if k == 'Magnitude': return math.sqrt(s.x**2 + s.y**2 + s.z**2)
        if k == 'Unit':
            m = math.sqrt(s.x**2 + s.y**2 + s.z**2) or 1; return V3(s.x/m, s.y/m, s.z/m)
        if k == 'Dot': return lambda a, b: [a.x*b.x + a.y*b.y + a.z*b.z]
        if k == 'Cross': return lambda a, b: [V3(a.y*b.z - a.z*b.y, a.z*b.x - a.x*b.z, a.x*b.y - a.y*b.x)]
        if k == 'Lerp': return lambda a, b, t: [V3(a.x+(b.x-a.x)*t, a.y+(b.y-a.y)*t, a.z+(b.z-a.z)*t)]
        return None
    def __add__(a, b): return V3(a.x+b.x, a.y+b.y, a.z+b.z)
    def __sub__(a, b): return V3(a.x-b.x, a.y-b.y, a.z-b.z)
    def __mul__(a, b): return V3(a.x*b, a.y*b, a.z*b) if not isinstance(b, V3) else V3(a.x*b.x, a.y*b.y, a.z*b.z)
    __rmul__ = __mul__
    def __truediv__(a, b): return V3(a.x/b, a.y/b, a.z/b)
    def __neg__(a): return V3(-a.x, -a.y, -a.z)
    def __eq__(a, b): return isinstance(b, V3) and (a.x, a.y, a.z) == (b.x, b.y, b.z)
    __hash__ = object.__hash__
class V2:
    def __init__(s, x=0, y=0): s.x, s.y = x, y
    def lget(s, k):
        if k == 'X': return s.x
        if k == 'Y': return s.y
        if k == 'Magnitude': return math.sqrt(s.x**2 + s.y**2)
        if k == 'Dot': return lambda a, b: [a.x*b.x + a.y*b.y]
        if k == 'Cross': return lambda a, b: [a.x*b.y - a.y*b.x]
        return None
    def __add__(a, b): return V2(a.x+b.x, a.y+b.y)
    def __sub__(a, b): return V2(a.x-b.x, a.y-b.y)
    def __mul__(a, b): return V2(a.x*b, a.y*b) if not isinstance(b, V2) else V2(a.x*b.x, a.y*b.y)
    __rmul__ = __mul__
    __hash__ = object.__hash__
class CF:
    def __init__(s, x=0, y=0, z=0): s.p = V3(x, y, z)
    def lget(s, k):
        if k in ('X', 'Y', 'Z', 'Magnitude'): return s.p.lget(k)
        if k == 'Position': return s.p
        if k == 'p': return s.p
        if k == 'Inverse': return lambda a: [CF(-a.p.x, -a.p.y, -a.p.z)]
        if k == 'ToWorldSpace': return lambda a, b: [a * b]
        return None
    def __mul__(a, b):
        if isinstance(b, CF): return CF(a.p.x+b.p.x, a.p.y+b.p.y, a.p.z+b.p.z)
        return a.p + b
    __hash__ = object.__hash__
class Color3:
    def __init__(s, r=0, g=0, b=0): s.r, s.g, s.b = r, g, b
    def lget(s, k): return {'R': s.r, 'G': s.g, 'B': s.b}.get(k)
    __hash__ = object.__hash__
class UD2:
    def __init__(s, *a): s.a = list(a) + [0] * (4 - len(a))
    def lget(s, k): return {'X': None}.get(k)
    __hash__ = object.__hash__

def install(G):
    G.rawset('Vector3', mk({'new': lambda x=0, y=0, z=0: [V3(x, y, z)], 'zero': V3(), 'one': V3(1, 1, 1)}))
    G.rawset('Vector2', mk({'new': lambda x=0, y=0: [V2(x, y)], 'zero': V2()}))
    G.rawset('CFrame', mk({'new': lambda x=0, y=0, z=0, *r: [CF(x, y, z)], 'Angles': lambda *a: [CF()], 'identity': CF()}))
    G.rawset('Color3', mk({'new': lambda r=0, g=0, b=0: [Color3(r, g, b)], 'fromRGB': lambda r=0, g=0, b=0: [Color3(r/255, g/255, b/255)]}))
    G.rawset('UDim2', mk({'new': lambda *a: [UD2(*a)]}))
    G.rawset('Instance', mk({'new': lambda *a: [LuaTable()]}))
    G.rawset('game', LuaTable()); G.rawset('workspace', LuaTable())
    G.rawset('Enum', LuaTable())
