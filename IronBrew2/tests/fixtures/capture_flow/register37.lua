local function run(flag, count)
    local dummy0, dummy1, dummy2, dummy3, dummy4, dummy5, dummy6, dummy7, dummy8, dummy9, dummy10, dummy11, dummy12, dummy13, dummy14, dummy15, dummy16, dummy17, dummy18, dummy19, dummy20, dummy21, dummy22, dummy23, dummy24, dummy25, dummy26, dummy27, dummy28, dummy29, dummy30, dummy31, dummy32, dummy33, dummy34
    local x = 10
    if flag then x = 20 end
    local function get() return x end
    local function change(n) x = x + n; return x end
    local function outer()
        return function() return x end
    end
    local nested = outer()
    for i = 1, count do x = x + i end
    local ignored = change(1)
    x = x + 2
    return get(), nested(), ignored
end
print('result', run(false, count))
print('result', run(true, count))
