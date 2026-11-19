local function countPlayers(players)
  local count = 0
  for _, player in ipairs(players) do
    count += 1
  end
  return count
end

print(countPlayers({ "A", "B" }))
