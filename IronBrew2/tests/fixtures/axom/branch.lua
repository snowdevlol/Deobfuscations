local function choose(n)
  local x
  if n > 0 then x = n * 3 else x = 7 - n end
  print('chosen', x)
end
choose(4)
choose(-2)
