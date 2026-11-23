-- رسالة تجريبية
local items = {"moon", "star", "cloud"}
for index, word in ipairs(items) do
    if #word > 4 then
        print(index, word .. "!")
    else
        print(index, word)
    end
end
