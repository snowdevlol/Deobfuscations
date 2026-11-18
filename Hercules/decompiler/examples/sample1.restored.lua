-- Hercules Decompiler By Arena Devs
-- Restored from a Hercules-obfuscated script (v1.0.0)
-- anti-tamper prelude removed
--   * '__herc_ambiguous_empty' (unknown empty value) was replaced by "" - this is a guess, check it
--   * entry wrapper removed, 8 helper parameter(s) mapped to real functions

local library = loadstring(game:HttpGet("https://raw.githubusercontent.com/Moha-space/FLUENT-V2-PLUS-/refs/heads/main/Library"))()
loadstring(game:HttpGet("https://raw.githubusercontent.com/dawid-scripts/Fluent/master/Addons/SaveManager.lua"))()

local tab = library:CreateWindow({
  Title = "  ZENX HUB KEY SYSTEM",
  Search = false,
  TabWidth = 120,
  Size = UDim2.fromOffset(460, 320),
  Acrylic = true,
  MinimizeKey = Enum.KeyCode.LeftControl,
  UserInfoTitle = game.Players.LocalPlayer.DisplayName,
}):AddTab({ Title = "KEY SYSTEM" })

local input = tab:AddInput("KeyInput", { Title = "ENTER YOUR KEY", Default = "", Numeric = false })

tab:AddButton({
  Title = "CHECK KEY ",
  Callback = function()
    if input.Value == "ZenxOnTop" then
      game.StarterGui:SetCore("SendNotification", { Title = " VERIFIED", Duration = 3 })
      task.wait(1)
      loadstring(game:HttpGet("https://raw.githubusercontent.com/GLAMZORO/ZenXhub/refs/heads/main/Zenxhub.lua"))()
    else
      game.StarterGui:SetCore("SendNotification", { Title = "INVALID KEY" })
    end
  end,
})

tab:AddButton({
  Title = " GET KEY",
  Callback = function()
    setclipboard("https://discord.gg/sP25pvurtH")
  end,
})
