-- Standalone diagnostic fixture for comparing Roblox Studio with Arena Env.
-- This does not run or decode a protected script, read user data, or use network.
-- Run in a Roblox Studio LocalScript and share only the printed ARENA_CURVE lines.
local function key(time, value, mode, left, right)
    local result = FloatCurveKey.new(time, value, mode)
    if left ~= nil then result.LeftTangent = left end
    if right ~= nil then result.RightTangent = right end
    return result
end
local modes = Enum.KeyInterpolationMode
local curve = Instance.new("EulerRotationCurve")
curve:X():SetKeys({key(0, -0.125, modes.Cubic, nil, 0.0625), key(4, 0.25, modes.Linear, -0.03125)})
curve:Y():SetKeys({key(0, 0.1875, modes.Linear), key(4, -0.0625, modes.Constant)})
curve:Z():SetKeys({key(0, 0.125, modes.Constant), key(4, -0.1875, modes.Linear)})
local vector = Vector3.new(1.25, -2.75, 0.875)
local orders = {Enum.RotationOrder.XYZ, Enum.RotationOrder.XZY, Enum.RotationOrder.YZX,
    Enum.RotationOrder.YXZ, Enum.RotationOrder.ZXY, Enum.RotationOrder.ZYX}
local times = {0, 1, 2, 3, 4}
for _, order in ipairs(orders) do
    curve.RotationOrder = order
    for _, time in ipairs(times) do
        local angles = curve:GetAnglesAtTime(time)
        local rotated = curve:GetRotationAtTime(time):VectorToWorldSpace(vector)
        print(string.format("ARENA_CURVE %s %d %.9g %.9g %.9g %.9g %.9g %.9g",
            order.Name, time, angles[1], angles[2], angles[3], rotated.X, rotated.Y, rotated.Z))
    end
end
curve:Destroy()
print("ARENA_CURVE complete")
