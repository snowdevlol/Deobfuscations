local count = 0
local function onPlayerAdded(player)
    count = count + 1
    print("callback body", player, count)
end

game:GetService("Players").PlayerAdded:Connect(onPlayerAdded)
print("baseline", count)
