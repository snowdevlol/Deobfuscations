_G.flag=(arg[2]=='true');local f=assert(loadfile(arg[1]))();if f then print(f(1),f(2),f(3),_G.side) else print('nil',_G.side) end
