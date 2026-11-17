using deobfuscator.Chunk;

namespace deobfuscator.Lift;

/// <summary>
/// Lua 5.1 RK operands can encode only the first 256 constants, while the VM
/// can use a larger constant pool. Reorder the pool and remap *all* constant
/// references without inserting instructions or changing control flow. If more
/// than 256 distinct constants are used by RK operands, fail closed instead.
/// </summary>
public static class RkConstantRemapper
{
    public static void Remap(LiftedProto proto)
    {
        static bool UsesB(int op) => op is LuaOp.SetTable or >= LuaOp.Add and <= LuaOp.Pow
            or LuaOp.Eq or LuaOp.Lt or LuaOp.Le;
        static bool UsesC(int op) => op is LuaOp.GetTable or LuaOp.Self or LuaOp.SetTable
            or >= LuaOp.Add and <= LuaOp.Pow or LuaOp.Eq or LuaOp.Lt or LuaOp.Le;
        var used = new List<int>();
        var seen = new HashSet<int>();
        bool needsRemap = false;
        void Collect(int rk)
        {
            if (rk < 256) return;
            var index = rk - 256;
            if (index >= proto.Constants.Count)
                throw new InvalidDataException($"RK constant index {index} is out of range.");
            if (seen.Add(index)) used.Add(index);
            if (index >= 256) needsRemap = true;
        }
        foreach (var ins in proto.Code)
        {
            if (UsesB(ins.Op)) Collect(ins.B);
            if (UsesC(ins.Op)) Collect(ins.C);
        }
        if (!needsRemap) return;
        if (used.Count > 256)
            throw new InvalidDataException("More than 256 distinct RK constants require unsupported scratch-register lowering.");
        var order = used.Concat(Enumerable.Range(0, proto.Constants.Count).Where(i => !seen.Contains(i))).ToArray();
        var remap = new int[order.Length];
        for (var i = 0; i < order.Length; i++) remap[order[i]] = i;
        foreach (var ins in proto.Code)
        {
            if (ins.Op is LuaOp.LoadK or LuaOp.GetGlobal or LuaOp.SetGlobal
                && (ins.Bx < 0 || ins.Bx >= remap.Length))
                throw new InvalidDataException($"Constant index {ins.Bx} is out of range.");
        }
        var constants = new List<Constant>(order.Length);
        foreach (var index in order) constants.Add(proto.Constants[index]);
        foreach (var ins in proto.Code)
        {
            if (UsesB(ins.Op) && ins.B >= 256) ins.B = 256 + remap[ins.B - 256];
            if (UsesC(ins.Op) && ins.C >= 256) ins.C = 256 + remap[ins.C - 256];
            if (ins.Op is LuaOp.LoadK or LuaOp.GetGlobal or LuaOp.SetGlobal) ins.Bx = remap[ins.Bx];
        }
        proto.Constants = constants;
    }
}
