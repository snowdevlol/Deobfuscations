local function f(x) __ib2_select='sentinel';return x,2 end;local a={f(nil)};print('after',#a,a[2],__ib2_select)
