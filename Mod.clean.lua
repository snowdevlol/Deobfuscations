-- This File Deobfuscation With Arena Devs.

return({v = function(_, a)
  return function(i, j, k)
    if j > k then
      return
    end
    return i[j], a[1][3](i, j + 1, k)
  end
end, r = function(a)
  local i, d, e, h, m, f, j, g, k, l, b, o, p, n
  b = 4534
  repeat
    if b == 774 then
      p = p()
      return p
    elseif b == 4534 then
      i = bit32
      d = bit32.bxor
      e = bit32.band
      f = bit32.bor
      g = bit32.lshift
      h = bit32.rshift
      d = {[3] = d}
      e = {[3] = e}
      f = {[3] = f}
      g = {[1] = 3,[3] = g}
      g[2] = g
      h = {[3] = h}
      m = string
      i = string.sub
      j = string.pack
      k = string.unpack
      l = string.rep
      i = {[3] = i}
      j = {[3] = j}
      k = {[3] = k}
      l = {[3] = l}
      p = table
      m = table.pack
      n = table.unpack
      o = table.insert
      m = {[3] = m}
      n = {[3] = n}
      o = {[1] = 3,[3] = o}
      o[2] = o
      p = a:q({e, d, f, g, h, i, l, m, k, j, n, o})
      b = 774
    end
  until false
end, _ = getfenv(), B = function(a, c)
  return function(d, e, f, g, h)
    local w, p, v, t, u, m, q, A, n, b, s, y, k, x, j, r, i, o, z, l
    b = 47026
    repeat
      if b == 615 then
        o, r = m[14676], 1
        q = o + r
        p, s = d[q], 2
        r = o + s
        q, s = d[r], d[o]
        r = s + q
        d[o] = r
        t = 0
        s = q > t
        if s then
          b = 14092
        else
          b = 16497
        end
      elseif b == 922 then
        j = j + p
        b = 8947
      elseif b == 951 then
        v = v()
        o = v
        b = 47021
      elseif b == 1561 then
        s, t = d[o], c[9][3]
        u, v, w, y = s, c[12][3], d, 1
        x, y = o + y, o + r
        b = 21560
      elseif b == 2429 then
        if t ~= t then
          b = 6328
        else
          b = 46659
        end
      elseif b == 2433 then
        s = 1
        r = p - s
        b = 51406
      elseif b == 2941 then
        p = 125
        o = n > p
        if o then
          b = 5358
        else
          b = 30896
        end
      elseif b == 3460 then
        p = 0
        o = n > p
        if o then
          b = 17407
        else
          b = 30886
        end
      elseif b == 3528 then
        y = {}
        y[1] = w
        y[2] = d
        x = y
        k[w] = x
        b = 15673
      elseif b == 4673 then
        s = m[61561]
        j = j + s
        b = 8947
      elseif b == 5358 then
        p = 138
        o = n < p
        if o then
          b = 50086
        else
          b = 6224
        end
      elseif b == 6224 then
        p = 138
        o = n <= p
        if o then
          b = 56782
        else
          b =(6384)
        end
      elseif b == 6328 then
        if r < s then
          b = 8947
        else
          b = 13014
        end
      elseif b == 6384 then
        o, p = m[14676], nil
        d[o] = p
        b = 8947
      elseif b == 7322 then
        p = 173
        o = n <= p
        if o then
          b = 52865
        else
          b = 63280
        end
      elseif b == 7488 then
        r, s = c[5][3], q
        b = 34512
      elseif b == 7835 then
        o, p, q = m[14676], m[54930], m[61561]
        r = d[o]
        if r then
          b = 922
        else
          b =(30313)
        end
      elseif b == 8048 then
        s = s(t)
        u = nil
        t = s == u
        if t then
          b = 36365
        else
          b = 43453
        end
      elseif b == 8819 then
        p = m[24972]
        o, p, q = e[p], m[61336], c[7][3]
        r = p
        b = 25343
      elseif b == 8947 then
        o = not l
        if o then
          b = 34764
        else
          b = 23009
        end
      elseif b == 10150 then
        p = 77
        o = n < p
        if o then
          b = 11035
        else
          b =(62055)
        end
      elseif b == 11035 then
        p = 64
        o = n >= p
        if o then
          b = 48280
        else
          b = 7835
        end
      elseif b == 11125 then
        v(w, x, y, z, A)
        b = 8947
      elseif b == 11392 then
        if r > s then
          b = 8947
        else
          b =(2429)
        end
      elseif b == 11848 then
        t = p <= q
        s = not t
        if s then
          b = 57632
        else
          b = 35746
        end
      elseif b == 12058 then
        s = m[54930]
        j = j + s
        b = 8947
      elseif b == 12074 then
        v = 1
        u = q - v
        b = 28069
      elseif b == 12112 then
        r = a.c(r(s, t))
        b = 44422
      elseif b == 12810 then
        o, r = m[14676], m[61336]
        q, s = d[r], m[60458]
        r = d[s]
        p = q.. r
        d[o] = p
        b = 8947
      elseif b == 13014 then
        u, v = g[j], 1
        j, v, x = j + v, u[14676], 1
        w = v == x
        if w then
          b = 49700
        else
          b =(38667)
        end
      elseif b == 13254 then
        r, s = c[6][3], ""
        b = 50068
      elseif b == 14092 then
        t = r <= p
        s = not t
        if s then
          b = 55165
        else
          b = 34782
        end
      elseif b == 14169 then
        p = 123
        o = n > p
        if o then
          b = 38289
        else
          b =(8947)
        end
      elseif b == 14219 then
        s = m[61561]
        j = j + s
        b = 8947
      elseif b == 14227 then
        if t <= 0 then
          b = 35501
        else
          b = 64894
        end
      elseif b == 14430 then
        p = h[7265]
        q, r = o + p, 1
        i = q - r
        b = 38955
      elseif b == 15222 then
        q, r = c[7][3], p
        b = 18736
      elseif b == 15673 then
        q[r] = x
        b = 16358
      elseif b == 16029 then
        o, p, r = m[14676], m[61336], 1
        q, s = o + r, 2
        r, s, t, w = o + s, a:x({c[4]}), d[o], 1
        v = o + w
        u, w = d[v], 2
        v = o + w
        v = d[v]
        b = 46701
      elseif b == 16327 then
        q(r, s, t, u, v)
        b = 8947
      elseif b == 16358 then
        r = r + t
        if t > 0 then
          b = 65400
        else
          b = 40462
        end
      elseif b == 16497 then
        t = p <= r
        s = not t
        if s then
          b = 14219
        else
          b = 34782
        end
      elseif b == 16543 then
        if r > s then
          b = 8947
        else
          b = 14227
        end
      elseif b == 16721 then
        p = 41
        o = n > p
        if o then
          b = 44501
        else
          b = 29772
        end
      elseif b == 17397 then
        k = k(l, m)
        l, m, n = false, nil, nil
        b = 8947
      elseif b == 17407 then
        o, p, q = m[14676], m[61336], m[7093]
        r, t = d[p], 1
        s = o + t
        d[s] = r
        s = r[q]
        d[o] = s
        b = 8947
      elseif b == 18571 then
        s, t = i - o, 1
        r = s + t
        b =(51406)
      elseif b == 18736 then
        q = q(r)
        r, s, t, u = m[14676], c[8][3], o, q
        b = 33503
      elseif b == 19141 then
        v, w = o + u, 1
        i = v - w
        b = 28069
      elseif b == 20105 then
        p = 216
        o = n > p
        if o then
          b = 61980
        else
          b =(30300)
        end
      elseif b == 20190 then
        r = a.c(r(s, t))
        b = 36229
      elseif b == 20352 then
        s = m[61561]
        j = j + s
        b = 8947
      elseif b == 21560 then
        v = a.c(v(w, x, y))
        b = 49668
      elseif b == 21955 then
        p, q = c[3][3], m[61336]
        o = p[q]
        p, q, s = o[2], o[1], m[14676]
        r = d[s]
        p[q] = r
        b = 8947
      elseif b == 21958 then
        t = 0
        s = r > t
        if s then
          b = 11848
        else
          b = 22614
        end
      elseif b == 22614 then
        t = q <= p
        s = not t
        if s then
          b = 4673
        else
          b = 35746
        end
      elseif b == 22691 then
        p = 173
        o = n < p
        if o then
          b = 63639
        else
          b = 7322
        end
      elseif b == 22773 then
        if r < s then
          b = 8947
        else
          b = 56345
        end
      elseif b == 23009 then
        l, o = false, 1
        j, p = j + o, 99
        o = n >= p
        if o then
          b = 54850
        else
          b = 36107
        end
      elseif b == 23529 then
        o, p, q, s = m[14676], m[61336], m[60458], 0
        r = p == s
        if r then
          b = 38035
        else
          b = 23602
        end
      elseif b == 23602 then
        if r then
          b = 1561
        else
          b = 61339
        end
      elseif b == 25101 then
        r = r(s, t, a.d(u))
        s = r
        s = {[3] = s}
        t = 1
        t = {[1] = 3,[3] = t}
        t[2] = t
        u = {[3] = u}
        u[3] = a:A({c[13], s, t, c[14], c[15], c[16], c[17], c[7], c[18], c[19], u})
        v = u[3]
        b =(951)
      elseif b == 25119 then
        p = 193
        o = n > p
        if o then
          b = 40129
        else
          b = 22691
        end
      elseif b == 25338 then
        p = 99
        o = n <= p
        if o then
          b = 8819
        else
          b = 25506
        end
      elseif b == 25343 then
        q = q(r)
        r, s, t, u = m[14676], c[8][3], o, q
        b = 42207
      elseif b == 25506 then
        o, p, q = m[14676], m[61336], c[9][3]
        r, u = d[o], 1
        t = o + u
        s, u = d[t], 2
        t = o + u
        t = d[t]
        b = 12112
      elseif b == 25713 then
        p = 42
        o = n <= p
        if o then
          b = 58491
        else
          b = 615
        end
      elseif b == 25966 then
        if t > 0 then
          b = 49120
        else
          b = 63712
        end
      elseif b == 27668 then
        y = {}
        y[1] = w
        y[2] = d
        x = y
        k[w] = x
        b = 40695
      elseif b == 28069 then
        v, w, x, y, z, A = c[10][3], t, 1, u, o, d
        b =(11125)
      elseif b == 28131 then
        t, u = t(a.d(u))
        w = 0
        v = q == w
        if v then
          b = 19141
        else
          b = 12074
        end
      elseif b == 29009 then
        s = m[61561]
        j = j + s
        b = 8947
      elseif b == 29772 then
        o, r = m[14676], m[61336]
        q = d[r]
        p = not q
        d[o] = p
        b =(8947)
      elseif b == 30300 then
        o, p, q, r = m[14676], k, nil, nil
        p, q, r = a.b(p, q, r)
        s, t = p(q, r)
        r = s
        if r == nil then
          b = 8947
        else
          b = 63154
        end
      elseif b == 30313 then
        j = j + q
        b = 8947
      elseif b == 30886 then
        o, q = m[14676], {}
        p = q
        d[o] = p
        b = 8947
      elseif b == 30896 then
        p = 123
        o = n < p
        if o then
          b = 25338
        else
          b = 14169
        end
      elseif b == 31119 then
        t = 1
        s = o + t
        d[s] = r
        q = r
        b = 47683
      elseif b == 32013 then
        s(t, u, v, w, x)
        t = 2
        s, v = o + t, 3
        u = o + v
        t = d[u]
        d[s] = t
        v = 2
        u = o + v
        t, u = d[u], nil
        s = t == u
        if s then
          b = 29009
        else
          b = 12058
        end
      elseif b == 32594 then
        p = 77
        o = n > p
        if o then
          b = 64914
        else
          b = 63413
        end
      elseif b == 32716 then
        p = m[24972]
        o, p = e[p], m[61336]
        r, s = o[26853], 0
        q = r ~= s
        if q then
          b = 52197
        else
          b = 15222
        end
      elseif b == 33503 then
        s = s(t, u)
        d[r] = s
        r, s, t = 1, p, 1
        if s ~= s then
          b = 8947
        else
          b = 25966
        end
      elseif b == 34381 then
        p = 248
        o = n > p
        if o then
          b = 56037
        else
          b = 63992
        end
      elseif b == 34512 then
        r = r(s)
        t = nil
        s = r == t
        if s then
          b = 38444
        else
          b = 31119
        end
      elseif b == 34764 then
        m = g[j]
        n = m[734]
        b = 23009
      elseif b == 34782 then
        s = m[54930]
        j = j + s
        b =(8947)
      elseif b == 35318 then
        s(t)
        b = 31119
      elseif b == 35501 then
        if r < s then
          b = 8947
        else
          b = 64894
        end
      elseif b == 35746 then
        s = m[54930]
        j = j + s
        b =(8947)
      elseif b == 36107 then
        p = 48
        o = n > p
        if o then
          b = 10150
        else
          b = 61672
        end
      elseif b == 36152 then
        s, t = i - p, 1
        q = s + t
        b = 53114
      elseif b == 36229 then
        q, r = q(a.d(r))
        s, t, u, v, x = c[10][3], q, 1, p, 3
        w, x = o + x, d
        b = 37910
      elseif b == 36365 then
        t, u = c[6][3], ""
        b = 43788
      elseif b == 37910 then
        s(t, u, v, w, x)
        t = 2
        s, v = o + t, 3
        u = o + v
        t = d[u]
        d[s] = t
        v = 2
        u = o + v
        t, u = d[u], nil
        s = t == u
        if s then
          b = 20352
        else
          b = 45044
        end
      elseif b == 38035 then
        r = i - o
        b = 23602
      elseif b == 38289 then
        o, p, r, s = m[14676], m[61336], m[60458], 1
        q, r, t = r - s, m[24972],-1
        s = q == t
        if s then
          b = 36152
        else
          b = 53114
        end
      elseif b == 38444 then
        s, t = c[6][3], ""
        b =(35318)
      elseif b == 38667 then
        x, y = c[3][3], u[61336]
        w = x[y]
        q[r] = w
        b = 47376
      elseif b == 38955 then
        q, r, s, t, u, v = c[10][3], h[43430], 1, p, o, d
        b = 16327
      elseif b == 38959 then
        o = m[8077]
        j = j + o
        b =(8947)
      elseif b == 40129 then
        o, r = m[14676], m[61336]
        q, s = d[r], m[60458]
        r = d[s]
        p = q ~= r
        d[o] = p
        b = 8947
      elseif b == 40462 then
        if t <= 0 then
          b = 55403
        else
          b = 40779
        end
      elseif b == 40695 then
        q[r] = x
        b =(47376)
      elseif b == 40776 then
        s, t = p(q, r)
        r = s
        if r == nil then
          b = 8947
        else
          b = 63154
        end
      elseif b == 40779 then
        if t ~= t then
          b = 8947
        else
          b = 56345
        end
      elseif b == 41021 then
        if t > 0 then
          b = 11392
        else
          b = 2429
        end
      elseif b == 41062 then
        v, w = t[2], t[1]
        u = v[w]
        t[3] = u
        t[2] = t
        u = 3
        t[1] = u
        u = nil
        k[s] = u
        b = 40776
      elseif b == 42207 then
        s = s(t, u)
        d[r] = s
        r, s, t = 1, p, 1
        if s ~= s then
          b = 8947
        else
          b = 41021
        end
      elseif b == 43453 then
        u = 2
        t = o + u
        d[t] = s
        r = s
        b = 21958
      elseif b == 43560 then
        w = u[61336]
        x, z = k[w], nil
        y = x == z
        if y then
          b = 3528
        else
          b = 15673
        end
      elseif b == 43788 then
        t(u)
        b = 43453
      elseif b == 43896 then
        if t <= 0 then
          b = 22773
        else
          b =(56345)
        end
      elseif b == 44195 then
        s = s(t)
        t = "number"
        r = s ~= t
        if r then
          b = 7488
        else
          b = 47683
        end
      elseif b == 44321 then
        s(t, u, v, w, x)
        b = 8947
      elseif b == 44422 then
        q, r = q(a.d(r))
        s, t, u, v, x = c[10][3], q, 1, p, 3
        w, x = o + x, d
        b =(32013)
      elseif b == 44501 then
        o, q, r = m[14676], m[61336], 1
        p = q == r
        d[o] = p
        b = 8947
      elseif b == 44625 then
        s = a.c(s(t, u, v))
        return a.d(s)
      elseif b == 45044 then
        s = m[54930]
        j = j + s
        b = 8947
      elseif b == 46309 then
        t = t(u)
        u = "number"
        s = t ~= u
        if s then
          b = 53384
        else
          b = 21958
        end
      elseif b == 46659 then
        if t <= 0 then
          b = 6328
        else
          b = 13014
        end
      elseif b == 46701 then
        s, t, u = s(t, u, v)
        d[o] = s
        d[q] = t
        d[r] = u
        q, r, u = c[9][3], d[o], 1
        t = o + u
        s, u = d[t], 2
        t = o + u
        t = d[t]
        b = 20190
      elseif b == 47021 then
        s[3] = m[24972]
        e[s[3]] = o
        b = 15222
      elseif b == 47026 then
        i, j, k, m =-1, 1, c[1][3], {}
        l, m = m, c[2][3]
        b = 17397
      elseif b == 47376 then
        r = r + t
        if t > 0 then
          b = 16543
        else
          b = 14227
        end
      elseif b == 47683 then
        t = 2
        s = o + t
        r, t = d[s], c[4][3]
        u = r
        b = 46309
      elseif b == 48280 then
        p = 64
        o = n > p
        if o then
          b = 38959
        else
          b = 21955
        end
      elseif b == 49120 then
        if r > s then
          b = 8947
        else
          b = 63712
        end
      elseif b == 49668 then
        u = a.c(u(a.d(v)))
        b =(28131)
      elseif b == 49700 then
        w = u[61336]
        x, z = k[w], nil
        y = x == z
        if y then
          b = 27668
        else
          b = 40695
        end
      elseif b == 50068 then
        r(s)
        b = 56028
      elseif b == 50086 then
        p, q = c[3][3], m[61336]
        o, p = p[q], m[14676]
        r, s = o[2], o[1]
        q = r[s]
        d[p] = q
        b =(8947)
      elseif b == 50776 then
        x, y = c[3][3], u[61336]
        w = x[y]
        q[r] = w
        b = 16358
      elseif b == 51406 then
        s, t, u, v, w = c[12][3], d, o, o + r, 1
        v = v - w
        b = 44625
      elseif b == 52197 then
        r = m[60458]
        q, r, s, t, u = d[r], a.r, o[26853], o[47872], a.t
        v = q
        b = 62470
      elseif b == 52865 then
        o, r = m[14676], m[61336]
        q, r = d[r], m[7093]
        p = q[r]
        d[o] = p
        b = 8947
      elseif b == 53114 then
        s, t, u, w, x = c[10][3], d, p, p + q, 1
        v, w, x = w - x, r, d[o]
        b = 44321
      elseif b == 53384 then
        s, t = c[5][3], r
        b = 8048
      elseif b == 54850 then
        p = 163
        o = n < p
        if o then
          b = 2941
        else
          b = 63285
        end
      elseif b == 55165 then
        s = m[61561]
        j = j + s
        b = 8947
      elseif b == 55403 then
        if r < s then
          b = 8947
        else
          b = 40779
        end
      elseif b == 56028 then
        d[o] = q
        p = q
        b = 63216
      elseif b == 56037 then
        o, q, r = m[14676], c[11][3], m[7093]
        p = q[r]
        d[o] = p
        b = 8947
      elseif b == 56039 then
        r = r(s)
        s = "number"
        q = r ~= s
        if q then
          b = 59331
        else
          b = 63216
        end
      elseif b == 56345 then
        u, v = g[j], 1
        j, v, x = j + v, u[14676], 1
        w = v == x
        if w then
          b = 43560
        else
          b = 50776
        end
      elseif b == 56782 then
        o = m[14676]
        p, r = d[o], c[4][3]
        s = p
        b = 56039
      elseif b == 57531 then
        o, p = m[14676], m[7093]
        d[o] = p
        b =(8947)
      elseif b == 57632 then
        s = m[61561]
        j = j + s
        b = 8947
      elseif b == 58491 then
        p = 41
        o = n >= p
        if o then
          b = 16721
        else
          b = 16029
        end
      elseif b == 59331 then
        q, r = c[5][3], p
        b = 59417
      elseif b == 59417 then
        q = q(r)
        s = nil
        r = q == s
        if r then
          b = 13254
        else
          b = 56028
        end
      elseif b == 60042 then
        p = 29
        o = n < p
        if o then
          b = 3460
        else
          b = 64351
        end
      elseif b == 61339 then
        s = 1
        r = p - s
        b = 1561
      elseif b == 61672 then
        p = 33
        o = n >= p
        if o then
          b = 25713
        else
          b = 60042
        end
      elseif b == 61980 then
        o, q, r = m[14676], m[61336], 1
        p, r = q - r,-1
        q = p == r
        if q then
          b = 14430
        else
          b = 38955
        end
      elseif b == 62055 then
        p = 92
        o = n > p
        if o then
          b = 65232
        else
          b = 64786
        end
      elseif b == 62470 then
        u = a.c(u(v))
        b =(25101)
      elseif b == 63154 then
        v = t[1]
        u = v >= o
        if u then
          b = 41062
        else
          b = 40776
        end
      elseif b == 63216 then
        s = 1
        r = o + s
        q, s = d[r], c[4][3]
        t = q
        b = 44195
      elseif b == 63280 then
        o, r = m[14676], m[61336]
        q = d[r]
        p = #q
        d[o] = p
        b = 8947
      elseif b == 63285 then
        p = 216
        o = n >= p
        if o then
          b = 34381
        else
          b = 25119
        end
      elseif b == 63413 then
        o, p, r = m[14676], m[61336], 1
        q, r, t = p - r, nil,-1
        s = q == t
        if s then
          b = 18571
        else
          b = 2433
        end
      elseif b == 63639 then
        o, p = m[14676], m[15334]
        d[o] = p
        b = 8947
      elseif b == 63712 then
        if t ~= t then
          b = 22773
        else
          b = 43896
        end
      elseif b == 63992 then
        p = 218
        o = n > p
        if o then
          b = 57531
        else
          b = 20105
        end
      elseif b == 64351 then
        p = 29
        o = n <= p
        if o then
          b = 32716
        else
          b = 23529
        end
      elseif b == 64786 then
        p = 89
        o = n > p
        if o then
          b = 12810
        else
          b =(32594)
        end
      elseif b == 64894 then
        if t ~= t then
          b = 8947
        else
          b = 13014
        end
      elseif b == 64914 then
        o, r = m[14676], m[61336]
        q, s = d[r], m[60458]
        r = d[s]
        p = q == r
        d[o] = p
        b = 8947
      elseif b == 65232 then
        o, q = m[14676], m[61336]
        p = d[q]
        d[o] = p
        b = 8947
      elseif b == 65400 then
        if r > s then
          b = 8947
        else
          b = 40462
        end
      end
    until false
  end
end, w = function(a, c)
  return function(...)
    local i, f, g, e, k, l, n, j, b, d, m, h
    b = 65249
    repeat
      if b == 9696 then
        i, k = g[2], c[9][3]
        l = i
        b = 43967
      elseif b == 12925 then
        g, h = g(a.d(h))
        i = g[1]
        if i then
          b = 14010
        else
          b = 9696
        end
      elseif b == 14010 then
        i, j, k, l = c[8][3], g, 2, h
        b = 26039
      elseif b == 20137 then
        g, h, i, j, l = c[5][3], c[6][3], c[7][3], e, c[3][3]
        k, m = l[2776], c[3][3]
        l, n = m[16289], c[3][3]
        m, n = n[20140], f
        b = 29423
      elseif b == 21207 then
        j, k, l = c[10][3], i, 0
        b = 49776
      elseif b == 22180 then
        d = d(a.d(e))
        e, f = c[2][3], c[3][3]
        f = f[20704]
        b = 52490
      elseif b == 26039 then
        i = a.c(i(j, k, l))
        return a.d(i)
      elseif b == 29423 then
        h = a.c(h(i, j, k, l, m, n))
        b = 12925
      elseif b == 39914 then
        j = j(k)
        i = j
        b = 21207
      elseif b == 43340 then
        j, k = c[9][3], i
        b = 39914
      elseif b == 43967 then
        k = k(l)
        l = "string"
        j = k ~= l
        if j then
          b = 43340
        else
          b = 21207
        end
      elseif b == 49448 then
        i = c[3][3]
        h, j = i[37905], 1
        g, i, k = h + j, d["n"], c[3][3]
        j = k[37905]
        h = i - j
        f[7265] = h
        i, j, k, m, n = c[4][3], d, g, g + h, 1
        l, m, n = m - n, 1, f[43430]
        b = 59927
      elseif b == 49776 then
        j = a.c(j(k, l))
        return a.d(j)
      elseif b == 50434 then
        g(h, i, j, k, l)
        i = c[3][3]
        h, j = i[37905], d["n"]
        g = h < j
        if g then
          b = 49448
        else
          b = 20137
        end
      elseif b == 52490 then
        e = e(f)
        g, i = {}, {}
        h = i
        g[43430] = h
        h = 0
        g[7265] = h
        f, g, h, i, k = g, c[4][3], d, 1, c[3][3]
        j, k, l = k[37905], 1, e
        b = 50434
      elseif b == 59927 then
        i(j, k, l, m, n)
        b = 20137
      elseif b == 65249 then
        d, e = c[1][3], a.c(...)
        b =(22180)
      end
    until false
  end
end, k = function(a, b, c, d)
  a.i[d] = a.a(b, 22703) / a.a(c, 15618)
  return a.i[d]
end, c = function(...)
  return {[1] = {...},[2] = select("#",...)}
end, n = function(a)
  local f, e, d
  f = string
  d = string.gsub
  e = string.char
  d = {[3] = d}
  e = {[3] = e}
  f = a:m({d, e})
  return f
end, i = {}, H = function(a,...)
  a.p, a.t, a.C, a.r, a.n = a:p(), a:t(), a:C(), a:r(), a:n()
  return a:f()(...)
end, z = function(a, c)
  return function(d, e)
    local g, h, f, i, j, b
    b = 55713
    repeat
      if b == 225 then
        f = c[9][3]
        b = 38172
      elseif b == 38172 then
        f = f()
        f = {[3] = f}
        g[3] = {[1] = 3,[3] = g[3]}
        g[3][2] = g[3]
        g[3] = a:u({c[10], c[11], c[12], c[13], c[14], c[15], c[6], g, c[16], f, c[1], c[2], c[3], c[4], c[5], c[7], c[8], c[17], c[18]})
        h[3], i[3], j = g[3], d, e
        b = 59013
      elseif b == 48520 then
        j = j()
        d = j
        b = 225
      elseif b == 55713 then
        f = d
        g = f
        g = {[1] = 3,[3] = g}
        g[2] = g
        h = 1
        h = {[3] = h}
        i = {[3] = i}
        i[3] = a:A({c[1], g, h, c[2], c[3], c[4], c[5], c[6], c[7], c[8], i})
        j = i[3]
        b = 48520
      elseif b == 59013 then
        h[3] = h[3](i[3], j)
        return h[3]
      end
    until false
  end
end, t = function(a)
  local j, g, l, i, k, f, o, h, m, b, d, e, n
  b = 55063
  while true do
    if b >= 55063 then
      j = bit32
      d = bit32.bnot
      e = bit32.bxor
      f = bit32.rshift
      g = bit32.lshift
      h = bit32.band
      i = bit32.bor
      d = {[3] = d}
      e = {[3] = e}
      f = {[3] = f}
      g = {[1] = 3,[3] = g}
      g[2] = g
      h = {[3] = h}
      i = {[3] = i}
      l = table
      j = table.insert
      k = table.unpack
      j = {[3] = j}
      k = {[3] = k}
      o = string
      l = string.rep
      m = string.char
      n = string.byte
      l = {[3] = l}
      m = {[3] = m}
      n = {[3] = n}
      o = a:s({f, g, h, i, l, m, j, n, e, k, d})
      b = 15415
    else
      o = o()
      return o
    end
  end
end, m = function(_, a)
  return function(e)
    e = a[1][3](e, "[^ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=]", "")
    return(e:gsub(".", function(j)
      if(j == "=") then
        return ""
      end
      local q, o = "",(("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"):find(j) - 1)
      for p = 6, 1,-1 do
        q = q..(o % 2 ^ p - o % 2 ^(p - 1) > 0 and "1" or "0")
      end
      return q
    end):gsub("%d%d%d?%d?%d?%d?%d?%d?", function(w)
      if(#w ~= 8) then
        return ""
      end
      local A = 0
      for z = 1, 8 do
        A = A +(w:sub(z, z) == "1" and 2 ^(8 - z) or 0)
      end
      return a[2][3](A)
    end))
  end
end, s = function(_, a)
  return function()
    local yb
    yb = function(j, k)
      local l = a[1][3](j, k)
      local m = a[2][3](j, 32 - k)
      return a[3][3](a[4][3](l, m), 4294967295)
    end
    local Tc = function(xc)
      local pb = {1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298}
      local tc
      tc = function(P)
        local A = #P
        local O = A * 8
        P = P.. "\128"
        local E = 64 -((A + 9) % 64)
        if E ~= 64 then
          P = P.. a[5][3]("\0", E)
        end
        P = P.. a[6][3](a[3][3](a[1][3](O, 56), 255), a[3][3](a[1][3](O, 48), 255), a[3][3](a[1][3](O, 40), 255), a[3][3](a[1][3](O, 32), 255), a[3][3](a[1][3](O, 24), 255), a[3][3](a[1][3](O, 16), 255), a[3][3](a[1][3](O, 8), 255), a[3][3](O, 255))
        return P
      end
      local wc
      wc = function(W)
        local _a = {}
        for Y = 1, #W, 64 do
          a[7][3](_a, W:sub(Y, Y + 63))
        end
        return _a
      end
      local Cc
      Cc = function(oa, qc)
        local rb = {}
        for Oa = 1, 64 do
          if Oa <= 16 then
            rb[Oa] = a[4][3](a[2][3](a[8][3](oa,(Oa - 1) * 4 + 1), 24), a[2][3](a[8][3](oa,(Oa - 1) * 4 + 2), 16), a[2][3](a[8][3](oa,(Oa - 1) * 4 + 3), 8), a[8][3](oa,(Oa - 1) * 4 + 4))
          else
            local Ma = a[9][3](yb(rb[Oa - 15], 7), yb(rb[Oa - 15], 18), a[1][3](rb[Oa - 15], 3))
            local Pa = a[9][3](yb(rb[Oa - 2], 17), yb(rb[Oa - 2], 19), a[1][3](rb[Oa - 2], 10))
            rb[Oa] = a[3][3](rb[Oa - 16] + Ma + rb[Oa - 7] + Pa, 4294967295)
          end
        end
        local dc, fc, hc, jc, lc, nc, pc, rc = a[10][3](qc)
        for sb = 1, 64 do
          local nb = a[9][3](yb(lc, 6), yb(lc, 11), yb(lc, 25))
          local ob = a[9][3](a[3][3](lc, nc), a[3][3](a[11][3](lc), pc))
          local ac = a[3][3](rc + nb + ob + pb[sb] + rb[sb], 4294967295)
          local Ib = a[9][3](yb(dc, 2), yb(dc, 13), yb(dc, 22))
          local Jb = a[9][3](a[3][3](dc, fc), a[3][3](dc, hc), a[3][3](fc, hc))
          local bc = a[3][3](Ib + Jb, 4294967295)
          rc = pc
          pc = nc
          nc = lc
          lc = a[3][3](jc + ac, 4294967295)
          jc = hc
          hc = fc
          fc = dc
          dc = a[3][3](ac + bc, 4294967295)
        end
        return a[3][3](qc[1] + dc, 4294967295), a[3][3](qc[2] + fc, 4294967295), a[3][3](qc[3] + hc, 4294967295), a[3][3](qc[4] + jc, 4294967295), a[3][3](qc[5] + lc, 4294967295), a[3][3](qc[6] + nc, 4294967295), a[3][3](qc[7] + pc, 4294967295), a[3][3](qc[8] + rc, 4294967295)
      end
      xc = tc(xc)
      local Ac = wc(xc)
      local Fc = {1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225}
      local Sc = ""
      for _, Dc in ipairs(Ac) do
        Fc = {Cc(Dc, Fc)}
      end
      for _, Rc in ipairs(Fc) do
        Sc = Sc.. a[6][3](a[3][3](a[1][3](Rc, 24), 255))
        Sc = Sc.. a[6][3](a[3][3](a[1][3](Rc, 16), 255))
        Sc = Sc.. a[6][3](a[3][3](a[1][3](Rc, 8), 255))
        Sc = Sc.. a[6][3](a[3][3](Rc, 255))
      end
      return Sc
    end
    return Tc
  end
end, q = function(_, a)
  return function()
    local ib
    ib = function(ra, ga, ia, ka, ma)
      local na, oa, pa, qa = ra[ga], ra[ia], ra[ka], ra[ma]
      local ea
      na = a[1][3](na + oa, 4294967295)
      ea = a[2][3](qa, na)
      qa = a[1][3](a[3][3](a[4][3](ea, 16), a[5][3](ea, 16)), 4294967295)
      pa = a[1][3](pa + qa, 4294967295)
      ea = a[2][3](oa, pa)
      oa = a[1][3](a[3][3](a[4][3](ea, 12), a[5][3](ea, 20)), 4294967295)
      na = a[1][3](na + oa, 4294967295)
      ea = a[2][3](qa, na)
      qa = a[1][3](a[3][3](a[4][3](ea, 8), a[5][3](ea, 24)), 4294967295)
      pa = a[1][3](pa + qa, 4294967295)
      ea = a[2][3](oa, pa)
      oa = a[1][3](a[3][3](a[4][3](ea, 7), a[5][3](ea, 25)), 4294967295)
      ra[ga], ra[ia], ra[ka], ra[ma] = na, oa, pa, qa
      return ra
    end
    local za = {0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0}
    local Ba = {0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0}
    local Ob = function(Ia, La, Oa)
      local qb = za
      local ob = Ba
      qb[1], qb[2], qb[3], qb[4] = 3257200097, 2930437779, 4183151760, 2601018880
      for Ja = 1, 8 do
        qb[Ja + 4] = Ia[Ja]
      end
      qb[13] = La
      for Pa = 1, 3 do
        qb[Pa + 13] = Oa[Pa]
      end
      for Ta = 1, 16 do
        ob[Ta] = qb[Ta]
      end
      for _ = 1, 10 do
        ib(ob, 1, 5, 9, 13)
        ;
        ib(ob, 2, 6, 10, 14)
        ;
        ib(ob, 3, 7, 11, 15)
        ;
        ib(ob, 4, 8, 12, 16)
        ;
        ib(ob, 1, 6, 11, 16)
        ;
        ib(ob, 2, 7, 12, 13)
        ;
        ib(ob, 3, 8, 9, 14)
        ;
        ib(ob, 4, 5, 10, 15)
      end
      for pb = 1, 16 do
        qb[pb] = a[1][3](qb[pb] + ob[pb], 4294967295)
      end
      return qb
    end
    local Ec
    Ec = function(Pb, Qb, Rb, Lb, Mb)
      local dc = #Lb - Mb + 1
      if dc < 64 then
        local Gb = a[6][3](Lb, Mb)
        Lb = Gb.. a[7][3]("\0", 64 - dc)
        Mb = 1
      end
      assert(#Lb >= 64)
      local _c = a[8][3](a[9][3]("<I4I4I4I4I4I4I4I4I4I4I4I4I4I4I4I4", Lb, Mb))
      local Wb = Ob(Pb, Qb, Rb)
      for Xb = 1, 16 do
        _c[Xb] = a[2][3](_c[Xb], Wb[Xb])
      end
      local ec = a[10][3]("<I4I4I4I4I4I4I4I4I4I4I4I4I4I4I4I4", a[11][3](_c))
      if dc < 64 then
        ec = a[6][3](ec, 1, dc)
      end
      return ec
    end
    local Oc
    Oc = function(mc)
      local oc = ""
      for nc = 1, #mc do
        oc = oc.. mc[nc]
      end
      return oc
    end
    local Tc
    Tc = function(wc, Nc, yc, Ic)
      local Fc = a[8][3](a[9][3]("<I4I4I4I4I4I4I4I4", wc))
      local Hc = a[8][3](a[9][3]("<I4I4I4", yc))
      local Pc = {}
      local Lc = 1
      while Lc <= #Ic do
        a[12][3](Pc, Ec(Fc, Nc, Hc, Ic, Lc))
        Lc = Lc + 64
        Nc = Nc + 1
      end
      return Oc(Pc)
    end
    return function(Wc, Vc, Uc)
      return Tc(Uc, 0, Vc, Wc)
    end
  end
end, F = function(a, b, c, d)
  a.D[d] = a.a(b, 42578) / a.a(c, 5215)
  return a.D[d]
end, u = function(a, c)
  return function(d, e)
    local h, f, g, i
    d = {[3] = d}
    e = {[3] = e}
    f = a:y({c[1]})
    f = {[3] = f}
    g = nil
    g = {[1] = 3,[3] = g}
    g[2] = g
    g[3] = a:v({g})
    h = {[3] = h}
    h[3] = a:B({c[2], c[3], e, c[4], c[5], c[6], c[7], c[8], f, c[9], c[10], g, c[11], c[12], c[13], c[14], c[15], c[16], c[17]})
    i = a:w({c[18], c[7], d, c[9], f, c[19], h, g, c[4], c[6]})
    return i
  end
end, G = function(a, b, c, d)
  a.D[d] = a.a(b, 4723) - a.a(c, 40132)
  return a.D[d]
end, C = function(a)
  local m, p, q, f, u, o, g, v, k, s, i, h, l, t, n, j, r, d, e
  d = a
  d = {[3] = d}
  e = type
  e = {[3] = e}
  f = pcall
  f = {[3] = f}
  g = error
  g = {[1] = 3,[3] = g}
  g[2] = g
  h = tonumber
  h = {[3] = h}
  i = select
  i = {[3] = i}
  j = setmetatable
  j = {[3] = j}
  l, m = {}, "vs"
  l["__mode"] = m
  k = l
  k = {[3] = k}
  m = string
  l = string.unpack
  l = {[3] = l}
  n = table
  m = table.move
  m = {[3] = m}
  o = table
  n = table.pack
  n = {[3] = n}
  p = table
  o = table.create
  o = {[1] = 3,[3] = o}
  o[2] = o
  q = table
  p = table.insert
  p = {[3] = p}
  q = getfenv
  q = {[3] = q}
  s = bit32
  r = bit32.bor
  r = {[3] = r}
  t = bit32
  s = bit32.band
  s = {[3] = s}
  u = bit32
  t = bit32.btest
  t = {[1] = 3,[3] = t}
  t[2] = t
  v = bit32
  u = bit32.lshift
  u = {[3] = u}
  v = a:z({l, r, u, s, t, o, p, d, q, i, j, k, e, h, g, m, n, f})
  return v
end, j = function(a, b, c, d)
  a.i[d] = a.a(b, 11905) - a.a(c, 48642)
  return a.i[d]
end, y = function(_, a)
  return function(...)
    return {...}, a[1][3]("#",...)
  end
end, x = function(a, c)
  return function(d, e, f)
    local h, j, g, i, b
    b = 9004
    while true do
      if b == 9004 then
        h, i = c[1][3], d
        b =(41068)
      elseif b == 14714 then
        h, i = g["__iter"], d
        b = 52977
      elseif b == 15714 then
        g = g(h)
        i = nil
        h = g ~= i
        if h then
          b = 44674
        else
          b = 54187
        end
      elseif b == 23601 then
        j = nil
        h = i == j
        if h then
          b = 38143
        else
          b = 39982
        end
      elseif b == 33762 then
        return d, e, f
      elseif b == 35303 then
        h, i = pairs, d
        b = 50310
      elseif b == 38143 then
        i, j = c[1][3], d
        b = 60020
      elseif b == 39982 then
        if h then
          b = 35303
        else
          b = 33762
        end
      elseif b == 41068 then
        h = h(i)
        i = "function"
        g = h ~= i
        if g then
          b = 56321
        else
          b = 33762
        end
      elseif b == 44674 then
        i, j = g["__iter"], nil
        h = i ~= j
        b = 54187
      elseif b == 50310 then
        h = a.c(h(i))
        return a.d(h)
      elseif b == 51995 then
        i = g["__call"]
        b = 23601
      elseif b == 52977 then
        h = a.c(h(i))
        return a.d(h)
      elseif b == 54116 then
        i = g
        if i then
          b = 51995
        else
          b = 23601
        end
      elseif b == 54187 then
        if h then
          b = 14714
        else
          b = 54116
        end
      elseif b == 56321 then
        g, h = getmetatable, d
        b = 15714
      elseif b == 60020 then
        i = i(j)
        j = "table"
        h = i == j
        b =(39982)
      end
    end
  end
end, b = function(n, o, p)
  if type(n) ~= "function" then
    local k = getmetatable(n)
    if k ~= nil and k.__iter ~= nil then
      return k.__iter(n)
    elseif(k and k.__call) == nil and type(n) == "table" then
      return pairs(n)
    end
  end
  return n, o, p
end, l = function(a, b, c, d)
  a.i[d] = a.a(b, 38146) + a.a(c, 47166)
  return a.i[d]
end, p = function(a)
  local j, f, i, k, e, g, d, h
  k = string
  d = string.unpack
  e = string.sub
  f, k = string.byte, bit32
  g = bit32.rshift
  h, k = bit32.band, table
  i, k = table.concat, {}
  j = k
  d = {[3] = d}
  e = {[3] = e}
  f = {[3] = f}
  g = {[1] = 3,[3] = g}
  g[2] = g
  h = {[3] = h}
  i = {[3] = i}
  j = {[3] = j}
  k = a:o({j, f, h, e, d, g, i})
  return k
end, E = function(a, b, c, d)
  a.D[d] = a.a(b, 8044) + a.a(c, 13308)
  return a.D[d]
end, D = {}, A = function(a, c)
  return function()
    local j, o, q, p, t, u, x, y, B, n, r, e, v, l, h, g, s, C, b, d, z, f, i, m, A, w, k
    b = 5309
    while true do
      if b == 433 then
        w = w(x, a.d(y))
        r, x, y, z = w, c[7][3], v, 128
        b = 36276
      elseif b == 603 then
        k = k(l, a.d(m))
        f, l, m, n = k, c[7][3], j, 128
        b = 44698
      elseif b == 626 then
        r = 2
        q = o == r
        if q then
          b = 41002
        else
          b = 1578
        end
      elseif b == 663 then
        q = 60
        p = n < q
        if p then
          b = 27317
        else
          b =(9690)
        end
      elseif b == 712 then
        if s > t then
          b = 22391
        else
          b = 42520
        end
      elseif b == 1158 then
        if l > m then
          b = 13512
        else
          b = 34638
        end
      elseif b == 1274 then
        if k <= 0 then
          b = 28106
        else
          b = 32234
        end
      elseif b == 1311 then
        g, h, i, j = 0, 0, 3, 1
        if i ~= i then
          b = 26661
        else
          b = 53339
        end
      elseif b == 1352 then
        if n < o then
          b = 18953
        else
          b = 29272
        end
      elseif b == 1364 then
        i, j = c[8][3], h
        b = 15984
      elseif b == 1401 then
        if j ~= j then
          b = 26661
        else
          b = 41738
        end
      elseif b == 1449 then
        if l ~= l then
          b = 46928
        else
          b = 35740
        end
      elseif b == 1578 then
        r = 3
        q = o == r
        if q then
          b = 50985
        else
          b = 10778
        end
      elseif b == 1891 then
        e = e(f, g, h)
        g, h = c[3][3], 1
        f = g + h
        c[3][3], d = f, e
        b = 44793
      elseif b == 1906 then
        p = 0
        o = m <= p
        if o then
          b = 34343
        else
          b = 27124
        end
      elseif b == 1948 then
        if t > u then
          b = 15597
        else
          b = 53056
        end
      elseif b == 1992 then
        p = 42
        o = m >= p
        if o then
          b = 44710
        else
          b = 5673
        end
      elseif b == 2408 then
        s = 0
        r = q == s
        if r then
          b = 38042
        else
          b = 15240
        end
      elseif b == 2450 then
        o[15334] = p
        b = 45517
      elseif b == 2631 then
        if h > i then
          b = 26661
        else
          b = 63895
        end
      elseif b == 2657 then
        u = u(v, w)
        t = not u
        if t then
          b = 10520
        else
          b = 24249
        end
      elseif b == 2717 then
        i = i + k
        if k > 0 then
          b = 40141
        else
          b =(1274)
        end
      elseif b == 2767 then
        if n < o then
          b = 19960
        else
          b = 28408
        end
      elseif b == 2883 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 56348
      elseif b == 2952 then
        if v > 0 then
          b = 21591
        else
          b = 30089
        end
      elseif b == 3107 then
        o[14676] = p
        b = 45517
      elseif b == 3598 then
        p = 95
        o = m <= p
        if o then
          b = 18878
        else
          b = 52009
        end
      elseif b == 3727 then
        if l > 0 then
          b = 10343
        else
          b = 63551
        end
      elseif b == 4021 then
        i = 0
        h = g == i
        if h then
          b = 56227
        else
          b = 42147
        end
      elseif b == 4415 then
        n = 190
        b = 52131
      elseif b == 4425 then
        n = 172
        b = 52131
      elseif b == 4519 then
        if l > m then
          b = 37011
        else
          b = 48649
        end
      elseif b == 4645 then
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 63550
      elseif b == 4963 then
        if p <= 0 then
          b = 8186
        else
          b = 18189
        end
      elseif b == 5063 then
        if r ~= r then
          b = 10520
        else
          b = 14164
        end
      elseif b == 5102 then
        w = w(x, y)
        x = 7
        x = p * x
        b = 11364
      elseif b == 5309 then
        e, f, g, h = c[1][3], "B", c[2][3], c[3][3]
        b = 1891
      elseif b == 5422 then
        o[54930] = p
        q, r, s, t = c[1][3], "b", c[2][3], c[3][3]
        b = 57407
      elseif b == 5673 then
        p = 33
        o = m > p
        if o then
          b = 53521
        else
          b = 54647
        end
      elseif b == 5730 then
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 47816
      elseif b == 6055 then
        o, p = c[8][3], n
        b = 26339
      elseif b == 6282 then
        if p < q then
          b = 10520
        else
          b = 5063
        end
      elseif b == 6387 then
        o[54930] = p
        q, r, s, t = c[1][3], "b", c[2][3], c[3][3]
        b = 36161
      elseif b == 6392 then
        if r <= 0 then
          b = 57365
        else
          b = 14164
        end
      elseif b == 6411 then
        l = l(m, n, o)
        n, o = c[3][3], 1
        m = n + o
        c[3][3], k = m, l
        b = 57553
      elseif b == 6511 then
        if n > o then
          b = 18953
        else
          b = 4963
        end
      elseif b == 6513 then
        p = 0 / 0
        b = 37739
      elseif b == 6561 then
        s = s(t, u)
        r = not s
        if r then
          b = 18953
        else
          b = 18380
        end
      elseif b == 6618 then
        if n > 0 then
          b = 20214
        else
          b =(21417)
        end
      elseif b == 6949 then
        t = 0
        s = r == t
        if s then
          b = 23206
        else
          b = 42794
        end
      elseif b == 7057 then
        if g < h then
          b = 21833
        else
          b = 54490
        end
      elseif b == 7570 then
        n = 190
        b =(52131)
      elseif b == 7874 then
        g = g(h, i, j)
        i, j = c[3][3], 1
        h = i + j
        c[3][3], f = h, g
        b = 30980
      elseif b == 8023 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 2450
      elseif b == 8158 then
        if j < k then
          b = 38140
        else
          b = 48796
        end
      elseif b == 8186 then
        if n < o then
          b = 18953
        else
          b = 18189
        end
      elseif b == 8242 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 25137
      elseif b == 8264 then
        h = h + j
        if j > 0 then
          b = 38998
        else
          b = 20708
        end
      elseif b == 8553 then
        n = 196
        b = 52131
      elseif b == 8651 then
        q = 172
        p = n > q
        if p then
          b = 5730
        else
          b = 57178
        end
      elseif b == 8693 then
        p = 64
        o = m < p
        if o then
          b = 23807
        else
          b = 25922
        end
      elseif b == 8827 then
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 14146
      elseif b == 8840 then
        o[61336] = p
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 39688
      elseif b == 8975 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 22612
      elseif b == 8983 then
        n = 141
        b = 52131
      elseif b == 9289 then
        n = n + p
        if p > 0 then
          b = 37504
        else
          b =(20896)
        end
      elseif b == 9419 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 22313
      elseif b == 9450 then
        k = k(l, m, n)
        m, n = c[3][3], 1
        l = m + n
        c[3][3], j = l, k
        b = 15975
      elseif b == 9549 then
        p = 136
        o = m >= p
        if o then
          b = 49250
        else
          b = 34152
        end
      elseif b == 9690 then
        q = 109
        p = n > q
        if p then
          b = 8827
        else
          b = 34735
        end
      elseif b == 9762 then
        if r ~= r then
          b = 37700
        else
          b = 19507
        end
      elseif b == 9840 then
        p = p + r
        if r > 0 then
          b = 29768
        else
          b = 51676
        end
      elseif b == 10008 then
        q = q(r, s)
        r = 7
        r = j * r
        b = 47690
      elseif b == 10137 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 41344
      elseif b == 10138 then
        if h < i then
          b = 26661
        else
          b =(41738)
        end
      elseif b == 10194 then
        x = x(y, z, A)
        z, A = c[3][3], 1
        y = z + A
        c[3][3], w = y, x
        b = 57940
      elseif b == 10300 then
        h = h(i, j, k)
        j, k = c[3][3], 1
        i = j + k
        c[3][3], g = i, h
        b = 50100
      elseif b == 10329 then
        g, h, i, j = c[1][3], "B", c[2][3], c[3][3]
        b =(7874)
      elseif b == 10343 then
        if j > k then
          b = 38140
        else
          b = 63551
        end
      elseif b == 10520 then
        n = o
        b = 6055
      elseif b == 10750 then
        y = y(z, A)
        x = not y
        if x then
          b = 15597
        else
          b =(29602)
        end
      elseif b == 10778 then
        r = 4
        q = o == r
        if q then
          b = 6513
        else
          b = 37739
        end
      elseif b == 11293 then
        if l ~= l then
          b = 27371
        else
          b = 53427
        end
      elseif b == 11364 then
        v = a.c(v(w, x))
        b = 16600
      elseif b == 11555 then
        q = q(r, s, t)
        s, t = c[3][3], 8
        r = s + t
        c[3][3], p = r, q
        b =(37739)
      elseif b == 11640 then
        s = q[7093]
        r = k[s]
        q[7093] = r
        b = 16816
      elseif b == 11762 then
        w, x, y, z, A, B = c[4][3], r, c[5][3], c[6][3], v, 127
        b = 39895
      elseif b == 12076 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 42285
      elseif b == 12290 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 39165
      elseif b == 12313 then
        if g < h then
          b = 21833
        else
          b = 41269
        end
      elseif b == 12810 then
        if v <= 0 then
          b = 54463
        else
          b = 13994
        end
      elseif b == 12980 then
        n, o, p, q, r, s = c[4][3], i, c[5][3], c[6][3], m, 127
        b = 10008
      elseif b == 13208 then
        if l <= 0 then
          b = 50204
        else
          b = 40159
        end
      elseif b == 13512 then
        j = k
        b = 27193
      elseif b == 13615 then
        n = 162
        b = 52131
      elseif b == 13654 then
        if s > t then
          b = 22391
        else
          b = 65451
        end
      elseif b == 13994 then
        x, y, z, A = c[1][3], "B", c[2][3], c[3][3]
        b = 10194
      elseif b == 14008 then
        if t < u then
          b = 15597
        else
          b = 56845
        end
      elseif b == 14036 then
        p, q, r, s = c[1][3], "B", c[2][3], c[3][3]
        b = 40912
      elseif b == 14146 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 33292
      elseif b == 14164 then
        t, u, v, w = c[1][3], "B", c[2][3], c[3][3]
        b = 20682
      elseif b == 14643 then
        p = 173
        o = m >= p
        if o then
          b = 64725
        else
          b = 9549
        end
      elseif b == 14792 then
        o[7093] = p
        b = 45517
      elseif b == 15159 then
        m = m(n)
        n, o, p = 1, l, 1
        if o ~= o then
          b = 19960
        else
          b = 31323
        end
      elseif b == 15240 then
        r, t = c[1][3], "c"
        s, t, u = t.. q, c[2][3], c[3][3]
        b = 31693
      elseif b == 15268 then
        n = 190
        b = 52131
      elseif b == 15597 then
        r = s
        b =(6949)
      elseif b == 15828 then
        if j <= 0 then
          b = 10138
        else
          b = 41738
        end
      elseif b == 15975 then
        k, l, m, n, o, p = c[4][3], f, c[5][3], c[6][3], j, 127
        b = 32492
      elseif b == 15984 then
        i = i(j)
        j, k, l = 1, h, 1
        if k ~= k then
          b = 27371
        else
          b = 60115
        end
      elseif b == 16166 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 41262
      elseif b == 16255 then
        n = 33
        b = 52131
      elseif b == 16419 then
        p = 193
        o = m >= p
        if o then
          b = 63508
        else
          b = 64645
        end
      elseif b == 16600 then
        t = t(u, a.d(v))
        o, u, v, w = t, c[7][3], s, 128
        b = 2657
      elseif b == 16798 then
        q = i[n]
        s, t = q[7093], 0
        r = s ~= t
        if r then
          b = 11640
        else
          b =(16816)
        end
      elseif b == 16816 then
        n = n + p
        if p > 0 then
          b = 32226
        else
          b = 43985
        end
      elseif b == 16851 then
        p(q, r)
        q = 162
        p = n >= q
        if p then
          b = 27846
        else
          b = 663
        end
      elseif b == 17575 then
        n = 196
        b = 52131
      elseif b == 17948 then
        h, i, j, k = 0, 0, 3, 1
        if j ~= j then
          b = 33370
        else
          b = 40054
        end
      elseif b == 17958 then
        p, r = nil, 1
        q = o == r
        if q then
          b = 41384
        else
          b =(626)
        end
      elseif b == 17973 then
        n = 196
        b = 52131
      elseif b == 18189 then
        if p ~= p then
          b = 18953
        else
          b = 29272
        end
      elseif b == 18206 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b =(8840)
      elseif b == 18362 then
        p = p(q, a.d(r))
        k, q, r, s = p, c[7][3], o, 128
        b = 63485
      elseif b == 18380 then
        n = n + p
        if p > 0 then
          b = 6511
        else
          b = 4963
        end
      elseif b == 18706 then
        p = 89
        o = m <= p
        if o then
          b = 27863
        else
          b = 3598
        end
      elseif b == 18744 then
        z = a.c(z(A, B))
        b = 22170
      elseif b == 18878 then
        p = 92
        o = m <= p
        if o then
          b = 15268
        else
          b = 59782
        end
      elseif b == 18953 then
        l = m
        b = 62919
      elseif b == 19023 then
        s = c[10][3]
        r = s[q]
        m[n] = r
        b = 9289
      elseif b == 19289 then
        if r > 0 then
          b = 33812
        else
          b = 52543
        end
      elseif b == 19380 then
        s = "<i"
        r, s, t, u, v = s.. q, c[1][3], "b", c[2][3], c[3][3]
        b =(35054)
      elseif b == 19443 then
        if n > 0 then
          b = 57871
        else
          b = 33438
        end
      elseif b == 19507 then
        s = c[11][3]
        b = 35158
      elseif b == 19952 then
        p = 33
        o = m >= p
        if o then
          b = 1992
        else
          b = 61595
        end
      elseif b == 19960 then
        n, o, p = 1, h, 1
        if o ~= o then
          b = 38052
        else
          b = 45785
        end
      elseif b == 20214 then
        if l > m then
          b = 13512
        else
          b =(21417)
        end
      elseif b == 20280 then
        if i < j then
          b = 33370
        else
          b = 37228
        end
      elseif b == 20415 then
        n = 196
        b = 52131
      elseif b == 20682 then
        t = t(u, v, w)
        v, w = c[3][3], 1
        u = v + w
        c[3][3], s = u, t
        b = 52454
      elseif b == 20708 then
        if j <= 0 then
          b = 35837
        else
          b = 1401
        end
      elseif b == 20896 then
        if p <= 0 then
          b = 2767
        else
          b =(28408)
        end
      elseif b == 21095 then
        if n > o then
          b = 19960
        else
          b = 51308
        end
      elseif b == 21171 then
        if i > 0 then
          b = 38687
        else
          b =(35896)
        end
      elseif b == 21343 then
        o[8077] = p
        b = 45517
      elseif b == 21417 then
        if n ~= n then
          b = 33432
        else
          b = 45708
        end
      elseif b == 21504 then
        if p ~= p then
          b = 34804
        else
          b = 33475
        end
      elseif b == 21591 then
        if t > u then
          b = 15597
        else
          b = 30089
        end
      elseif b == 21810 then
        r = r(s, a.d(t))
        m, s, t, u = r, c[7][3], q, 128
        b =(6561)
      elseif b == 21833 then
        e = f
        b = 10329
      elseif b == 21925 then
        if l < m then
          b = 37011
        else
          b = 57147
        end
      elseif b == 22170 then
        x = x(y, a.d(z))
        s, y, z, A = x, c[7][3], w, 128
        b = 10750
      elseif b == 22176 then
        if i <= 0 then
          b = 12313
        else
          b =(41269)
        end
      elseif b == 22186 then
        o = o(p, q)
        n = not o
        if n then
          b = 38140
        else
          b = 22735
        end
      elseif b == 22313 then
        o[7093] = p
        b = 45517
      elseif b == 22391 then
        q = r
        b = 2408
      elseif b == 22505 then
        p = p(q, r)
        q = 7
        q = i * q
        b = 57199
      elseif b == 22612 then
        o[14676] = p
        q, r, s, t = c[1][3], "b", c[2][3], c[3][3]
        b = 26071
      elseif b == 22735 then
        j = j + l
        if l > 0 then
          b = 29949
        else
          b = 56250
        end
      elseif b == 22850 then
        g = g(h, i, j)
        i = c[3][3]
        h = i + f
        c[3][3], e = h, g
        b = 17948
      elseif b == 23206 then
        q = ""
        b = 19023
      elseif b == 23222 then
        q = 172
        p = n < q
        if p then
          b = 24949
        else
          b = 8651
        end
      elseif b == 23224 then
        if j < k then
          b = 27371
        else
          b = 11293
        end
      elseif b == 23245 then
        if p > q then
          b = 10520
        else
          b = 58064
        end
      elseif b == 23488 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 32400
      elseif b == 23598 then
        p = 60
        o = m >= p
        if o then
          b = 18706
        else
          b = 19952
        end
      elseif b == 23807 then
        n = 172
        b = 52131
      elseif b == 23837 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 21343
      elseif b == 23926 then
        if s < t then
          b = 22391
        else
          b = 62683
        end
      elseif b == 24249 then
        p = p + r
        if r > 0 then
          b = 23245
        else
          b = 58064
        end
      elseif b == 24677 then
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b =(16166)
      elseif b == 24722 then
        if p < q then
          b = 37700
        else
          b = 9762
        end
      elseif b == 24743 then
        if u > 0 then
          b = 712
        else
          b = 42520
        end
      elseif b == 24949 then
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 31733
      elseif b == 25137 then
        o[61336] = p
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 23488
      elseif b == 25426 then
        if p > q then
          b = 10520
        else
          b = 26225
        end
      elseif b == 25608 then
        k = k(l)
        l, m, n = 1, j, 1
        if m ~= m then
          b = 37011
        else
          b = 19443
        end
      elseif b == 25922 then
        p = 64
        o = m <= p
        if o then
          b = 8553
        else
          b = 40588
        end
      elseif b == 26071 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 6387
      elseif b == 26225 then
        if r ~= r then
          b = 57365
        else
          b = 6392
        end
      elseif b == 26226 then
        r = a.c(r(s, t))
        b =(18362)
      elseif b == 26339 then
        o = o(p)
        p, q, r = 1, n, 1
        if q ~= q then
          b = 37700
        else
          b = 19289
        end
      elseif b == 26378 then
        n = 60
        b = 52131
      elseif b == 26385 then
        if n <= 0 then
          b = 21925
        else
          b = 57147
        end
      elseif b == 26635 then
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 64435
      elseif b == 26661 then
        f = g
        b = 42079
      elseif b == 27124 then
        n = 39
        b = 52131
      elseif b == 27193 then
        k, l = c[8][3], j
        b = 25608
      elseif b == 27317 then
        q = 33
        p = n > q
        if p then
          b = 24677
        else
          b = 4645
        end
      elseif b == 27371 then
        k, l, m, n = 0, 0, 3, 1
        if m ~= m then
          b = 13512
        else
          b = 6618
        end
      elseif b == 27598 then
        if n > o then
          b = 18953
        else
          b = 55048
        end
      elseif b == 27846 then
        q = 196
        p = n < q
        if p then
          b = 23222
        else
          b =(36538)
        end
      elseif b == 27863 then
        p = 70
        o = m > p
        if o then
          b = 49214
        else
          b = 8693
        end
      elseif b == 27980 then
        if n < o then
          b = 19960
        else
          b = 42471
        end
      elseif b == 28101 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 37560
      elseif b == 28106 then
        if i < j then
          b = 33370
        else
          b = 32234
        end
      elseif b == 28408 then
        if p ~= p then
          b = 19960
        else
          b = 42471
        end
      elseif b == 28776 then
        if n > o then
          b = 38052
        else
          b = 21504
        end
      elseif b == 29272 then
        r, s, t, u = c[1][3], "B", c[2][3], c[3][3]
        b =(43552)
      elseif b == 29331 then
        w = w(x, y, z)
        y, z = c[3][3], 1
        x = y + z
        c[3][3], v = x, w
        b = 11762
      elseif b == 29519 then
        n = 238
        b = 52131
      elseif b == 29602 then
        t = t + v
        if v > 0 then
          b = 1948
        else
          b = 53056
        end
      elseif b == 29768 then
        if p > q then
          b = 37700
        else
          b = 51676
        end
      elseif b == 29796 then
        m = a.c(m(n, o))
        b = 603
      elseif b == 29949 then
        if j > k then
          b = 38140
        else
          b = 56250
        end
      elseif b == 30089 then
        if v ~= v then
          b = 54463
        else
          b = 12810
        end
      elseif b == 30448 then
        m = m(n, o, p)
        o, p = c[3][3], 1
        n = o + p
        c[3][3], l = n, m
        b = 50080
      elseif b == 30824 then
        if u ~= u then
          b = 22391
        else
          b = 62683
        end
      elseif b == 30980 then
        h, i, j, k = c[1][3], "B", c[2][3], c[3][3]
        b = 10300
      elseif b == 31011 then
        if l <= 0 then
          b = 23224
        else
          b = 11293
        end
      elseif b == 31323 then
        if p > 0 then
          b = 21095
        else
          b = 51308
        end
      elseif b == 31693 then
        r = r(s, t, u)
        t = c[3][3]
        s = t + q
        c[3][3], p = s, r
        b = 37739
      elseif b == 31733 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 3107
      elseif b == 31908 then
        if r <= 0 then
          b = 33317
        else
          b = 19507
        end
      elseif b == 32226 then
        if n > o then
          b = 38052
        else
          b = 43985
        end
      elseif b == 32234 then
        if k ~= k then
          b = 33370
        else
          b = 37228
        end
      elseif b == 32400 then
        o[60458] = p
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 41416
      elseif b == 32492 then
        n = n(o, p)
        o = 7
        o = g * o
        b =(29796)
      elseif b == 32674 then
        o[14676] = p
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 18206
      elseif b == 33003 then
        o[14676] = p
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 36402
      elseif b == 33292 then
        o[14676] = p
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b =(8242)
      elseif b == 33317 then
        if p < q then
          b = 37700
        else
          b = 19507
        end
      elseif b == 33370 then
        g = h
        b = 4021
      elseif b == 33432 then
        if l < m then
          b = 13512
        else
          b =(14036)
        end
      elseif b == 33438 then
        if n ~= n then
          b = 21925
        else
          b =(26385)
        end
      elseif b == 33475 then
        if p <= 0 then
          b = 34804
        else
          b = 16798
        end
      elseif b == 33531 then
        q = 238
        p = n > q
        if p then
          b = 53015
        else
          b = 26635
        end
      elseif b == 33812 then
        if p > q then
          b = 37700
        else
          b = 52543
        end
      elseif b == 34021 then
        p = 99
        o = m > p
        if o then
          b = 14643
        else
          b = 23598
        end
      elseif b == 34152 then
        p = 123
        o = m <= p
        if o then
          b = 55342
        else
          b = 38891
        end
      elseif b == 34204 then
        n = n(o, a.d(p))
        i, o, p, q = n, c[7][3], m, 128
        b = 22186
      elseif b == 34343 then
        n = 162
        b = 52131
      elseif b == 34638 then
        if n <= 0 then
          b = 55326
        else
          b = 46651
        end
      elseif b == 34722 then
        if u <= 0 then
          b = 23926
        else
          b = 62683
        end
      elseif b == 34735 then
        q = 60
        p = n > q
        if p then
          b = 44803
        else
          b = 60396
        end
      elseif b == 34747 then
        if i <= 0 then
          b = 7057
        else
          b = 54490
        end
      elseif b == 34804 then
        if n < o then
          b = 38052
        else
          b =(16798)
        end
      elseif b == 35054 then
        s = s(t, u, v)
        u = c[3][3]
        t = u + q
        c[3][3], p = t, s
        b =(37739)
      elseif b == 35158 then
        s = s()
        o[p] = s
        b = 9840
      elseif b == 35427 then
        if p <= 0 then
          b = 27980
        else
          b = 42471
        end
      elseif b == 35740 then
        if l <= 0 then
          b = 46928
        else
          b = 53427
        end
      elseif b == 35837 then
        if h < i then
          b = 26661
        else
          b = 1401
        end
      elseif b == 35896 then
        if i ~= i then
          b = 12313
        else
          b = 22176
        end
      elseif b == 36131 then
        o[61336] = p
        q, r, s, t = c[1][3], "b", c[2][3], c[3][3]
        b =(55412)
      elseif b == 36161 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b =(45570)
      elseif b == 36276 then
        x = x(y, z)
        w = not x
        if w then
          b = 22391
        else
          b = 40387
        end
      elseif b == 36402 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 36131
      elseif b == 36538 then
        q = 238
        p = n >= q
        if p then
          b = 33531
        else
          b = 62926
        end
      elseif b == 36986 then
        if l < m then
          b = 37011
        else
          b = 51170
        end
      elseif b == 37011 then
        m, n, o, p = 0, 0, 3, 1
        if o ~= o then
          b = 18953
        else
          b =(38334)
        end
      elseif b == 37227 then
        m = m(n, o)
        l = not m
        if l then
          b = 26661
        else
          b = 8264
        end
      elseif b == 37228 then
        m, n, o, p = c[1][3], "B", c[2][3], c[3][3]
        b = 30448
      elseif b == 37504 then
        if n > o then
          b = 19960
        else
          b = 20896
        end
      elseif b == 37557 then
        o[60458] = p
        b = 45517
      elseif b == 37560 then
        o[61336] = p
        b = 45517
      elseif b == 37658 then
        u = u(v, w)
        v = 7
        v = n * v
        b = 55221
      elseif b == 37700 then
        q = {}
        q[20704] = e
        q[37905] = f
        q[48444] = g
        q[20140] = i
        q[2776] = o
        q[16289] = m
        r = 0
        q[26853] = r
        r = 0
        q[47872] = r
        p = q
        return p
      elseif b == 37739 then
        k[l] = p
        b = 51928
      elseif b == 38042 then
        p = ""
        b = 37739
      elseif b == 38052 then
        o, p, q, r = 0, 0, 3, 1
        if q ~= q then
          b = 10520
        else
          b = 53790
        end
      elseif b == 38140 then
        h = i
        b = 1364
      elseif b == 38334 then
        if p > 0 then
          b = 27598
        else
          b = 55048
        end
      elseif b == 38408 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 63522
      elseif b == 38591 then
        h = h(i, j, k)
        j = c[3][3]
        i = j + g
        c[3][3], f = i, h
        b = 40322
      elseif b == 38671 then
        if p ~= p then
          b = 38052
        else
          b = 16798
        end
      elseif b == 38687 then
        if g > h then
          b = 21833
        else
          b = 35896
        end
      elseif b == 38891 then
        n = 141
        b = 52131
      elseif b == 38998 then
        if h > i then
          b = 26661
        else
          b =(20708)
        end
      elseif b == 39141 then
        if k <= 0 then
          b = 20280
        else
          b = 37228
        end
      elseif b == 39165 then
        o[14676] = p
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 43416
      elseif b == 39688 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 37557
      elseif b == 39895 then
        z = z(A, B)
        A = 7
        A = s * A
        b = 43976
      elseif b == 40054 then
        if k > 0 then
          b = 42969
        else
          b = 62146
        end
      elseif b == 40141 then
        if i > j then
          b = 33370
        else
          b = 1274
        end
      elseif b == 40159 then
        n, o, p, q = c[1][3], "B", c[2][3], c[3][3]
        b = 45303
      elseif b == 40322 then
        h, i = {}, 0
        h[20704] = i
        i = 0
        h[37905] = i
        i = 0
        h[48444] = i
        j = {}
        i = j
        h[20140] = i
        j = {}
        i = j
        h[2776] = i
        j = {}
        i = j
        h[16289] = i
        h[26853] = e
        h[47872] = f
        g = h
        return g
      elseif b == 40345 then
        if j > k then
          b = 27371
        else
          b = 1449
        end
      elseif b == 40387 then
        s = s + u
        if u > 0 then
          b = 13654
        else
          b = 65451
        end
      elseif b == 40588 then
        n = 109
        b = 52131
      elseif b == 40912 then
        p = p(q, r, s)
        r, s = c[3][3], 1
        q = r + s
        c[3][3], o = q, p
        b = 44769
      elseif b == 40922 then
        o[14676] = p
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b =(28101)
      elseif b == 41002 then
        r, s, t, u = 0, 0, 3, 1
        if t ~= t then
          b = 22391
        else
          b = 24743
        end
      elseif b == 41262 then
        o[14676] = p
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 10137
      elseif b == 41269 then
        k, l, m, n = c[1][3], "B", c[2][3], c[3][3]
        b = 9450
      elseif b == 41344 then
        o[61336] = p
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 9419
      elseif b == 41357 then
        if n < o then
          b = 38052
        else
          b =(38671)
        end
      elseif b == 41384 then
        q, r, s, t = c[1][3], "<d", c[2][3], c[3][3]
        b =(11555)
      elseif b == 41416 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 61269
      elseif b == 41599 then
        g = g + i
        if i > 0 then
          b = 60189
        else
          b = 34747
        end
      elseif b == 41698 then
        n = a.c(n(o, p))
        b = 51323
      elseif b == 41738 then
        l, m, n, o = c[1][3], "B", c[2][3], c[3][3]
        b = 6411
      elseif b == 42079 then
        h = 0
        g = f == h
        if g then
          b = 51177
        else
          b = 63745
        end
      elseif b == 42147 then
        h, j = c[1][3], "c"
        i, j, k = j.. g, c[2][3], c[3][3]
        b = 38591
      elseif b == 42285 then
        o[14676] = p
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b =(38408)
      elseif b == 42471 then
        s, t, u, v = 0, 0, 3, 1
        if u ~= u then
          b = 15597
        else
          b = 2952
        end
      elseif b == 42520 then
        if u ~= u then
          b = 23926
        else
          b = 34722
        end
      elseif b == 42794 then
        s, u = c[1][3], "c"
        t, u, v = u.. r, c[2][3], c[3][3]
        b = 64141
      elseif b == 42954 then
        s = s(t, u)
        t = 7
        t = l * t
        b = 26226
      elseif b == 42969 then
        if i > j then
          b = 33370
        else
          b = 62146
        end
      elseif b == 43416 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 14792
      elseif b == 43552 then
        r = r(s, t, u)
        t, u = c[3][3], 1
        s = t + u
        c[3][3], q = s, r
        b = 55349
      elseif b == 43976 then
        y = a.c(y(z, A))
        b =(433)
      elseif b == 43985 then
        if p <= 0 then
          b = 41357
        else
          b = 38671
        end
      elseif b == 44175 then
        if j > k then
          b = 27371
        else
          b = 31011
        end
      elseif b == 44197 then
        p = p(q, r, s)
        r, s = c[3][3], 1
        q = r + s
        c[3][3], o = q, p
        b =(17958)
      elseif b == 44698 then
        l = l(m, n)
        k = not l
        if k then
          b = 21833
        else
          b = 41599
        end
      elseif b == 44710 then
        p = 42
        o = m > p
        if o then
          b = 4425
        else
          b = 57942
        end
      elseif b == 44769 then
        p, q, r, s, t, u = c[4][3], k, c[5][3], c[6][3], o, 127
        b = 42954
      elseif b == 44793 then
        f = 1
        e = d == f
        if e then
          b = 62787
        else
          b = 1311
        end
      elseif b == 44801 then
        p = 136
        o = m <= p
        if o then
          b = 20415
        else
          b = 53515
        end
      elseif b == 44803 then
        q, r, s, t = c[1][3], "b", c[2][3], c[3][3]
        b = 23837
      elseif b == 45088 then
        p = 213
        o = m > p
        if o then
          b = 51491
        else
          b = 16419
        end
      elseif b == 45217 then
        p = 138
        o = m > p
        if o then
          b = 13615
        else
          b = 44801
        end
      elseif b == 45303 then
        n = n(o, p, q)
        p, q = c[3][3], 1
        o = p + q
        c[3][3], m = o, n
        b = 12980
      elseif b == 45346 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 40922
      elseif b == 45517 then
        j = j + l
        if l > 0 then
          b = 44175
        else
          b = 31011
        end
      elseif b == 45570 then
        o[61561] = p
        b = 45517
      elseif b == 45708 then
        if n <= 0 then
          b = 33432
        else
          b = 14036
        end
      elseif b == 45785 then
        if p > 0 then
          b = 28776
        else
          b = 21504
        end
      elseif b == 45996 then
        r = r(s, t, u)
        t, u = c[3][3], 1
        s = t + u
        c[3][3], q = s, r
        b = 19380
      elseif b == 46651 then
        if n ~= n then
          b = 13512
        else
          b = 14036
        end
      elseif b == 46787 then
        n = 190
        b = 52131
      elseif b == 46928 then
        if j < k then
          b = 27371
        else
          b = 53427
        end
      elseif b == 47024 then
        o[61561] = p
        b =(45517)
      elseif b == 47348 then
        p = 248
        o = m <= p
        if o then
          b = 26378
        else
          b = 52498
        end
      elseif b == 47553 then
        n = 196
        b = 52131
      elseif b == 47690 then
        p = a.c(p(q, r))
        b = 34204
      elseif b == 47816 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 32674
      elseif b == 48649 then
        if n <= 0 then
          b = 36986
        else
          b = 51170
        end
      elseif b == 48796 then
        if l ~= l then
          b = 38140
        else
          b = 40159
        end
      elseif b == 49214 then
        p = 77
        o = m <= p
        if o then
          b = 17973
        else
          b = 4415
        end
      elseif b == 49250 then
        p = 149
        o = m <= p
        if o then
          b = 45217
        else
          b = 16255
        end
      elseif b == 49337 then
        l = l + n
        if n > 0 then
          b = 1158
        else
          b = 34638
        end
      elseif b == 50080 then
        m, n, o, p, q, r = c[4][3], h, c[5][3], c[6][3], l, 127
        b = 22505
      elseif b == 50100 then
        i, j, k, l = 0, 0, 3, 1
        if k ~= k then
          b = 38140
        else
          b = 3727
        end
      elseif b == 50204 then
        if j < k then
          b = 38140
        else
          b = 40159
        end
      elseif b == 50985 then
        r, s, t, u = c[1][3], "B", c[2][3], c[3][3]
        b = 45996
      elseif b == 51170 then
        if n ~= n then
          b = 37011
        else
          b = 57147
        end
      elseif b == 51177 then
        e = ""
        b = 17948
      elseif b == 51308 then
        if p ~= p then
          b = 27980
        else
          b = 35427
        end
      elseif b == 51323 then
        l = l(m, a.d(n))
        g, m, n, o = l, c[7][3], k, 128
        b =(37227)
      elseif b == 51491 then
        n = 162
        b = 52131
      elseif b == 51676 then
        if r <= 0 then
          b = 24722
        else
          b = 9762
        end
      elseif b == 51928 then
        l = l + n
        if n > 0 then
          b = 4519
        else
          b = 48649
        end
      elseif b == 52009 then
        n = 251
        b = 52131
      elseif b == 52131 then
        p = {}
        p[734] = m
        q = 0
        p[14676] = q
        q = 0
        p[61336] = q
        q = 0
        p[60458] = q
        q = 0
        p[24972] = q
        q = 0
        p[7093] = q
        q = 0
        p[15334] = q
        q = 0
        p[54930] = q
        q = 0
        p[61561] = q
        q = 0
        p[8077] = q
        o, p, q = p, c[9][3], i
        r = o
        b = 16851
      elseif b == 52242 then
        n = n(o, p)
        m = not n
        if m then
          b = 33370
        else
          b = 2717
        end
      elseif b == 52454 then
        t, u, v, w, x, y = c[4][3], o, c[5][3], c[6][3], s, 127
        b = 5102
      elseif b == 52498 then
        n = 60
        b = 52131
      elseif b == 52543 then
        if r ~= r then
          b = 33317
        else
          b = 31908
        end
      elseif b == 53015 then
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 12076
      elseif b == 53056 then
        if v <= 0 then
          b = 14008
        else
          b = 56845
        end
      elseif b == 53339 then
        if j > 0 then
          b = 2631
        else
          b = 63895
        end
      elseif b == 53427 then
        n, o, p, q = c[1][3], "B", c[2][3], c[3][3]
        b = 57495
      elseif b == 53515 then
        n = 172
        b = 52131
      elseif b == 53521 then
        n = 196
        b = 52131
      elseif b == 53790 then
        if r > 0 then
          b = 25426
        else
          b = 26225
        end
      elseif b == 53819 then
        A = A(B, C)
        B = 7
        B = t * B
        b = 18744
      elseif b == 54463 then
        if t < u then
          b = 15597
        else
          b = 13994
        end
      elseif b == 54490 then
        if i ~= i then
          b = 21833
        else
          b = 41269
        end
      elseif b == 54647 then
        n = 238
        b = 52131
      elseif b == 55048 then
        if p ~= p then
          b = 1352
        else
          b =(57685)
        end
      elseif b == 55221 then
        t = a.c(t(u, v))
        b = 21810
      elseif b == 55326 then
        if l < m then
          b = 13512
        else
          b = 46651
        end
      elseif b == 55342 then
        p = 122
        o = m <= p
        if o then
          b = 29519
        else
          b =(17575)
        end
      elseif b == 55349 then
        r, s, t, u, v, w = c[4][3], m, c[5][3], c[6][3], q, 127
        b = 37658
      elseif b == 55412 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 5422
      elseif b == 56227 then
        f = ""
        b = 40322
      elseif b == 56250 then
        if l <= 0 then
          b = 8158
        else
          b = 48796
        end
      elseif b == 56348 then
        o[24972] = p
        b = 45517
      elseif b == 56711 then
        o[14676] = p
        q, r, s, t = c[1][3], "b", c[2][3], c[3][3]
        b = 8023
      elseif b == 56845 then
        if v ~= v then
          b = 15597
        else
          b = 13994
        end
      elseif b == 57147 then
        p, q, r, s = c[1][3], "B", c[2][3], c[3][3]
        b = 44197
      elseif b == 57178 then
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 8975
      elseif b == 57199 then
        o = a.c(o(p, q))
        b = 61442
      elseif b == 57365 then
        if p < q then
          b = 10520
        else
          b = 14164
        end
      elseif b == 57407 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 47024
      elseif b == 57495 then
        n = n(o, p, q)
        p, q = c[3][3], 1
        o = p + q
        c[3][3], m = o, n
        b = 34021
      elseif b == 57553 then
        l, m, n, o, p, q = c[4][3], g, c[5][3], c[6][3], k, 127
        b = 62593
      elseif b == 57685 then
        if p <= 0 then
          b = 1352
        else
          b = 29272
        end
      elseif b == 57871 then
        if l > m then
          b = 37011
        else
          b = 33438
        end
      elseif b == 57940 then
        x, y, z, A, B, C = c[4][3], s, c[5][3], c[6][3], w, 127
        b = 53819
      elseif b == 57942 then
        n = 196
        b = 52131
      elseif b == 57971 then
        p = 248
        o = m < p
        if o then
          b = 62897
        else
          b = 47348
        end
      elseif b == 58064 then
        if r <= 0 then
          b = 6282
        else
          b = 5063
        end
      elseif b == 59782 then
        n = 196
        b = 52131
      elseif b == 60115 then
        if l > 0 then
          b = 40345
        else
          b = 1449
        end
      elseif b == 60189 then
        if g > h then
          b = 21833
        else
          b = 34747
        end
      elseif b == 60391 then
        if s < t then
          b = 22391
        else
          b = 30824
        end
      elseif b == 60396 then
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 12290
      elseif b == 61269 then
        o[24972] = p
        b = 45517
      elseif b == 61442 then
        m = m(n, a.d(o))
        h, n, o, p = m, c[7][3], l, 128
        b = 52242
      elseif b == 61595 then
        p = 29
        o = m <= p
        if o then
          b = 64033
        else
          b = 7570
        end
      elseif b == 62146 then
        if k ~= k then
          b = 20280
        else
          b = 39141
        end
      elseif b == 62593 then
        o = o(p, q)
        p = 7
        p = h * p
        b = 41698
      elseif b == 62683 then
        w, x, y, z = c[1][3], "B", c[2][3], c[3][3]
        b = 29331
      elseif b == 62787 then
        f, g, h, i = 0, 0, 3, 1
        if h ~= h then
          b = 21833
        else
          b = 21171
        end
      elseif b == 62897 then
        n = 196
        b = 52131
      elseif b == 62919 then
        m, n = c[8][3], l
        b = 15159
      elseif b == 62926 then
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 45346
      elseif b == 63485 then
        q = q(r, s)
        p = not q
        if p then
          b = 13512
        else
          b = 49337
        end
      elseif b == 63508 then
        p = 193
        o = m <= p
        if o then
          b = 47553
        else
          b =(46787)
        end
      elseif b == 63522 then
        o[61336] = p
        q, r, s, t = c[1][3], "B", c[2][3], c[3][3]
        b = 2883
      elseif b == 63550 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 56711
      elseif b == 63551 then
        if l ~= l then
          b = 50204
        else
          b = 13208
        end
      elseif b == 63745 then
        g, i = c[1][3], "c"
        h, i, j = i.. f, c[2][3], c[3][3]
        b = 22850
      elseif b == 63895 then
        if j ~= j then
          b = 10138
        else
          b = 15828
        end
      elseif b == 64033 then
        p = 20
        o = m <= p
        if o then
          b = 1906
        else
          b = 8983
        end
      elseif b == 64141 then
        s = s(t, u, v)
        u = c[3][3]
        t = u + r
        c[3][3], q = t, s
        b = 19023
      elseif b == 64435 then
        q = q(r, s, t)
        s, t = c[3][3], 1
        r = s + t
        c[3][3], p = r, q
        b = 33003
      elseif b == 64645 then
        n = 39
        b = 52131
      elseif b == 64725 then
        p = 216
        o = m <= p
        if o then
          b = 45088
        else
          b = 57971
        end
      elseif b == 65451 then
        if u <= 0 then
          b = 60391
        else
          b = 30824
        end
      end
    end
  end
end, f = function(a, b)
  return a.C(a.p(a.n("/wEDAAAIYwEA/wFfAwEgAwEC/x0CAAMCXwMCr9oEACADQE0DwAD/AgEJAACcAfj/AQH7AgL7AwP/+wQEPAIADZX/BZUG+wcFYwj/AgF7AQJ7AQH/IAcCA18FB1//Bgj4CQYUBwb/ByAHAwI8BwP/BvgFCFwBAQX/Rgz4BwnYAU3jBwIGwwZgBstfBwX/PAcBAjwDBRBvPAcSFQioRvsNp88FewEDDaoGwgwN1/gFCgyiDwymCAv/XwkCIAgCAvj/CQzVBwgJPAf/CAs8BxMW+Ar3BhQIE8AIAwIpbwcIRvoSYAECBqCOFIAHRgATgwxAE4sp1hOBCQ4LigMLigYJngsMADwHDBGhCukG5Be1I0oEKi0PogUKPKcHCg0iyg4wnSyrB8wODQlCAwgxZQgvAKv+NOUMAhAQqkfx/1xXiQsOioNC/4rp2j8CBGdh/21lAgRFbnVt/wIFZGVidWcC/wVwY2FsbAIS/2xfZG1zY1hu/0tKanBNaE5F/3pUAgRmaW5k/wIQHZeZYbRF/5T1Sl+eSCym/yQKAhDqOonQ/8wcFbKJlSl//+4exuUCEFBA/w7W2SDlLPsX/8Q0btiWQQIE/3R5cGUCCHVzf2VyZGF0YQBDQH8AAgmIAgHBRGBvAQAFiDaAAgFLIP8CQAECRgBNAfsBAQrvAAABAgCHAgeIU8AD4AZKBhYD9wACFwzArQECAf08DOEDAsECA6P/AxBZAQIDRgCkAkIPQQIPRgWDAwMmBP4SiQQCCkdldFM/ZXJ2aWNlIVAm0cAjzhjAEr8iAhK/JUIEAv8Jd29ya3NwYVgSnzlkEp8FiCVEICVffDfkJUwERm9udEFwACSfSGA9f06MKrcYH1AFPWz/CE1hdGVyaWHxbBifZAI9MADWAXf/QFKqpm4rh4H/LW357hTghq3/DbfEuyrQgNX/quPcPzXT5pj/RGdy//kNem3/3sje03aZDRr/hoVIJxwJTl//HWW7eb0ZDTf/mLD+DHlHWBn/2dvKDNDK76n/joGl8lowGs3/7elvz9eEAf7/5s6ZfA1hzSn/BhptzFxqlnL/sGCBVuD8oyj/PeL5IE5mIIr/B4UHz5CVLIz/aF2MebMpaF//pKV+ZWF92QP/j2IQ/nbFLWn/dnQXLsR/dpr/+BhC+Zg8Igb/pV2TLFXzWir/G2TL4qylFpn/CpdLH7LvCuj/PQTiCE17J83/hJtV9iMMIXP/7H96XGzvO5IDDac")), b)
end, o = function(_, a)
  return function(ca)
    local f = a[1][3][ca]
    if f then
      return f
    end
    local G, ba = 1, {}
    local Y = ""
    while G <= #ca do
      local S = a[2][3](ca, G)
      G = G + 1
      for i = 1, 8 do
        local _a = nil
        if a[3][3](S, 1) ~= 0 then
          if G <= #ca then
            _a = a[4][3](ca, G, G)
            G = G + 1
          end
        else
          if G + 1 <= #ca then
            local L = a[5][3](">I2", ca, G)
            G = G + 2
            local P = #Y - a[6][3](L, 5)
            local Q = a[3][3](L, 31) + 3
            _a = a[4][3](Y, P, P + Q - 1)
          end
        end
        S = a[6][3](S, 1)
        if _a then
          ba[#ba + 1] = _a
          Y = a[4][3](Y.. _a,-2048)
        end
      end
    end
    local ea = a[7][3](ba)
    a[1][3][ca] = ea
    return ea
  end
end, a = bit32.bxor, d =(function()
  local function m(i, j, k)
    if j > k then
      return
    end
    return i[j], m(i, j + 1, k)
  end
  return function(o)
    return m(o[1], 1, o[2])
  end
end)()}):H(...)
