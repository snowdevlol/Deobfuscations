local prototype_0
prototype_0 = function()
  local r1, r7, r10, r11
  r7 = "hi"
  r1 = 100
  while true do
    if r1 == 100 then
      r10 = print
      r11 = r7
      r10 = r10(r11)
      if r10 == "helo" then
        r1 = 200
      else
        r1 = 300
      end
    elseif r1 == 200 then
      print("hhmmhmhm")
      r1 = 400
    elseif r1 == 300 then
      print("hello did u got the branchss")
      r1 = 400
    elseif r1 == 400 then
      print(r7)
      do return end
    else
      do return end
    end
  end
end
prototype_0(...)
