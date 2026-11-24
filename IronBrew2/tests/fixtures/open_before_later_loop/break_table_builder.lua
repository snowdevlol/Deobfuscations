local function run(flag)
    local t = {}
    for i = 1, count do
        if flag then t[1] = i; break end
    end
    return t[1]
end
print('break', run(false), run(true))
