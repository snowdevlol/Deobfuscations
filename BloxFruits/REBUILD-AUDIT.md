# REBUILD AUDIT

Generated from the code itself (not written by hand), so the numbers below
match the files exactly.

| measurement | value |
|---|---|
| modules | 26 |
| functions | 310 |
| settings | 99 |
| UI tabs | 10 (Farm, Combat, Quests, Events, Visuals, Items, Fishing, Travel, Settings, Status) |
| UI toggles | 57 |
| islands | 26 |

## How Auto Farm works

`farm.luau`, scheduled every 0.2s by `init.luau` as the `level` task:

1. `levelLoop` checks `AutoFarmLevel`; if off it returns immediately.
2. Dead? `movement:awaitRespawn()` waits for the humanoid to come back.
3. `combat:nearestTarget(220)` finds the closest living model in `workspace.Enemies`.
4. Found one? `combat:fight` aims, dashes when further than 40 studs, attacks with
   `VirtualUser` and fires `RE/RegisterAttack`; `combat:bringMobs` pulls far mobs in
   when `BringMobs` is on.
5. No mob? `startLevelQuest` walks `BanditQuest`, `MarineQuest`, `SkyBanditQuest`,
   `DesertBanditQuest`, `SnowBanditQuest`, `BruteQuest`, `PirateQuest`, `HillBanditQuest`,
   `RaiderQuest`, `MilestoneQuest` through `CommF_:StartQuest(name, level)`.
6. Nothing else to do? `roamSea` teleports through the enabled sea island list so the
   next batch of mobs spawns.

Chests run as a separate task (`chest`), bosses as `boss`, both independent of the
level loop so they keep working when you disable one of them.

## Islands and how travel happens

### Sea1 (9 islands)

Starter Island, Marine Ford, Pirate Village, Desert, Snow Island, Frozen Village, Sky Island, Prison, Colosseum

### Sea2 (9 islands)

Kingdom of Rose, Green Zone, Graveyard, Snow Mountain, Hot and Cold, Cursed Ship, Ice Castle, Forgotten Island, Underwater City

### Sea3 (8 islands)

Port Town, Hydra Island, Great Tree, Haunted Castle, Sea of Treats, Castle on the Sea, Tiki Outpost, Floating Turtle

Travel is `CommF_:InvokeServer("teleport", <island name>)`, wrapped by
`Remotes:teleport` with a 50 ms throttle. Two fallbacks exist:

- `movement:tweenTo(position)` for anything whose CFrame is known (Mirage, chests, NPCs).
- `movement:dashTo(position)` (velocity burst) and `humanoid:MoveTo` for close range.
- Sea travel uses `movement:sailTo` which boards the boat seat when one is owned.

## Functions per module

### abilities.luau (13 functions, 164 lines)

| line | function |
|---:|---|
| 20 | `Abilities.new` |
| 36 | `Abilities:press` |
| 47 | `Abilities:onCooldown` |
| 52 | `Abilities:startCooldown` |
| 56 | `Abilities:cast` |
| 68 | `Abilities:rotation` |
| 93 | `Abilities:haki` |
| 101 | `Abilities:raceAbility` |
| 113 | `Abilities:shoot` |
| 125 | `Abilities:gunLoop` |
| 140 | `Abilities:hakiLoop` |
| 147 | `Abilities:remaining` |
| 156 | `Abilities:reset` |

### autobuy.luau (12 functions, 225 lines)

| line | function |
|---:|---|
| 30 | `AutoBuy.new` |
| 42 | `AutoBuy:beli` |
| 48 | `AutoBuy:has` |
| 63 | `AutoBuy:npcs` |
| 67 | `AutoBuy:findNpc` |
| 80 | `AutoBuy:talkTo` |
| 103 | `AutoBuy:chooseOption` |
| 121 | `AutoBuy:buyStyle` |
| 143 | `AutoBuy:buyScroll` |
| 161 | `AutoBuy:buySword` |
| 174 | `AutoBuy:loop` |
| 213 | `AutoBuy:ownedList` |

### awakenings.luau (9 functions, 130 lines)

| line | function |
|---:|---|
| 9 | `Awakenings.new` |
| 20 | `Awakenings:awakener` |
| 33 | `Awakenings:approach` |
| 55 | `Awakenings:refreshUnlockables` |
| 69 | `Awakenings:unlockPiece` |
| 87 | `Awakenings:loop` |
| 107 | `Awakenings:raiseDifficulty` |
| 115 | `Awakenings:progress` |
| 125 | `Awakenings:templeClock` |

### bosses.luau (7 functions, 135 lines)

| line | function |
|---:|---|
| 32 | `Bosses.new` |
| 44 | `Bosses:present` |
| 61 | `Bosses:available` |
| 75 | `Bosses:hunt` |
| 93 | `Bosses:loop` |
| 111 | `Bosses:timers` |
| 124 | `Bosses:priorityList` |

### combat.luau (16 functions, 243 lines)

| line | function |
|---:|---|
| 13 | `Combat.new` |
| 25 | `Combat:backpack` |
| 29 | `Combat:findTool` |
| 51 | `Combat:equip` |
| 65 | `Combat:equipBestMelee` |
| 75 | `Combat:equipBestSword` |
| 85 | `Combat:equipBestGun` |
| 99 | `Combat:equippedTool` |
| 104 | `Combat:activate` |
| 124 | `Combat:attackOnce` |
| 148 | `Combat:useSkill` |
| 167 | `Combat:aimAt` |
| 174 | `Combat:nearestTarget` |
| 188 | `Combat:fight` |
| 208 | `Combat:bringMobs` |
| 231 | `Combat:bossPresent` |

### config.luau (0 functions, 133 lines)

| line | function |
|---:|---|

### cursedship.luau (9 functions, 172 lines)

| line | function |
|---:|---|
| 16 | `CursedShip.new` |
| 28 | `CursedShip:doors` |
| 41 | `CursedShip:openDoor` |
| 71 | `CursedShip:doorLoop` |
| 96 | `CursedShip:haunt` |
| 105 | `CursedShip:sweep` |
| 128 | `CursedShip:loop` |
| 153 | `CursedShip:collectMaterials` |
| 163 | `CursedShip:status` |

### esp.luau (11 functions, 163 lines)

| line | function |
|---:|---|
| 16 | `Esp.new` |
| 24 | `Esp:drawing` |
| 36 | `Esp:box` |
| 43 | `Esp:clear` |
| 52 | `Esp:screenPosition` |
| 60 | `Esp:render` |
| 84 | `Esp:players` |
| 102 | `Esp:parts` |
| 121 | `Esp:islands` |
| 139 | `Esp:update` |
| 157 | `Esp:destroy` |

### events.luau (8 functions, 183 lines)

| line | function |
|---:|---|
| 51 | `Events.new` |
| 62 | `Events:findTarget` |
| 76 | `Events:detect` |
| 87 | `Events:attend` |
| 116 | `Events:fightEventBosses` |
| 125 | `Events:trickOrTreat` |
| 148 | `Events:loop` |
| 171 | `Events:summary` |

### farm.luau (22 functions, 374 lines)

| line | function |
|---:|---|
| 11 | `Farm.new` |
| 23 | `Farm:chestFolder` |
| 27 | `Farm:chests` |
| 41 | `Farm:chestAllowed` |
| 56 | `Farm:nearestChest` |
| 71 | `Farm:collectChest` |
| 100 | `Farm:chestLoop` |
| 138 | `Farm:seaIslands` |
| 159 | `Farm:roamSea` |
| 168 | `Farm:questFolder` |
| 173 | `Farm:activeQuest` |
| 185 | `Farm:startLevelQuest` |
| 198 | `Farm:levelLoop` |
| 233 | `Farm:bossLoop` |
| 257 | `Farm:nearbyFruit` |
| 272 | `Farm:berriesNearby` |
| 287 | `Farm:firstChest` |
| 291 | `Farm:fruitLoop` |
| 313 | `Farm:seaBeastLoop` |
| 331 | `Farm:raidLoop` |
| 354 | `Farm:sellFish` |
| 359 | `Farm:secretQuestLoop` |

### fishing.luau (12 functions, 210 lines)

| line | function |
|---:|---|
| 8 | `Fishing.new` |
| 19 | `Fishing:npcFolder` |
| 32 | `Fishing:npcPosition` |
| 40 | `Fishing:equipRod` |
| 65 | `Fishing:waterNearby` |
| 82 | `Fishing:cast` |
| 118 | `Fishing:waitForBite` |
| 139 | `Fishing:reel` |
| 151 | `Fishing:catchLoop` |
| 164 | `Fishing:sellAll` |
| 175 | `Fishing:seaBeasts` |
| 190 | `Fishing:defendLoop` |

### humanize.luau (13 functions, 142 lines)

| line | function |
|---:|---|
| 9 | `Humanize.new` |
| 21 | `Humanize:gaussian` |
| 28 | `Humanize:delay` |
| 33 | `Humanize:reaction` |
| 38 | `Humanize:pause` |
| 44 | `Humanize:canCall` |
| 62 | `Humanize:smoothCamera` |
| 76 | `Humanize:microMove` |
| 90 | `Humanize:adminNearby` |
| 103 | `Humanize:safetyLoop` |
| 116 | `Humanize:keepAlive` |
| 124 | `Humanize:loop` |
| 137 | `Humanize:profile` |

### init.luau (6 functions, 331 lines)

| line | function |
|---:|---|
| 32 | `App.new` |
| 67 | `App:bindTasks` |
| 252 | `App:start` |
| 267 | `App:stop` |
| 285 | `App:toggle` |
| 292 | `App:report` |

### inventory.luau (14 functions, 202 lines)

| line | function |
|---:|---|
| 10 | `Inventory.new` |
| 21 | `Inventory:backpack` |
| 25 | `Inventory:tools` |
| 39 | `Inventory:fruitsInBackpack` |
| 49 | `Inventory:rarityOf` |
| 72 | `Inventory:storeFruit` |
| 90 | `Inventory:unstoreBelow` |
| 104 | `Inventory:rollFruit` |
| 113 | `Inventory:fruitLoop` |
| 133 | `Inventory:statPoints` |
| 139 | `Inventory:spendStat` |
| 150 | `Inventory:statsLoop` |
| 167 | `Inventory:masteryLoop` |
| 183 | `Inventory:report` |

### islands.luau (13 functions, 190 lines)

| line | function |
|---:|---|
| 14 | `Islands.new` |
| 27 | `Islands:holders` |
| 37 | `Islands:search` |
| 58 | `Islands:originOf` |
| 62 | `Islands:scanOnce` |
| 77 | `Islands:ping` |
| 91 | `Islands:travel` |
| 103 | `Islands:mirageLoop` |
| 123 | `Islands:kitsuneLoop` |
| 139 | `Islands:rareLoop` |
| 148 | `Islands:hopFor` |
| 164 | `Islands:loop` |
| 177 | `Islands:report` |

### movement.luau (14 functions, 180 lines)

| line | function |
|---:|---|
| 6 | `Movement.new` |
| 14 | `Movement:isNear` |
| 18 | `Movement:stop` |
| 26 | `Movement:cancelTween` |
| 35 | `Movement:walkTo` |
| 57 | `Movement:tweenTo` |
| 73 | `Movement:dashTo` |
| 99 | `Movement:travelTo` |
| 111 | `Movement:teleportTo` |
| 121 | `Movement:teleportToModel` |
| 129 | `Movement:faceToward` |
| 139 | `Movement:awaitRespawn` |
| 153 | `Movement:sailTo` |
| 165 | `Movement:hopServer` |

### pvp.luau (9 functions, 132 lines)

| line | function |
|---:|---|
| 9 | `Pvp.new` |
| 23 | `Pvp:bounty` |
| 34 | `Pvp:inSafeZone` |
| 56 | `Pvp:pickTarget` |
| 76 | `Pvp:engage` |
| 94 | `Pvp:combatLog` |
| 106 | `Pvp:loop` |
| 120 | `Pvp:onDeath` |
| 126 | `Pvp:report` |

### quests.luau (11 functions, 234 lines)

| line | function |
|---:|---|
| 93 | `Quests.new` |
| 105 | `Quests:npc` |
| 118 | `Quests:goToNpc` |
| 146 | `Quests:island` |
| 150 | `Quests:tryActions` |
| 161 | `Quests:step` |
| 184 | `Quests:fightAlongTheWay` |
| 193 | `Quests:loop` |
| 209 | `Quests:reward` |
| 218 | `Quests:status` |
| 225 | `Quests:list` |

### raids.luau (11 functions, 197 lines)

| line | function |
|---:|---|
| 18 | `Raids.new` |
| 30 | `Raids:beli` |
| 36 | `Raids:ownMicrochip` |
| 51 | `Raids:buyMicrochip` |
| 76 | `Raids:travelToRaid` |
| 86 | `Raids:openDungeon` |
| 105 | `Raids:claim` |
| 121 | `Raids:stageStep` |
| 163 | `Raids:comfortBoss` |
| 173 | `Raids:loop` |
| 191 | `Raids:remaining` |

### remotes.luau (20 functions, 159 lines)

| line | function |
|---:|---|
| 23 | `Remotes.new` |
| 32 | `Remotes:resolve` |
| 46 | `Remotes:waitFor` |
| 60 | `Remotes:throttled` |
| 70 | `Remotes:invoke` |
| 88 | `Remotes:fire` |
| 102 | `Remotes:startQuest` |
| 106 | `Remotes:abandonQuest` |
| 110 | `Remotes:setSpawnPoint` |
| 114 | `Remotes:loadItem` |
| 118 | `Remotes:templeClock` |
| 122 | `Remotes:unlockables` |
| 126 | `Remotes:questProgress` |
| 130 | `Remotes:teleport` |
| 134 | `Remotes:unlockNext` |
| 138 | `Remotes:unlockDifficulty` |
| 142 | `Remotes:registerAttack` |
| 146 | `Remotes:registerHit` |
| 150 | `Remotes:craft` |
| 154 | `Remotes:jobAbility` |

### scheduler.luau (9 functions, 95 lines)

| line | function |
|---:|---|
| 4 | `Scheduler.new` |
| 12 | `Scheduler:every` |
| 25 | `Scheduler:cancel` |
| 29 | `Scheduler:pause` |
| 36 | `Scheduler:resume` |
| 43 | `Scheduler:step` |
| 61 | `Scheduler:start` |
| 74 | `Scheduler:stop` |
| 85 | `Scheduler:report` |

### services.luau (21 functions, 189 lines)

| line | function |
|---:|---|
| 29 | `Services.character` |
| 33 | `Services.humanoid` |
| 38 | `Services.rootPart` |
| 43 | `Services.alive` |
| 48 | `Services.waitFor` |
| 59 | `Services.position` |
| 64 | `Services.distanceTo` |
| 72 | `Services.distanceBetween` |
| 79 | `Services.isAlive` |
| 87 | `Services.healthOf` |
| 92 | `Services.humanoidOf` |
| 96 | `Services.rootOf` |
| 103 | `Services.originOf` |
| 108 | `Services.level` |
| 114 | `Services.beli` |
| 120 | `Services.fragments` |
| 126 | `Services.fromReplicated` |
| 134 | `Services.enemies` |
| 148 | `Services.nearestEnemy` |
| 164 | `Services.notify` |
| 170 | `Services.serverHop` |

### shop.luau (11 functions, 200 lines)

| line | function |
|---:|---|
| 32 | `Shop.new` |
| 42 | `Shop:beli` |
| 48 | `Shop:hasItem` |
| 63 | `Shop:prompts` |
| 73 | `Shop:interactWith` |
| 105 | `Shop:buyMelee` |
| 124 | `Shop:loop` |
| 151 | `Shop:buyBoat` |
| 164 | `Shop:buySpawnPoint` |
| 172 | `Shop:protectBoat` |
| 189 | `Shop:available` |

### state.luau (14 functions, 157 lines)

| line | function |
|---:|---|
| 6 | `State.new` |
| 38 | `State:get` |
| 42 | `State:set` |
| 47 | `State:enabled` |
| 51 | `State:increment` |
| 55 | `State:uptime` |
| 62 | `State:settingsSnapshot` |
| 73 | `State:save` |
| 84 | `State:load` |
| 106 | `State:record` |
| 118 | `State:enqueueWebhook` |
| 130 | `State:setWebhook` |
| 134 | `State:flushWebhook` |
| 148 | `State:summary` |

### trade.luau (13 functions, 168 lines)

| line | function |
|---:|---|
| 9 | `Trade.new` |
| 20 | `Trade:hub` |
| 24 | `Trade:hubPosition` |
| 32 | `Trade:openHub` |
| 41 | `Trade:invite` |
| 50 | `Trade:findPartner` |
| 59 | `Trade:tradeGui` |
| 72 | `Trade:offerItem` |
| 94 | `Trade:confirm` |
| 114 | `Trade:waitForGui` |
| 126 | `Trade:run` |
| 152 | `Trade:dropTrade` |
| 159 | `Trade:valueOf` |

### ui.luau (12 functions, 486 lines)

| line | function |
|---:|---|
| 41 | `Ui.new` |
| 53 | `Ui:screenGui` |
| 64 | `Ui:createLabel` |
| 78 | `Ui:createButton` |
| 99 | `Ui:toggleRow` |
| 140 | `Ui:sliderRow` |
| 198 | `Ui:createTab` |
| 232 | `Ui:selectTab` |
| 242 | `Ui:build` |
| 319 | `Ui:makeDraggable` |
| 341 | `Ui:wireTabs` |
| 473 | `Ui:refresh` |

## Settings and who reads them

| setting | module |
|---|---|
| `Name` | (config data) |
| `Version` | (config data) |
| `ApiUrl` | (config data) |
| `ApiKey` | (config data) |
| `Cdn` | (config data) |
| `DataModule` | (config data) |
| `VisualsModule` | (config data) |
| `ItemKey` | (config data) |
| `SettingsFile` | (config data) |
| `AutoFarmLevel` | cursedship, farm, quests, ui |
| `AutoFarmBoss` | bosses, farm, quests, ui |
| `AutoKillAllBosses` | bosses, farm, ui |
| `AutoChest` | cursedship, farm, ui |
| `AutoHopChest` | farm, ui |
| `AutoFarmPirateRaid` | farm, raids, ui |
| `AutoFactoryRaid` | farm, ui |
| `AutoSeaBeast` | farm, init, ui |
| `AutoSoulReaper` | quests, ui |
| `AutoBartiloQuest` | quests, ui |
| `AutoQuestBlaze` | quests, ui |
| `AutoCompleteSecretQuests` | farm, ui |
| `AutoTaskEliteHunter` | quests, ui |
| `AutoTrickOrTreat` | events, ui |
| `AutoCollectPumpkin` | events, ui |
| `AutoCraftScrolls` | autobuy, quests, ui |
| `AutoRollFruit` | init, inventory, ui |
| `AutoStoreFruit` | init, inventory, ui |
| `AutoUnstoreBelowFruit` | inventory, ui |
| `AutoBuyMelee` | shop, ui |
| `AutoBuyChip` | autobuy, shop, ui |
| `AutoBuyEnchancementColor` | autobuy, shop, ui |
| `AutoBuyNewBoatWhendies` | init, shop, ui |
| `AutoBuyTrinkets` | autobuy, shop, ui |
| `AutoMasterySwords` | inventory, ui |
| `AutoStats` | inventory, ui |
| `AutoSetSpawnPoint` | init, ui |
| `AutoBoatSail` | quests, ui |
| `AutoFindKitsuneIsland` | events, islands, ui |
| `AutoFindMirageIsland` | islands, ui |
| `AutoTeleportKitsune` | islands, ui |
| `AutoTeleportMirage` | islands, ui |
| `AutoGetAnglerQuest` | fishing, init, ui |
| `AutoSellFish` | init, ui |
| `AutoAttack` | init, pvp, ui |
| `AutoAttackGun` | abilities, ui |
| `AutoHaki` | abilities, ui |
| `AutoSkill` | abilities, combat, ui |
| `FastAttack` | combat, movement, ui |
| `BringMobs` | farm, ui |
| `BoatProtect` | init, ui |
| `OpenAwakenings` | awakenings, ui |
| `ESPPlayer` | esp, ui |
| `ESPIsland` | esp, ui |
| `ESPMyBoat` | esp, ui |
| `ChestESP` | esp, ui |
| `ESPChest` | esp |
| `FruitESP` | esp, ui |
| `ESP_Berries` | esp |
| `ESP_Pumpkins` | esp, ui |
| `ESP_RealFruits` | esp |
| `ESP_CursedSnowman` | esp |
| `ESP_HalloweenBossesPortal` | esp, ui |
| `HopIfNoBerries` | farm, ui |
| `HopIfNoFruit` | farm, islands, ui |
| `HopWhenAdmin` | humanize, ui |
| `LogToWebhook` | islands |
| `FastAttackDelay` | combat, ui |
| `SkillDelay` | abilities, combat, ui |
| `HopDelay` | farm, ui |
| `ChestTargetTime` | farm |
| `ChestNearTime` | farm |
| `ChestHopCount` | farm |
| `BringMobsDistance` | combat, ui |
| `CraftScrollAmount` | autobuy |
| `PointsSlider` | inventory |
| `StatTarget` | inventory |
| `FruitCheck` | inventory |
| `ChestFilterType` | farm |
| `ChestType` | farm |
| `Chest` | farm |
| `BoatSelected` | shop |
| `Sea1` | farm |
| `Sea2` | farm |
| `Sea3` | farm |
| `SelectGunTyrant` | combat |
| `SelectLegendarySword` | autobuy, ui |
| `BuyBlackLeg` | autobuy, shop |
| `BuyDeathStep` | autobuy, shop |
| `BuyDragonTalon` | autobuy, shop |
| `BuyElectricClaw` | autobuy, shop |
| `BuyElectro` | autobuy, shop |
| `BuyFishmanKarate` | autobuy, shop |
| `BuyGodhuman` | autobuy, shop, ui |
| `BuySanguineArt` | autobuy, shop, ui |
| `BuySharkmanKarate` | autobuy, shop |
| `BuySuperhuman` | autobuy, shop |
| `Sea1` | farm |
| `Sea2` | farm |
| `Sea3` | farm |

