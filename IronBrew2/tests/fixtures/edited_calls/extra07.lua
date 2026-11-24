local n=0;local function x() n=n+1;return 1,2 end;local function y(...) n=n+10;return select('#',...),... end;print(y(x()),n)
