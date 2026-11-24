local function iterator(state, control)
    print('next', state, control)
    if control == 0 then return 1, 'first' end
    if control == 1 then return false, 'stop' end
    error('false must terminate the Edited VM loop')
end
for key, value in iterator, 'state', 0 do
    print('body', key, value)
end
