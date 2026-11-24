using System;

namespace IronBrew2Deobfuscator;

// Descriptor bits used by the original IronBrew serializer. The Edited
// library has a different instruction format and does not define this enum.
// Values follow the original IronBrew2 Bytecode Library IR/Enums.cs (MIT,
// Copyright 2019 DefCon42; see ../IRONBREW-LICENSE.txt).
[Flags]
internal enum InstructionConstantMask
{
    NK = 0,
    RA = 1,
    RB = 2,
    RC = 4
}
