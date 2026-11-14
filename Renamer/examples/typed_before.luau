type Greeting<T> = { value: T }
local L0_1: string = "world"
local L1_1: Greeting<string> = { value = L0_1 }
local function L2_1<T>(arg: T): T
    return arg
end
print(`hello {L0_1}`, L2_1(L1_1.value))
