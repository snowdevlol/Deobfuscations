-- Assumes standard Lua 5.1 environment and unpack; behavior is unverified.
for i = 1, 3 do
    print("outer", i)
    for j = 1, 3 do
        if flag then
            break
        end
        print("inner", i, j)
    end
    print("after-inner", i)
end
print("done")
