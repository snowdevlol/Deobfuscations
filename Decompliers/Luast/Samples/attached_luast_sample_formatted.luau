-- Deobfuscated by Arena Deobfuscations (Luast Deobfuscation)
local playersService
local Arena2
local getSummary
local refresh
local Arena5
local generateReport
local tweenServiceService
local Arena8
local Arena9
local Arena10
local Arena11
local Arena12
local Arena13
local Arena14
local Arena15
local start
local getStatistics
local Arena18
local Arena23 = function(Arena19, Arena20, Arena21, Arena22)
  Arena14.PlayerData[Arena19.UserId] = nil
  Arena14.Cache[Arena19.Name] = nil
end
local Arena48 = function(Arena24, Arena25, Arena26)
  local Arena27, Arena28, Arena29, Arena30, Arena31 = nil, nil, nil, nil, nil
  local Arena32 = nil
  Arena32 = 0
  Arena27 = {}
  local Arena33 = getSummary
  Arena29 = false
  for Arena34, Arena35 in Arena33(Arena24) do
    Arena30 = Arena34
    Arena31 = Arena35
    local Arena36 = Arena30
    local Arena37 = Arena31
    local Arena38 = nil
    Arena38 = 4
    while true do
      if Arena38 < 3 then
        if Arena38 < 1 then
          Arena27[Arena36] = Arena37
          Arena38 = 1
        elseif Arena38 < 2 then
          Arena38 = 2
          else
          break
        end
      elseif Arena38 < 4 then
        Arena27[Arena36] = Arena8(Arena37)
        Arena38 = 1
      elseif Arena38 < 5 then
        Arena38 = if (function(Arena39, Arena40, Arena41, Arena42)
          if type(Arena39) ~= "string" then
            return false
          end
          if #Arena39 ~= Arena40 then
            return false
          end
          local Arena43 = 5381
          local Arena44 = buffer.fromstring(Arena39)
          local Arena45 = 0
          while true do
            if Arena45 <= Arena40 - 4 then
              local Arena46 = buffer.readu32(Arena44, Arena45)
              Arena43 = bit32.bxor(Arena43, Arena46)
              Arena43 = bit32.band(Arena43 * 33, 4294967295)
              Arena45 = Arena45 + 4
              else
              break
            end
          end
          while true do
            if Arena45 < Arena40 then
              local Arena47 = buffer.readu8(Arena44, Arena45)
              Arena43 = bit32.bxor(Arena43, Arena47)
              Arena43 = bit32.band(Arena43 * 33, 4294967295)
              Arena45 = Arena45 + 1
              else
              break
            end
          end
          if Arena43 ~= Arena41 then
            return false
          end
          return Arena39 == Arena42
        end)(type(Arena37), 5, 248602996, "table")
        then 3
          else 0
          else
          Arena29 = true
          Arena38 = 2
        end
      end
      if Arena29 then
        break
      end
    end
    return Arena27
  end
  local pairsRef = pairs
  local printRef = print
  local Arena52 = function()
    local Arena51 = nil
    Arena51 = 2
    while true do
      Arena51 = 10851 - Arena51
      if Arena51 < 8312 then
        break
      elseif Arena51 < 10849 then
        if Arena51 < 9368 then
          break
        elseif Arena51 < 10848 then
          break
          else
          Arena14.Running = false
          Arena5()
          Arena15("System stopped")
          return true
        end
      elseif Arena51 < 10851 then
        if Arena51 < 10850 then
          Arena51 = if not Arena14.Running then 0 else 3
            else
            break
          end
        elseif Arena51 < 11613 then
          if Arena51 == 10851 then
            return false
            else
            Arena51 = 1572
            continue
          end
          else
          break
        end
      end
    end
    local pcallRef = pcall
    local Arena64 = function(Arena54, Arena55, Arena56)
      local Arena57 = playersService:GetPlayers()
      table.sort(Arena57, function(Arena58, Arena59, Arena60)
        local Arena61 = Arena58.Name
        local Arena62 = Arena61:lower()
        local Arena63 = Arena59.Name
        return Arena62 < Arena63:lower()
      end)
      return Arena57
    end
    local Arena77 = function(Arena65, Arena66, Arena67, Arena68, Arena69, Arena70)
      local Arena71, Arena72, Arena73 = nil, nil, nil
      local Arena74 = nil
      Arena74 = 0
      while true do
        Arena74 += 4268
        if Arena74 < 4273 then
          if Arena74 < 4269 then
            if Arena74 < 4016 then
              break
            elseif Arena74 < 4268 then
              break
            elseif Arena74 == 4268 then
              Arena74 = if not Arena65 then 2 else 3
                else
                Arena74 = 1448
                continue
              end
            elseif Arena74 < 4271 then
              if Arena74 < 4270 then
                Arena72 = 0.5
                Arena74 = 5
              elseif Arena74 == 4270 then
                return nil
                else
                Arena74 = 9041
                continue
              end
            elseif Arena74 < 4272 then
              if Arena74 == 4271 then
                Arena71 = Arena21.new
                Arena72 = Arena67
                Arena74 = if Arena72 then 5 else 1
                  else
                  Arena74 = 10426
                  continue
                end
                else
                break
              end
            elseif Arena74 < 9041 then
              if Arena74 < 6863 then
                if Arena74 < 6802 then
                  if Arena74 == 4273 then
                    local Arena75 = Arena28.EasingStyle.Quad
                    local Arena76 = Arena28.EasingDirection.Out
                    Arena73 = Arena71(Arena72, Arena75, Arena76)
                    Arena71 = tweenServiceService:Create(Arena65, Arena73, Arena66)
                    Arena71:Play()
                    return Arena71
                    else
                    break
                  end
                  else
                  break
                end
                else
                break
              end
              else
              break
            end
          end
        end
        local Arena102 = function(Arena78, Arena79, Arena80)
          local Arena81, Arena82, Arena83, Arena84, Arena85, Arena86, Arena87, Arena88, Arena89 =
          nil, nil, nil, nil, nil, nil, nil, nil, nil
          local Arena90 = nil
          Arena90 = 0
          while true do
            Arena90 = (Arena90 * 14271 + 9732) % 16384
            if Arena90 < 5649 then
              if Arena90 < 5506 then
                if Arena90 < 2383 then
                  if Arena90 < 1280 then
                    break
                  elseif Arena90 == 1280 then
                    Arena82.NewestAccount = 0
                    Arena90 = 3
                    else
                    break
                  end
                elseif Arena90 < 3393 then
                  break
                elseif Arena90 == 3393 then
                  return Arena82
                  else
                  break
                end
                else
                break
              end
            elseif Arena90 < 9732 then
              if Arena90 < 8412 then
                if Arena90 < 7619 then
                  break
                elseif Arena90 == 7619 then
                  Arena82.AverageAccountAge = Arena81 / Arena82.TotalPlayers
                  Arena90 = 3
                  else
                  break
                end
                else
                break
              end
            elseif Arena90 < 11401 then
              if Arena90 == 9732 then
                Arena81 = 0
                local Arena92 = math.huge
                local Arena93 = {}
                Arena82 = {
                TotalPlayers = 0,
                AverageAccountAge = 0,
                OldestAccount = 0,
                NewestAccount = Arena92,
                Teams = Arena93,
                }
                Arena93 = Arena27
                Arena92 = Arena10
                Arena87 = false
                for Arena97, Arena98 in Arena93(Arena92()) do
                  Arena88 = Arena97
                  Arena89 = Arena98
                  local Arena99 = Arena88
                  local Arena100 = Arena89
                  local Arena101 = nil
                  Arena101 = 1
                  while true do
                    if Arena101 < 3 then
                      if Arena101 < 1 then
                        Arena85 = 0
                        Arena101 = 3
                      elseif Arena101 < 2 then
                        Arena83 = Arena18(Arena100)
                        Arena101 = if Arena83 then 5 else 2
                          else
                          Arena101 = 6
                        end
                      elseif Arena101 < 5 then
                        if Arena101 < 4 then
                          Arena83[Arena84] = Arena85 + 1
                          Arena101 = 2
                          else
                          Arena87 = true
                          Arena101 = 6
                        end
                      elseif Arena101 < 6 then
                        Arena82.TotalPlayers = Arena82.TotalPlayers + 1
                        Arena81 += Arena83.AccountAge
                        Arena82.OldestAccount = math.max(Arena82.OldestAccount, Arena83.AccountAge)
                        Arena82.NewestAccount = math.min(Arena82.NewestAccount, Arena83.AccountAge)
                        Arena84 = Arena83.Team
                        Arena83 = Arena82.Teams
                        Arena85 = Arena82.Teams[Arena84]
                        Arena101 = if Arena85 then 3 else 0
                          else
                          break
                        end
                      end
                      if Arena87 then
                        break
                      end
                    end
                    Arena90 = if Arena82.TotalPlayers > 0 then 1 else 4
                      else
                      Arena90 = 8412
                      continue
                    end
                    else
                    break
                  end
                end
              end
              local Arena104 = function()
                local Arena103 = getStatistics()
                return string.format(
                "Players: %s | Average Account Age: %s days | Updates: %s",
                Arena12(Arena103.TotalPlayers),
                Arena12(Arena103.AverageAccountAge),
                Arena12(Arena14.UpdateCount)
                )
              end
              local cFrameRef = CFrame
              local getServiceRef = game.GetService
              local Arena110 = function(Arena107)
                local Arena108 = nil
                local Arena109 = nil
                Arena109 = 5
                while true do
                  Arena109 = 61 - Arena109
                  if Arena109 < 60 then
                    if Arena109 < 53 then
                      if Arena109 < 49 then
                        if Arena109 < 47 then
                          break
                        elseif Arena109 < 48 then
                          return "Beginner"
                          else
                          return "Experienced"
                        end
                      elseif Arena109 < 51 then
                        if Arena109 < 50 then
                          if Arena109 == 49 then
                            Arena109 = 10
                            else
                            Arena109 = 59
                            continue
                          end
                        elseif Arena109 == 50 then
                          Arena109 = if Arena108 >= 90 then 7 else 6
                            else
                            Arena109 = 8446
                            continue
                          end
                        elseif Arena109 < 52 then
                          Arena109 = 9
                          else
                          Arena109 = 14
                        end
                      elseif Arena109 < 56 then
                        if Arena109 < 54 then
                          break
                        elseif Arena109 < 55 then
                          if Arena109 == 54 then
                            return "Regular"
                            else
                            Arena109 = 3560
                            continue
                          end
                          else
                          Arena109 = if Arena108 >= 30 then 0 else 12
                          end
                        elseif Arena109 < 58 then
                          if Arena109 < 57 then
                            if Arena109 == 56 then
                              Arena109 = if not Arena107 then 1 else 2
                                else
                                Arena109 = 3560
                                continue
                              end
                              else
                              Arena109 = if Arena108 >= 365 then 13 else 11
                              end
                            elseif Arena109 < 59 then
                              if Arena109 == 58 then
                                return "Veteran"
                                else
                                Arena109 = 50
                                continue
                              end
                            elseif Arena109 == 59 then
                              Arena108 = Arena107.AccountAge
                              Arena109 = if Arena108 >= 1000 then 3 else 4
                                else
                                Arena109 = 13330
                                continue
                              end
                            elseif Arena109 < 8465 then
                              if Arena109 < 3560 then
                                if Arena109 < 61 then
                                  if Arena109 == 60 then
                                    return "Unknown"
                                    else
                                    Arena109 = 13330
                                    continue
                                  end
                                elseif Arena109 < 2230 then
                                  if Arena109 == 61 then
                                    return "New"
                                    else
                                    break
                                  end
                                  else
                                  break
                                end
                                else
                                break
                              end
                              else
                              break
                            end
                          end
                        end
                        local Arena126 = function()
                          local Arena111 = table.insert
                          local Arena118 = playersService.PlayerAdded:Connect(function(Arena112, Arena113, Arena114, Arena115)
                            local Arena116 = Arena112.Name
                            Arena15("Player joined: %s", Arena116)
                            Arena2(Arena112)
                          end)
                          local Arena125 = playersService.PlayerRemoving:Connect(function(Arena119, Arena120, Arena121, Arena122)
                            local Arena123 = Arena119.Name
                            Arena15("Player left: %s", Arena123)
                            Arena9(Arena119)
                          end)
                          Arena111(Arena14.Connections, Arena118)
                          Arena111(Arena14.Connections, Arena125)
                        end
                        local Arena142 = function(Arena127)
                          local Arena128, Arena129, Arena130, Arena131, Arena132, Arena133 = nil, nil, nil, nil, nil, nil
                          local Arena134 = nil
                          Arena134 = 0
                          Arena128 = {}
                          local Arena135 = Arena27
                          local Arena136 = Arena10
                          Arena131 = false
                          for Arena137, Arena138 in Arena135(Arena136()) do
                            Arena132 = Arena137
                            Arena133 = Arena138
                            local Arena139 = Arena132
                            local Arena140 = Arena133
                            local Arena141 = nil
                            Arena141 = 0
                            while true do
                              if Arena141 < 2 then
                                if Arena141 < 1 then
                                  Arena129 = Arena2(Arena140)
                                  Arena141 = if Arena129 then 1 else 3
                                    else
                                    Arena128[Arena139] = {
                                    Name = Arena129.Name,
                                    DisplayName = Arena129.DisplayName,
                                    UserId = Arena129.UserId,
                                    Rank = Arena11(Arena140),
                                    AccountAge = Arena129.AccountAge,
                                    }
                                    Arena141 = 3
                                  end
                                elseif Arena141 < 3 then
                                  break
                                elseif Arena141 < 4 then
                                  Arena141 = 2
                                  else
                                  Arena131 = true
                                  Arena141 = 2
                                end
                              end
                              if Arena131 then
                                break
                              end
                            end
                            return Arena128
                          end
                          local Arena158 = function(Arena143, Arena144, Arena145)
                            local Arena146, Arena147, Arena148, Arena149 = nil, nil, nil, nil
                            local Arena150 = nil
                            Arena150 = 1
                            while true do
                              Arena150 = 16203 - Arena150
                              if Arena150 < 16203 then
                                if Arena150 < 16202 then
                                  break
                                elseif Arena150 == 16202 then
                                  local Arena151 = Arena27
                                  local Arena152 = Arena14.Connections
                                  Arena147 = false
                                  for Arena153, Arena154 in Arena151(Arena152) do
                                    Arena148 = Arena153
                                    Arena149 = Arena154
                                    local Arena155 = Arena148
                                    local Arena156 = Arena149
                                    local Arena157 = nil
                                    Arena157 = 4
                                    while true do
                                      if Arena157 < 2 then
                                        if Arena157 < 1 then
                                          Arena157 = 2
                                          else
                                          Arena147 = true
                                          Arena157 = 2
                                        end
                                      elseif Arena157 < 3 then
                                        break
                                      elseif Arena157 < 4 then
                                        Arena156:Disconnect()
                                        Arena157 = 0
                                        else
                                        Arena157 = if Arena156.Connected then 3 else 0
                                        end
                                      end
                                      if Arena147 then
                                        break
                                      end
                                    end
                                    table.clear(Arena14.Connections)
                                    Arena150 = 0
                                    else
                                    Arena150 = 1012
                                    continue
                                  end
                                  else
                                  break
                                end
                              end
                            end
                            local newRef = TweenInfo.new
                            local Arena161 = function()
                              local Arena160 = nil
                              Arena160 = 2
                              while true do
                                Arena160 = 11894 - Arena160
                                if Arena160 < 11891 then
                                  break
                                elseif Arena160 < 11894 then
                                  if Arena160 < 11892 then
                                    return false
                                  elseif Arena160 < 11893 then
                                    if Arena160 == 11892 then
                                      Arena160 = if Arena14.Running then 3 else 1
                                        else
                                        Arena160 = 2459
                                        continue
                                      end
                                    elseif Arena160 == 11893 then
                                      Arena14.Running = true
                                      refresh()
                                      Arena13()
                                      Arena15("System started")
                                      return true
                                      else
                                      Arena160 = 10847
                                      continue
                                    end
                                    else
                                    break
                                  end
                                end
                              end
                              local Arena167 = function(Arena162)
                                local Arena163, Arena164, Arena165 = nil, nil, nil
                                local Arena166 = nil
                                Arena166 = 4
                                while true do
                                  Arena166 = 2701 - Arena166
                                  if Arena166 < 3665 then
                                    if Arena166 < 2698 then
                                      if Arena166 < 2696 then
                                        break
                                      elseif Arena166 < 2697 then
                                        break
                                        else
                                        Arena163 = start()
                                        Arena166 = if not Arena163 then 3 else 0
                                        end
                                      elseif Arena166 < 2700 then
                                        if Arena166 < 2699 then
                                          if Arena166 == 2698 then
                                            return false
                                            else
                                            Arena166 = 2697
                                            continue
                                          end
                                          else
                                          Arena163 = "Unavailable"
                                          Arena166 = 1
                                        end
                                      elseif Arena166 < 2701 then
                                        if Arena166 == 2700 then
                                          printRef("Report:", Arena163)
                                          return true
                                          else
                                          Arena166 = 2699
                                          continue
                                        end
                                      elseif Arena166 == 2701 then
                                        Arena163 = refresh()
                                        Arena164 = getSummary()
                                        Arena165 = generateReport()
                                        printRef("System initialized")
                                        printRef("Player count:", Arena163)
                                        printRef("Summary:", Arena164)
                                        Arena163 = Arena165
                                        Arena166 = if Arena163 then 1 else 2
                                          else
                                          break
                                        end
                                        else
                                        break
                                      end
                                    end
                                  end
                                  local Arena184 = function(Arena168, Arena169, Arena170)
                                    local Arena171, Arena172, Arena173, Arena174, Arena175, Arena176 = nil, nil, nil, nil, nil, nil
                                    local Arena177 = nil
                                    Arena177 = 8
                                    while true do
                                      Arena177 = 6402 - Arena177
                                      if Arena177 < 6399 then
                                        if Arena177 < 6396 then
                                          if Arena177 < 6394 then
                                            if Arena177 < 5318 then
                                              break
                                            elseif Arena177 < 5490 then
                                              break
                                            elseif Arena177 < 6393 then
                                              break
                                            elseif Arena177 == 6393 then
                                              Arena177 = 6
                                              else
                                              Arena177 = 6401
                                              continue
                                            end
                                          elseif Arena177 < 6395 then
                                            Arena171 = tostring(math.floor(Arena168))
                                            Arena177 = 3
                                          elseif Arena177 == 6395 then
                                            Arena177 = 6
                                            else
                                            Arena177 = 6398
                                            continue
                                          end
                                        elseif Arena177 < 6398 then
                                          if Arena177 < 6397 then
                                            if Arena177 == 6396 then
                                              return Arena171
                                              else
                                              Arena177 = 6400
                                              continue
                                            end
                                          elseif Arena177 == 6397 then
                                            Arena177 = 3
                                            else
                                            Arena177 = 5318
                                            continue
                                          end
                                        elseif Arena177 == 6398 then
                                          Arena177 = 5
                                          else
                                          Arena177 = 5490
                                          continue
                                        end
                                      elseif Arena177 < 6401 then
                                        if Arena177 < 6400 then
                                          Arena177 = if true then 1 else 6
                                          elseif Arena177 == 6400 then
                                            Arena172, Arena173 = string.gsub(Arena171, "^(-?%d+)(%d%d%d)", "%1,%2")
                                            Arena171 = Arena172
                                            Arena176 = if (function(Arena178, Arena179)
                                              if type(Arena178) ~= "number" then
                                                return false
                                              end
                                              if Arena178 % 1 ~= 0 then
                                                return false
                                              end
                                              local Arena180 = Arena178 < -2147483648
                                              if Arena180 then
                                                else
                                                Arena180 = Arena178 > 2147483647
                                              end
                                              if Arena180 then
                                                return false
                                              end
                                              local Arena181 = Arena178
                                              Arena181 = bit32.bxor(Arena181, 1540483477)
                                              Arena181 = bit32.band(Arena181 * 403 + bit32.lshift(Arena181, 24), 4294967295)
                                              Arena181 = bit32.bxor(Arena181, bit32.rshift(Arena181, 13))
                                              return Arena181 == Arena179
                                            end)(Arena173, 544454170)
                                            then 1
                                              else 0
                                              local Arena182 = 1 - Arena176
                                              Arena174 = 1923 * Arena176 + 3905 * Arena182
                                              Arena182 = 1 - Arena176
                                              Arena175 = 335 * Arena176 + 1735 * Arena182
                                              Arena182 = 16777213
                                              local Arena183 = Arena174 * Arena175
                                              Arena177 = if (Arena174 * 1731 + Arena175 * 2768 + Arena183) % Arena182 == 4900198 then 9 else 4
                                                else
                                                Arena177 = 6401
                                                continue
                                              end
                                            elseif Arena177 < 6402 then
                                              if Arena177 == 6401 then
                                                Arena177 = if true then 2 else 7
                                                  else
                                                  Arena177 = 15603
                                                  continue
                                                end
                                                else
                                                break
                                              end
                                            end
                                          end
                                          local tweenInfoRef = TweenInfo
                                          local Arena190 = function(Arena186, Arena187)
                                            local Arena188 = nil
                                            local Arena189 = nil
                                            Arena189 = 0
                                            while true do
                                              Arena189 = bit32.bxor(Arena189, 1924)
                                              if Arena189 < 5149 then
                                                if Arena189 < 1927 then
                                                  if Arena189 < 1925 then
                                                    if Arena189 == 1924 then
                                                      Arena188 = Arena18(Arena186)
                                                      Arena189 = if Arena188 then 2 else 1
                                                        else
                                                        break
                                                      end
                                                    elseif Arena189 < 1926 then
                                                      if Arena189 == 1925 then
                                                        return Arena188
                                                        else
                                                        Arena189 = 6266
                                                        continue
                                                      end
                                                    elseif Arena189 == 1926 then
                                                      Arena14.PlayerData[Arena186.UserId] = Arena188
                                                      Arena14.Cache[Arena186.Name] = os.time()
                                                      Arena189 = 1
                                                      else
                                                      Arena189 = 15511
                                                      continue
                                                    end
                                                    else
                                                    break
                                                  end
                                                  else
                                                  break
                                                end
                                              end
                                            end
                                            local infoRef = debug.info
                                            local Arena218 = function(Arena192, Arena193)
                                              local Arena194, Arena195, Arena196, Arena197, Arena198, Arena199 = nil, nil, nil, nil, nil, nil
                                              local Arena200 = nil
                                              Arena200 = 2
                                              while true do
                                                Arena200 = 8216 - Arena200
                                                if Arena200 < 8216 then
                                                  if Arena200 < 8215 then
                                                    if Arena200 < 3815 then
                                                      break
                                                    elseif Arena200 < 8213 then
                                                      break
                                                    elseif Arena200 < 8214 then
                                                      if Arena200 == 8213 then
                                                        return nil
                                                        else
                                                        Arena200 = 8214
                                                        continue
                                                      end
                                                    elseif Arena200 == 8214 then
                                                      Arena200 = if not (function(Arena201, Arena202, Arena203, Arena204)
                                                        if type(Arena201) ~= "string" then
                                                          return false
                                                        end
                                                        if #Arena201 ~= Arena202 then
                                                          return false
                                                        end
                                                        local Arena205 = 5381
                                                        local Arena206 = buffer.fromstring(Arena201)
                                                        local Arena207 = 0
                                                        while true do
                                                          if Arena207 <= Arena202 - 4 then
                                                            local Arena208 = buffer.readu32(Arena206, Arena207)
                                                            Arena205 = bit32.bxor(Arena205, Arena208)
                                                            Arena205 = bit32.band(Arena205 * 33, 4294967295)
                                                            Arena207 = Arena207 + 4
                                                            else
                                                            break
                                                          end
                                                        end
                                                        while true do
                                                          if Arena207 < Arena202 then
                                                            local Arena209 = buffer.readu8(Arena206, Arena207)
                                                            Arena205 = bit32.bxor(Arena205, Arena209)
                                                            Arena205 = bit32.band(Arena205 * 33, 4294967295)
                                                            Arena207 = Arena207 + 1
                                                            else
                                                            break
                                                          end
                                                        end
                                                        if Arena205 ~= Arena203 then
                                                          return false
                                                        end
                                                        return Arena201 == Arena204
                                                      end)(type(Arena192), 6, 2175009567, "string")
                                                      then 3
                                                        else 0
                                                        else
                                                        Arena200 = 11284
                                                        continue
                                                      end
                                                      else
                                                      break
                                                    end
                                                  elseif Arena200 < 8823 then
                                                    if Arena200 == 8216 then
                                                      Arena194 = Arena192:lower()
                                                      local Arena210 = Arena27
                                                      local Arena211 = playersService
                                                      local Arena212 = Arena211.GetPlayers
                                                      Arena197 = false
                                                      for Arena213, Arena214 in Arena210(Arena212(Arena211)) do
                                                        Arena198 = Arena213
                                                        Arena199 = Arena214
                                                        local Arena215 = Arena198
                                                        local Arena216 = Arena199
                                                        local Arena217 = nil
                                                        Arena217 = 4
                                                        while true do
                                                          if Arena217 < 3 then
                                                            if Arena217 < 1 then
                                                              Arena197 = true
                                                              Arena217 = 1
                                                            elseif Arena217 < 2 then
                                                              break
                                                              else
                                                              return Arena216
                                                            end
                                                          elseif Arena217 < 5 then
                                                            if Arena217 < 4 then
                                                              return Arena216
                                                              else
                                                              Arena195 = Arena216.Name
                                                              Arena217 = if Arena195:lower() == Arena194 then 2 else 6
                                                              end
                                                            elseif Arena217 < 6 then
                                                              Arena217 = 1
                                                              else
                                                              Arena195 = Arena216.DisplayName
                                                              Arena217 = if Arena195:lower() == Arena194 then 3 else 5
                                                              end
                                                            end
                                                            if Arena197 then
                                                              break
                                                            end
                                                          end
                                                          return nil
                                                          else
                                                          Arena200 = 13895
                                                          continue
                                                        end
                                                        else
                                                        break
                                                      end
                                                    end
                                                  end
                                                  local lenRef = utf8.len
                                                  local Arena234 = function()
                                                    local Arena220, Arena221, Arena222, Arena223, Arena224 = nil, nil, nil, nil, nil
                                                    local Arena225 = nil
                                                    Arena225 = 0
                                                    Arena220 = Arena10()
                                                    local Arena226 = Arena27
                                                    Arena222 = false
                                                    for Arena227, Arena228 in Arena226(Arena220) do
                                                      Arena223 = Arena227
                                                      Arena224 = Arena228
                                                      local Arena229 = Arena223
                                                      local Arena230 = Arena224
                                                      local Arena231 = nil
                                                      Arena231 = 1
                                                      while true do
                                                        if Arena231 < 1 then
                                                          Arena222 = true
                                                          Arena231 = 2
                                                        elseif Arena231 < 2 then
                                                          Arena2(Arena230)
                                                          Arena231 = 2
                                                          else
                                                          break
                                                        end
                                                      end
                                                      if Arena222 then
                                                        break
                                                      end
                                                    end
                                                    Arena14.UpdateCount = Arena14.UpdateCount + 1
                                                    Arena226 = #Arena220
                                                    local Arena232 = Arena14.UpdateCount
                                                    Arena15("Updated %d players. Update #%d", Arena226, Arena232)
                                                    return #Arena220
                                                  end
                                                  local ipairsRef = ipairs
                                                  local enumRef = Enum
                                                  local unpackRef = unpack
                                                  local gameRef = game
                                                  local Arena239, httpServiceService, runServiceService, Arena242, replicatedStorageService, Arena244, localPlayer, Arena246, stop, findPlayer, getPlayers, Arena250, Arena251, Arena252 =
                                                  nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil
                                                  playersService, runServiceService, tweenServiceService, replicatedStorageService, httpServiceService, localPlayer, Arena239, Arena14, Arena15, Arena8, Arena12, Arena18, Arena2, Arena9, Arena10, getStatistics, Arena242, Arena244, generateReport, refresh, Arena13, Arena5, start, stop, getSummary, findPlayer, Arena11, getPlayers, Arena246 =
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil,
                                                  nil
                                                  playersService = gameRef:GetService("Players")
                                                  do
                                                    local Arena254 = gameRef
                                                    runServiceService = Arena254:GetService("RunService")
                                                    Arena254 = gameRef
                                                    tweenServiceService = Arena254:GetService("TweenService")
                                                  end
                                                  do
                                                    local Arena255 = gameRef
                                                    replicatedStorageService = Arena255:GetService("ReplicatedStorage")
                                                    Arena255 = gameRef
                                                    httpServiceService = Arena255:GetService("HttpService")
                                                  end
                                                  localPlayer = playersService.LocalPlayer
                                                  Arena239 = {
                                                  Enabled = true,
                                                  Debug = false,
                                                  MaxPlayers = 100,
                                                  UpdateInterval = 1,
                                                  Version = "1.0.0",
                                                  Theme = "Dark",
                                                  Settings = { ShowNames = true, ShowStats = true, AutoUpdate = true },
                                                  }
                                                  Arena14 = { Running = false, Connections = {}, PlayerData = {}, Cache = {}, UpdateCount = 0 }
                                                  Arena8 = Arena48
                                                  local Arena256
                                                  do
                                                    Arena252 = if 1948 * 127608907 + 5 + 3 <= 1948 * 127608907 + 5 + 3 + 6 then 1 else 0
                                                      local Arena257 = 1 - Arena252
                                                      Arena250 = 492 * Arena252 + 102 * Arena257
                                                      Arena257 = 1 - Arena252
                                                      Arena251 = 55 * Arena252 + 1460 * Arena257
                                                      Arena257 = 16777213
                                                      local Arena258 = Arena250 * Arena251
                                                      Arena256 = (Arena250 * 3565 + Arena251 * 245 + Arena258) % Arena257 == 1794515
                                                    end
                                                    if Arena256 then
                                                      do
                                                        Arena12 = Arena184
                                                        Arena18 = function(Arena259)
                                                          local Arena260, Arena261 = nil, nil
                                                          local Arena262 = nil
                                                          Arena262 = 4
                                                          while true do
                                                            Arena262 += 199
                                                            if Arena262 < 204 then
                                                              if Arena262 < 201 then
                                                                if Arena262 < 199 then
                                                                  break
                                                                elseif Arena262 < 200 then
                                                                  return Arena261
                                                                  else
                                                                  break
                                                                end
                                                              elseif Arena262 < 202 then
                                                                Arena260, Arena261 = pcallRef(function()
                                                                  local name, displayName, userId, accountAge, Arena267, team = nil, nil, nil, nil, nil, nil
                                                                  local Arena269 = nil
                                                                  Arena269 = 0
                                                                  while true do
                                                                    Arena269 = 5388 - Arena269
                                                                    if Arena269 < 5386 then
                                                                      if Arena269 < 3753 then
                                                                        break
                                                                      elseif Arena269 < 5384 then
                                                                        if Arena269 < 5383 then
                                                                          break
                                                                        elseif Arena269 == 5383 then
                                                                          team = Arena267
                                                                          Arena269 = if team then 1 else 4
                                                                            else
                                                                            Arena269 = 1266
                                                                            continue
                                                                          end
                                                                        elseif Arena269 < 5385 then
                                                                          if Arena269 == 5384 then
                                                                            team = "None"
                                                                            Arena269 = 1
                                                                            else
                                                                            Arena269 = 3753
                                                                            continue
                                                                          end
                                                                          else
                                                                          break
                                                                        end
                                                                      elseif Arena269 < 6874 then
                                                                        if Arena269 < 5388 then
                                                                          if Arena269 < 5387 then
                                                                            Arena267 = Arena259.Team.Name
                                                                            Arena269 = 5
                                                                            else
                                                                            return {
                                                                            Name = name,
                                                                            DisplayName = displayName,
                                                                            UserId = userId,
                                                                            AccountAge = accountAge,
                                                                            Team = team,
                                                                            }
                                                                          end
                                                                        elseif Arena269 < 6073 then
                                                                          if Arena269 == 5388 then
                                                                            name = Arena259.Name
                                                                            displayName = Arena259.DisplayName
                                                                            userId = Arena259.UserId
                                                                            accountAge = Arena259.AccountAge
                                                                            Arena267 = Arena259.Team
                                                                            Arena269 = if Arena267 then 2 else 5
                                                                              else
                                                                              Arena269 = 1266
                                                                              continue
                                                                            end
                                                                            else
                                                                            break
                                                                          end
                                                                          else
                                                                          break
                                                                        end
                                                                      end
                                                                    end)
                                                                    Arena262 = if Arena260 then 0 else 5
                                                                    elseif Arena262 < 203 then
                                                                      if Arena262 == 202 then
                                                                        return nil
                                                                        else
                                                                        Arena262 = 200
                                                                        continue
                                                                      end
                                                                    elseif Arena262 == 203 then
                                                                      Arena262 = if not Arena259 then 3 else 2
                                                                        else
                                                                        Arena262 = 9411
                                                                        continue
                                                                      end
                                                                    elseif Arena262 < 9069 then
                                                                      if Arena262 < 6047 then
                                                                        if Arena262 == 204 then
                                                                          warn("Failed to retrieve player information:", Arena261)
                                                                          return nil
                                                                          else
                                                                          Arena262 = 11705
                                                                          continue
                                                                        end
                                                                        else
                                                                        break
                                                                      end
                                                                      else
                                                                      break
                                                                    end
                                                                  end
                                                                end
                                                                Arena2 = Arena190
                                                                Arena9 = Arena23
                                                              end
                                                              do
                                                                Arena10 = Arena64
                                                              end
                                                              do
                                                                getStatistics = Arena102
                                                              end
                                                              do
                                                                Arena242 = function(Arena270)
                                                                  local Arena271 = os.clock()
                                                                  return function(Arena272, ...)
                                                                    local Arena273 = string.format
                                                                    local Arena274, Arena275 = nil, nil
                                                                    local Arena276 = nil
                                                                    Arena276 = 2
                                                                    while true do
                                                                      Arena276 = bit32.bxor(Arena276, 15276)
                                                                      if Arena276 < 14387 then
                                                                        break
                                                                      elseif Arena276 < 15278 then
                                                                        if Arena276 < 15276 then
                                                                          break
                                                                        elseif Arena276 < 15277 then
                                                                          Arena274 = os.clock() - Arena271
                                                                          Arena275 = Arena273(tostring(Arena272), ...)
                                                                          printRef(Arena273("[%s][%.2f] %s", Arena270, Arena274, Arena275))
                                                                          Arena276 = 1
                                                                          else
                                                                          break
                                                                        end
                                                                      elseif Arena276 < 15279 then
                                                                        Arena276 = if not Arena239.Debug then 3 else 0
                                                                        elseif Arena276 < 15970 then
                                                                          if Arena276 == 15279 then
                                                                            return
                                                                            else
                                                                            break
                                                                          end
                                                                          else
                                                                          break
                                                                        end
                                                                      end
                                                                    end
                                                                  end
                                                                  Arena15 = Arena242("Arena")
                                                                end
                                                                do
                                                                  Arena244 = Arena77
                                                                end
                                                                do
                                                                  generateReport = function(Arena277)
                                                                    local Arena278, Arena279, Arena280 = nil, nil, nil
                                                                    local Arena281 = nil
                                                                    Arena281 = 3
                                                                    while true do
                                                                      Arena281 = 15456 - Arena281
                                                                      if Arena281 < 14031 then
                                                                        break
                                                                      elseif Arena281 < 15454 then
                                                                        if Arena281 < 15453 then
                                                                          break
                                                                        elseif Arena281 == 15453 then
                                                                          Arena279 = getStatistics()
                                                                          Arena278 = {
                                                                          Timestamp = os.time(),
                                                                          Version = Arena239.Version,
                                                                          PlayerCount = Arena279.TotalPlayers,
                                                                          AverageAge = Arena279.AverageAccountAge,
                                                                          OldestAccount = Arena279.OldestAccount,
                                                                          Teams = Arena279.Teams,
                                                                          }
                                                                          Arena279, Arena280 = pcallRef(function()
                                                                            return httpServiceService:JSONEncode(Arena278)
                                                                          end)
                                                                          Arena281 = if not Arena279 then 1 else 2
                                                                            else
                                                                            Arena281 = 15454
                                                                            continue
                                                                          end
                                                                        elseif Arena281 < 15455 then
                                                                          return Arena280
                                                                        elseif Arena281 < 15456 then
                                                                          warn("Could not encode report:", Arena280)
                                                                          return nil
                                                                          else
                                                                          break
                                                                        end
                                                                      end
                                                                    end
                                                                  end
                                                                  do
                                                                    refresh = Arena234
                                                                  end
                                                                  do
                                                                    Arena13 = Arena126
                                                                    Arena5 = Arena158
                                                                  end
                                                                  do
                                                                    start = Arena161
                                                                  end
                                                                  do
                                                                    stop = Arena52
                                                                  end
                                                                  do
                                                                    getSummary = Arena104
                                                                  end
                                                                  do
                                                                    findPlayer = Arena218
                                                                  end
                                                                  do
                                                                    Arena11 = Arena110
                                                                  end
                                                                  do
                                                                    getPlayers = Arena142
                                                                  end
                                                                  do
                                                                    Arena246 = Arena167
                                                                  end
                                                                  do
                                                                    Arena246()
                                                                  end
                                                                  do
                                                                    return {
                                                                    Start = start,
                                                                    Stop = stop,
                                                                    Refresh = refresh,
                                                                    GetSummary = getSummary,
                                                                    GetPlayers = getPlayers,
                                                                    FindPlayer = findPlayer,
                                                                    GetStatistics = getStatistics,
                                                                    GenerateReport = generateReport,
                                                                    }
                                                                  end
                                                                  else
                                                                  do
                                                                    Arena18 = Arena184
                                                                    Arena2 = function(Arena282)
                                                                      local Arena283, Arena284 = nil, nil
                                                                      local Arena285 = nil
                                                                      Arena285 = 4
                                                                      while true do
                                                                        Arena285 += 199
                                                                        if Arena285 < 204 then
                                                                          if Arena285 < 201 then
                                                                            if Arena285 < 199 then
                                                                              break
                                                                            elseif Arena285 < 200 then
                                                                              return Arena284
                                                                              else
                                                                              break
                                                                            end
                                                                          elseif Arena285 < 202 then
                                                                            Arena283, Arena284 = pcallRef(function()
                                                                              local Arena286, Arena287, Arena288, Arena289, Arena290, Arena291 = nil, nil, nil, nil, nil, nil
                                                                              local Arena292 = nil
                                                                              Arena292 = 0
                                                                              while true do
                                                                                Arena292 = 5388 - Arena292
                                                                                if Arena292 < 5386 then
                                                                                  if Arena292 < 3753 then
                                                                                    break
                                                                                  elseif Arena292 < 5384 then
                                                                                    if Arena292 < 5383 then
                                                                                      break
                                                                                    elseif Arena292 == 5383 then
                                                                                      Arena291 = Arena290
                                                                                      Arena292 = if Arena291 then 1 else 4
                                                                                        else
                                                                                        Arena292 = 1266
                                                                                        continue
                                                                                      end
                                                                                    elseif Arena292 < 5385 then
                                                                                      if Arena292 == 5384 then
                                                                                        Arena291 = "None"
                                                                                        Arena292 = 1
                                                                                        else
                                                                                        Arena292 = 3753
                                                                                        continue
                                                                                      end
                                                                                      else
                                                                                      break
                                                                                    end
                                                                                  elseif Arena292 < 6874 then
                                                                                    if Arena292 < 5388 then
                                                                                      if Arena292 < 5387 then
                                                                                        Arena290 = Arena282.Team.Name
                                                                                        Arena292 = 5
                                                                                        else
                                                                                        return {
                                                                                        Name = Arena286,
                                                                                        DisplayName = Arena287,
                                                                                        UserId = Arena288,
                                                                                        AccountAge = Arena289,
                                                                                        Team = Arena291,
                                                                                        }
                                                                                      end
                                                                                    elseif Arena292 < 6073 then
                                                                                      if Arena292 == 5388 then
                                                                                        Arena286 = Arena282.Name
                                                                                        Arena287 = Arena282.DisplayName
                                                                                        Arena288 = Arena282.UserId
                                                                                        Arena289 = Arena282.AccountAge
                                                                                        Arena290 = Arena282.Team
                                                                                        Arena292 = if Arena290 then 2 else 5
                                                                                          else
                                                                                          Arena292 = 1266
                                                                                          continue
                                                                                        end
                                                                                        else
                                                                                        break
                                                                                      end
                                                                                      else
                                                                                      break
                                                                                    end
                                                                                  end
                                                                                end)
                                                                                Arena285 = if Arena283 then 0 else 5
                                                                                elseif Arena285 < 203 then
                                                                                  if Arena285 == 202 then
                                                                                    return nil
                                                                                    else
                                                                                    Arena285 = 200
                                                                                    continue
                                                                                  end
                                                                                elseif Arena285 == 203 then
                                                                                  Arena285 = if not Arena282 then 3 else 2
                                                                                    else
                                                                                    Arena285 = 9411
                                                                                    continue
                                                                                  end
                                                                                elseif Arena285 < 9069 then
                                                                                  if Arena285 < 6047 then
                                                                                    if Arena285 == 204 then
                                                                                      warn("Failed to retrieve player information:", Arena284)
                                                                                      return nil
                                                                                      else
                                                                                      Arena285 = 11705
                                                                                      continue
                                                                                    end
                                                                                    else
                                                                                    break
                                                                                  end
                                                                                  else
                                                                                  break
                                                                                end
                                                                              end
                                                                            end
                                                                            Arena9 = Arena190
                                                                            Arena12 = Arena23
                                                                          end
                                                                          Arena10 = Arena64
                                                                          getStatistics = Arena102
                                                                          do
                                                                            Arena242 = function(Arena293)
                                                                              local Arena294 = os.clock()
                                                                              return function(Arena295, ...)
                                                                                local Arena296 = string.format
                                                                                local Arena297, Arena298 = nil, nil
                                                                                local Arena299 = nil
                                                                                Arena299 = 2
                                                                                while true do
                                                                                  Arena299 = bit32.bxor(Arena299, 15276)
                                                                                  if Arena299 < 14387 then
                                                                                    break
                                                                                  elseif Arena299 < 15278 then
                                                                                    if Arena299 < 15276 then
                                                                                      break
                                                                                    elseif Arena299 < 15277 then
                                                                                      Arena297 = os.clock() - Arena294
                                                                                      Arena298 = Arena296(tostring(Arena295), ...)
                                                                                      printRef(Arena296("[%s][%.2f] %s", Arena293, Arena297, Arena298))
                                                                                      Arena299 = 1
                                                                                      else
                                                                                      break
                                                                                    end
                                                                                  elseif Arena299 < 15279 then
                                                                                    Arena299 = if not Arena239.Debug then 3 else 0
                                                                                    elseif Arena299 < 15970 then
                                                                                      if Arena299 == 15279 then
                                                                                        return
                                                                                        else
                                                                                        break
                                                                                      end
                                                                                      else
                                                                                      break
                                                                                    end
                                                                                  end
                                                                                end
                                                                              end
                                                                              Arena15 = Arena242("Arena")
                                                                            end
                                                                            Arena244 = Arena77
                                                                            do
                                                                              generateReport = function(Arena300)
                                                                                local Arena301, Arena302, Arena303 = nil, nil, nil
                                                                                local Arena304 = nil
                                                                                Arena304 = 3
                                                                                while true do
                                                                                  Arena304 = 15456 - Arena304
                                                                                  if Arena304 < 14031 then
                                                                                    break
                                                                                  elseif Arena304 < 15454 then
                                                                                    if Arena304 < 15453 then
                                                                                      break
                                                                                    elseif Arena304 == 15453 then
                                                                                      Arena302 = getStatistics()
                                                                                      Arena301 = {
                                                                                      Timestamp = os.time(),
                                                                                      Version = Arena239.Version,
                                                                                      PlayerCount = Arena302.TotalPlayers,
                                                                                      AverageAge = Arena302.AverageAccountAge,
                                                                                      OldestAccount = Arena302.OldestAccount,
                                                                                      Teams = Arena302.Teams,
                                                                                      }
                                                                                      Arena302, Arena303 = pcallRef(function()
                                                                                        return httpServiceService:JSONEncode(Arena301)
                                                                                      end)
                                                                                      Arena304 = if not Arena302 then 1 else 2
                                                                                        else
                                                                                        Arena304 = 15454
                                                                                        continue
                                                                                      end
                                                                                    elseif Arena304 < 15455 then
                                                                                      return Arena303
                                                                                    elseif Arena304 < 15456 then
                                                                                      warn("Could not encode report:", Arena303)
                                                                                      return nil
                                                                                      else
                                                                                      break
                                                                                    end
                                                                                  end
                                                                                end
                                                                              end
                                                                              refresh = Arena234
                                                                              Arena13 = Arena126
                                                                              Arena5 = Arena158
                                                                              start = Arena161
                                                                              stop = Arena52
                                                                              getSummary = Arena104
                                                                              findPlayer = Arena218
                                                                              Arena11 = Arena110
                                                                              getPlayers = Arena142
                                                                              Arena246 = Arena167
                                                                              Arena246()
                                                                              return {
                                                                              Start = start,
                                                                              Stop = stop,
                                                                              Refresh = refresh,
                                                                              GetSummary = getSummary,
                                                                              GetPlayers = getPlayers,
                                                                              FindPlayer = findPlayer,
                                                                              GetStatistics = getStatistics,
                                                                              GenerateReport = generateReport,
                                                                              }
                                                                            end
