-- PARTIAL, UNVERIFIED CODE CANDIDATE
local function candidate_entry(__herc_vm_tostring, __herc_vm_type, __herc_vm_format, __herc_vm_select, __herc_vm_unpack)
    return function()
        local Reg1, Reg2, Reg3, Reg4, Reg5, Reg6
        local __herc_open = {}
        local __herc_pc = 0
        while true do
            if __herc_pc == 0 then
                Reg1 = 0
                Reg2 = print
                __herc_pc = 4
            elseif __herc_pc == 4 then
                Reg3 = 3.0
                if (Reg1 < Reg3) then
                    __herc_pc = 8
                else
                    __herc_pc = 20
                end
            elseif __herc_pc == 8 then
                Reg3 = Reg2
                Reg4 = "count"
                Reg5 = Reg1
                Reg3(Reg4, Reg5)
                Reg1 = (Reg1 + 1.0)
                __herc_pc = 4
            elseif __herc_pc == 20 then
                Reg3 = workspace
                Reg4 = Reg3
                Reg3 = Reg3.GetChildren
                Reg3 = Reg3(Reg4)
                Reg4 = {}
                Reg5 = nil
                Reg6 = nil
                Reg4, Reg5, Reg6 = pairs(Reg3)
                __herc_pc = 40
            elseif __herc_pc == 40 then
                Reg1, Reg2 = Reg4(Reg5, Reg6)
                if Reg1 ~= nil then
                    Reg6 = Reg1
                    __herc_pc = 44
                else
                    __herc_pc = 60
                end
            elseif __herc_pc == 44 then
                Reg3 = Reg2.Name
                Reg4 = "Part"
                if (Reg3 == Reg4) then
                    __herc_pc = 52
                else
                    __herc_pc = 40
                end
            elseif __herc_pc == 52 then
                Reg3 = Reg2.Destroy
                Reg3(Reg2)
                __herc_pc = 40
            elseif __herc_pc == 60 then
                return
            else
                error("invalid Hercules control-flow target")
            end
        end
    end
end
