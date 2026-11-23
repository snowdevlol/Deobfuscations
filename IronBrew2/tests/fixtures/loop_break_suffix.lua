for i = 1, 3 do
    if flag then
        print('first', i)
        break
    else
        print('second', i)
    end
    print('body', i)
end
print('done')
