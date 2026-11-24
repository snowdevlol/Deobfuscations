local function run(flag, count)
    local x = 'base'
    local function read() return x end
    local function update(v) x = v end
    local function nested() return function() return x end end
    local later = nested()
    if flag then x = 'branch' end
    for i = 1, count do update(x .. '!') end
    return read(), later()
end
print('result', run(false, count))
print('result', run(true, count))
