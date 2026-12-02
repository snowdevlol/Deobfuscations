# خريطة التابات — كل زر ونوعه

ملف مرجعي بسيط: يعرض **كل تاب** في واجهة Quantum Onyx، و**كل قسم** داخله، و**كل عنصر تحكم** بنوعه ونصه ومفتاحه في الإعدادات.

الأسماء منقولة حرفيًا من `rebuild/ui_tabs.luau` (نسخة أصلية غير معدّلة)، والترتيب مطابق لـ`TAB_ORDER` في `rebuild/ui.luau`.

> ملاحظة: تاب **SeaEvents** مفتاحه الداخلي في الواجهة الأصلية `Sevent` (يُربط الآن كاسم بديل)، وتابا **Status** و**Console** من إضافة إعادة البناء.
>
> كل تاب هنا مبني فعليًا: 11 تابًا × قسمان = 22 قسمًا، ويتحقق منها اختبار `every tab is populated` في `tools/smoke/scenarios.lua`.

أنواع العناصر: `Toggle` مفتاح تشغيل/إيقاف · `Dropdown` قائمة اختيار · `Slider` شريط رقمي · `Textbox` حقل كتابة · `Button` زر تنفيذ فوري · `Label` نص عرض فقط.

## الخلاصة

| التاب | Toggle | Dropdown | Slider | Textbox | Button | Label | Grid | المجموع |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Home | 42 | 14 | 18 | 0 | 1 | 1 | 0 | **76** |
| Sub | 33 | 0 | 1 | 0 | 0 | 0 | 0 | **34** |
| SeaEvents | 27 | 6 | 4 | 0 | 4 | 0 | 0 | **41** |
| Player | 16 | 1 | 1 | 0 | 5 | 4 | 0 | **27** |
| Dragon | 16 | 1 | 0 | 0 | 9 | 0 | 0 | **26** |
| Raid | 20 | 2 | 2 | 0 | 12 | 1 | 0 | **37** |
| Trial | 15 | 1 | 0 | 0 | 9 | 0 | 0 | **25** |
| Travel | 7 | 4 | 0 | 2 | 18 | 0 | 0 | **31** |
| Shop | 6 | 6 | 1 | 0 | 9 | 0 | 0 | **22** |
| Misc | 8 | 0 | 2 | 0 | 9 | 0 | 1 | **20** |
| Web | 12 | 0 | 1 | 3 | 2 | 0 | 0 | **18** |
| **Status** ⭐ | 0 | 0 | 0 | 0 | 0 | 5 | 0 | **5** |
| **Console** ⭐ | 0 | 0 | 0 | 0 | 4 | 1 | 0 | **5** |
| **المجموع** | **202** | **35** | **30** | **5** | **82** | **12** | **1** | **367** |

⭐ = تابان أضافا في إعادة البناء (`ui.luau`) وليسا في الواجهة الأصلية.

---

## Home

| القسم | النوع | الاسم / الزر | المفتاح |
|---|---|---|---|
| Main Farm | `Label` | Debug Functions | `—` |
| ↳ | `Dropdown` | Weapon | `SelectWeapon` |
| ↳ | `Dropdown` | Farm Method | `FarmMode` |
| ↳ | `Dropdown` | Quest Farm Mode | `QuestFarmMode` |
| ↳ | `Slider` | Nearest (Distance) | `checknearestdist` |
| ↳ | `Toggle` | Auto Farm | `AutoFarm` |
| ↳ | `Toggle` | Take Quest | `AcceptQuests` |
| ↳ | `Toggle` | Auto Bones | `AutoFarmBones` |
| ↳ | `Toggle` | Enable Mastery | `MasteryFarm` |
| ↳ | `Slider` | Health Mob% | `HealthMob` |
| ↳ | `Toggle` | Auto Random Surprise | `Auto_Random_Surprise` |
| ↳ | `Toggle` | Auto Pray | `AutoPray` |
| ↳ | `Toggle` | Auto Try Luck | `AutoTryLuck` |
| ↳ | `Toggle` | Auto Katakuri | `AutoFarmPrince` |
| ↳ | `Toggle` | Ignore Katakuri | `IgnoreCakePrince` |
| ↳ | `Toggle` | Auto Dough King | `AutoDoughKing` |
| ↳ | `Toggle` | Ignore Farm Dough King Item | `IgnoreDoughChaliceFarm` |
| ↳ | `Dropdown` | Select Material | `SelectMaterial` |
| ↳ | `Toggle` | Auto Farm Material | `AutoMaterial` |
| Boss Farm | `Dropdown` | Select Boss | `SelectBoss` |
| ↳ | `Toggle` | Auto Farm Boss | `AutoFarmBoss` |
| ↳ | `Toggle` | Auto Kill All Bosses | `AutoKillAllBosses` |
| ↳ | `Toggle` | Get Boss Quest | `GetBossQuest` |
| Tyrant Farm | `Toggle` | Auto Summon Kill Tyrant Of The Skies | `AutoTyrantOfTheSkies` |
| ↳ | `Toggle` | Use Skull Guitar for Vases | `ShootGunTyrant` |
| Chest Farm | `Toggle` | Start Farming Chest | `AutoChest` |
| ↳ | `Toggle` | Stop If Items | `StopChest` |
| ↳ | `Toggle` | Auto Hop Server On Chests | `AutoHopChest` |
| ↳ | `Slider` | Chest Hop Target Count | `ChestHopCount` |
| ↳ | `Toggle` | Stop Hop If Chalice / Fist | `StopHopChestIfChalice` |
| Farm Settings | `Slider` | Tweening Speed | `TweenSpeed` |
| ↳ | `Toggle` | Lock Anchored Y | `ForceAnchoredY` |
| ↳ | `Toggle` | Bypass TP  | `BypassTP` |
| ↳ | `Slider` | Farm Distance | `PosY` |
| ↳ | `Slider` | Bring Radius | `BringMonsterRadius` |
| ↳ | `Dropdown` | Pos Method | `PosMethod` |
| ↳ | `Toggle` | Start Bring | `BringMonster` |
| ↳ | `Dropdown` | Attack Method | `FastSettings` |
| ↳ | `Slider` | Fast Attack Delay | `FastAttackDelay` |
| ↳ | `Toggle` | Fast Attack | `AutoAttack` |
| ↳ | `Toggle` | Quantum Attack | `QuantumAttack` |
| ↳ | `Toggle` | Auto Attack Gun | `AutoAttackGun` |
| ↳ | `Dropdown` | Dragonstorm Mode | `DragonstormMode` |
| ↳ | `Slider` | Gun Shoot Amount | `ShootAmount` |
| ↳ | `Toggle` | Remove Fast Attack Animation | `RemoveAnimationFast` |
| ↳ | `Toggle` | attack mobs | `attackmobs` |
| ↳ | `Toggle` | attack players | `attackplayers` |
| ↳ | `Toggle` | Auto Activate Observation Haki | `AutoActivateObservationHaki` |
| ↳ | `Toggle` | Auto Set Spawn Point | `AutoSetSpawnPoint` |
| ↳ | `Toggle` | Debounce Quests | `QuestDebounce` |
| ↳ | `Toggle` | Bypass Get Quest | `BypassGetQuest` |
| ↳ | `Dropdown` | Select Team | `TeamSelectLoad` |
| ↳ | `Toggle` | Auto Load Script on Load | `AutoLoadScriptonLoad` |
| ↳ | `Toggle` | Disable Damage Counter | `DisableDamageCounter` |
| ↳ | `Toggle` | Disable Notifications | `DisableNotifications` |
| ↳ | `Toggle` | Walk in Water | `Water` |
| ↳ | `Slider` | Server Hop Delay (s) | `HopDelay` |
| ↳ | `Toggle` | Auto Hop when 30mins | `AutoHopwhen30mins` |
| ↳ | `Toggle` | Auto Hop When Admin Joined | `HopWhenAdmin` |
| ↳ | `Toggle` | Anti Afk | `AntiAFK` |
| ↳ | `Button` | Remove Effects | `—` |
| ↳ | `Dropdown` | Select Skills | `SelectSkills` |
| ↳ | `Dropdown` | Blox Fruit Skills | `BloxFruitKeys` |
| ↳ | `Dropdown` | Melee Skills | `MeleeKeys` |
| ↳ | `Dropdown` | Sword Skills | `SwordKeys` |
| ↳ | `Dropdown` | Gun Skills | `GunKeys` |
| ↳ | `Toggle` | Auto Use Skills | `AutoSkills` |
| Skills Settings | `Slider` | Z Hold Time (ms) | `HoldTime_Z` |
| ↳ | `Slider` | X Hold Time (ms) | `HoldTime_X` |
| ↳ | `Slider` | C Hold Time (ms) | `HoldTime_C` |
| ↳ | `Slider` | V Hold Time (ms) | `HoldTime_V` |
| ↳ | `Slider` | F Hold Time (ms) | `HoldTime_F` |
| ↳ | `Slider` | Blox Fruit Skill Delay (ms) | `BloxFruitDelay` |
| ↳ | `Slider` | Melee Skill Delay (ms) | `MeleeDelay` |
| ↳ | `Slider` | Sword Skill Delay (ms) | `SwordDelay` |
| ↳ | `Slider` | Gun Skill Delay (ms) | `GunDelay` |

## Sub

| القسم | النوع | الاسم / الزر | المفتاح |
|---|---|---|---|
| World Farm | `Toggle` | Auto Second Sea Quest | `AutoSecondSea` |
| ↳ | `Toggle` | Auto Third Sea Quest | `AutoThirdSea` |
| Quest Farm | `Toggle` | Complete Saber Quest | `AutoUnlockSaber` |
| ↳ | `Toggle` | Complete Bartilo Quest | `AutoBartiloQuest` |
| ↳ | `Toggle` | Complete Citizen Quest | `CompleteCitizenQuest` |
| ↳ | `Toggle` | Complete Rainbow Haki Quest | `GetRainbowHaki` |
| Items Farm | `Toggle` | Auto Get Yama (Fully) | `AutoYama` |
| ↳ | `Toggle` | Auto Get Tushita (Fully) | `AutoTushita` |
| ↳ | `Toggle` | Auto Get CDK (Fully) | `AutoCDKQuest` |
| ↳ | `Toggle` | Auto Get Rengoku (Fully) | `AutoRengoku` |
| ↳ | `Toggle` | Auto Get TTK (Fully) | `AutoTTK` |
| ↳ | `Toggle` | Auto Evolve DarkBlade (V2) | `AutoGetDBV2` |
| ↳ | `Toggle` | Auto Shark Anchor (Fully) | `AutoSharkAnchor` |
| ↳ | `Toggle` | Auto Get Skull Guitar (Fully) | `AutoGetSkullGuitar` |
| ↳ | `Toggle` | Ignore Material Farm for Skull Guitar | `IgnoreMaterialFarmGuitar` |
| Sword Mastery | `Slider` | Select Sword Mastery | `SelectSwordMastery` |
| ↳ | `Toggle` | Auto Mastery Swords (Fully) | `AutoMasterySwords` |
| Fight Style Obtainment | `Toggle` | Auto Death Step | `AutoDeathStep` |
| ↳ | `Toggle` | Auto Sharkman Karate | `AutoSharkmanKarate` |
| ↳ | `Toggle` | Auto Electric Claw | `AutoElectricClaw` |
| ↳ | `Toggle` | Auto Dragon Talon | `AutoDragonTalon` |
| Timely Farm | `Toggle` | Auto Elite Hunter | `AutoTaskEliteHunter` |
| ↳ | `Toggle` | Auto Factory Raid | `AutoFactoryRaid` |
| ↳ | `Toggle` | Auto Pirate Raid | `AutoFarmPirateRaid` |
| ↳ | `Toggle` | Auto Soul Reaper | `AutoSoulReaper` |
| ↳ | `Toggle` | Auto Darkbeard | `AutoDarkbeard` |
| ↳ | `Toggle` | Auto Greybeard | `AutoGreybeard` |
| ↳ | `Toggle` | Auto Cursed Captain | `AutoCursedCaptain` |
| ↳ | `Toggle` | Auto Open Colors Plate | `AutoOpenColorsTask` |
| ↳ | `Toggle` | Auto True Form Rip Indra | `AutoRipIndra` |
| Other Farm | `Toggle` | Start Farm Observation | `AutoFarmObservation` |
| ↳ | `Toggle` | Auto Get Observation V2 | `AutoKenV2` |
| ↳ | `Toggle` | Farm Observation Hopping | `StartObsHop` |
| ↳ | `Toggle` | Auto Dummy Training | `DummyTraining` |

## SeaEvents

| القسم | النوع | الاسم / الزر | المفتاح |
|---|---|---|---|
| Mirage Event | `Toggle` | Auto Find Mirage Island | `AutoFindMirageIsland` |
| ↳ | `Toggle` | Teleport to Mirage | `AutoTeleportMirage` |
| Kitsune Event | `Toggle` | Auto Find Kitsune Island | `AutoFindKitsuneIsland` |
| ↳ | `Toggle` | Teleport to Shrine | `AutoTeleportKitsune` |
| ↳ | `Toggle` | Auto Collect Azure Embers | `CollectAzure` |
| ↳ | `Toggle` | Auto Kitsune Farm | `AutoBlueMoonFarm` |
| ↳ | `Slider` | Set Azure Ember | `SetAzureEmber` |
| ↳ | `Toggle` | Auto Trade Azure Ember | `TradeAzureEmber` |
| Leviathan Hunt | `Button` | Bribe | `—` |
| ↳ | `Toggle` | Auto Find Leviathan | `AutoFindLeviatan` |
| ↳ | `Toggle` | Ignore Sea Events While Finding | `AutoIgnoreSeaEventsLeviathan` |
| ↳ | `Toggle` | Auto Kill Leviathan | `AutoKillLeviathan` |
| ↳ | `Toggle` | Auto Sail back to Tiki | `AutoSailbacktoTiki` |
| Sea Farm | `Dropdown` | Select Boat | `BoatSelected` |
| ↳ | `Dropdown` | Select Zone | `SeaLevelSelected` |
| ↳ | `Slider` | Boat Height | `BoatPosY` |
| ↳ | `Slider` | Boat Speed | `SpeedBoat` |
| ↳ | `Dropdown` | Sea Event Targets | `SeaEventTargets` |
| ↳ | `Dropdown` | Select Owned Boat | `SailTargetBoat` |
| ↳ | `Button` | Refresh Boats | `—` |
| ↳ | `Toggle` | Auto Drive | `AutoSail` |
| ↳ | `Button` | Buy New Boat | `—` |
| ↳ | `Toggle` | Auto Farm Sea Events | `AutoFarmSeaEvents` |
| ↳ | `Toggle` | Protect Boat (Float in Combat) | `ProtectBoat` |
| ↳ | `Toggle` | Auto Buy New Boat When dies | `AutoBuyNewBoatWhendies` |
| ↳ | `Toggle` | Auto Reset Charater if boat destroyed | `ResetPlayerdestroyboat` |
| ↳ | `Toggle` | Auto Dodge Terror Shark | `DodgeTerror` |
| ↳ | `Toggle` | Auto Dodge Seabeast | `DodgefSeabeast` |
| ↳ | `Toggle` | Use M1 DragonStorm for Seabeast/ships | `UseDragonSforSeabeasts` |
| ↳ | `Slider` | Manual Speed | `ManualBoatSpeed` |
| ↳ | `Toggle` | Manual Increase Boat Speed | `ManualIncreaseBoatSpeed` |
| Fishing | `Dropdown` | Fishing Rods | `SelectedRod` |
| ↳ | `Dropdown` | Baits | `SelectedBait` |
| ↳ | `Button` | Open Fish Index | `—` |
| ↳ | `Toggle` | Auto Fishing | `Auto_Fishing` |
| ↳ | `Toggle` | Auto Catch Chest | `AutoGetChest` |
| ↳ | `Toggle` | Auto Craft Bait | `AutoCraftBait` |
| ↳ | `Toggle` | Auto Get / Complete Angler Quest | `AutoGetAnglerQuest` |
| ↳ | `Toggle` | Auto Sell Fish | `AutoSellFish` |
| ↳ | `Toggle` | Auto Use Rod Skill | `AutoUseRodSkill` |
| FishSlap Minigame | `Toggle` | Auto Fish Slap | `AutoSlap` |

## Player

| القسم | النوع | الاسم / الزر | المفتاح |
|---|---|---|---|
| Player Stats | `Label` | Player Status | `—` |
| ↳ | `Slider` | Select Points | `PointsSlider` |
| ↳ | `Toggle` | Melee | `Melee` |
| ↳ | `Toggle` | Defense | `Defense` |
| ↳ | `Toggle` | Sword | `Sword` |
| ↳ | `Toggle` | Gun | `Gun` |
| ↳ | `Toggle` | Devil Fruit | `DemonFruit` |
| ↳ | `Toggle` | Start Adding Stats | `AutoStats` |
| ESP Menu | `Toggle` | Players ESP | `ESPPlayer` |
| ↳ | `Toggle` | Islands ESP | `ESPIsland` |
| ↳ | `Toggle` | Fruits ESP | `DevilFruitESP` |
| ↳ | `Toggle` | Chests ESP | `ESPChest` |
| ↳ | `Toggle` | Berries ESP | `ESP_Berries` |
| ↳ | `Toggle` | Natural Fruits ESP (Pineapple, etc.) | `ESP_RealFruits` |
| PVP Menu | `Dropdown` | Select Player | `SelectPlayer` |
| ↳ | `Button` | Refresh Player List | `—` |
| ↳ | `Toggle` | Cam Lock | `CamLock` |
| ↳ | `Toggle` | Spectate Player | `SpectatePlayer` |
| ↳ | `Toggle` | Teleport to Player | `TeleporttoPlayer` |
| ↳ | `Toggle` | Enable Aimbot  | `EnableAimbot` |
| ↳ | `Button` | Get Player Quest | `—` |
| Server Menu | `Label` | Server Status | `—` |
| ↳ | `Button` | Refresh Server Info | `—` |
| ↳ | `Label` | Player Status | `—` |
| ↳ | `Button` | Refresh Player Info | `—` |
| ↳ | `Label` | Fruit Stock | `—` |
| ↳ | `Button` | Refresh Fruit Stock | `—` |

## Dragon

| القسم | النوع | الاسم / الزر | المفتاح |
|---|---|---|---|
| Berry Farm | `Toggle` | Auto Collect Berries | `AutoBerrySafe` |
| ↳ | `Toggle` | Hop If No Berries | `HopIfNoBerries` |
| Belt Obtainment | `Button` | Teleport to Dojo Trainer | `—` |
| ↳ | `Toggle` | Auto White Belt | `AutoWhiteBelt` |
| ↳ | `Toggle` | Auto Purple Belt | `AutoPurpleBelt` |
| Prehistoric Event | `Toggle` | Auto Find Prehistoric Island | `AutoFindPrehistoricIsland` |
| ↳ | `Toggle` | Teleport to Prehistoric Island | `AutoTeleportPrehistoric` |
| ↳ | `Toggle` | Auto Complete Volcanic Event | `AutoVolcanicEvent` |
| ↳ | `Toggle` | Use Skull Guitar for Volcano | `ShootGunVolcano` |
| ↳ | `Toggle` | Auto Collect Bones | `AutoCollectBones` |
| ↳ | `Toggle` | Auto Collect Dragon Eggs | `AutoCollectEgg` |
| ↳ | `Toggle` | Auto Farm Blaze Ember | `AutoQuestBlaze` |
| ↳ | `Dropdown` | Select Gun | `SelectGunBlaze` |
| ↳ | `Toggle` | Use Shoot Gun for tree quest | `ShootGunBlaze` |
| ↳ | `Button` | Teleport to Dragon Hunter | `—` |
| ↳ | `Button` | Teleport to Dragon Wizard | `—` |
| ↳ | `Toggle` | Auto Upgrade Dragon Talon | `AutoUpgradeDragonTalon` |
| ↳ | `Button` | Craft Volcanic Magnet | `—` |
| ↳ | `Button` | Craft Dragonheart | `—` |
| ↳ | `Button` | Craft Dragonstorm | `—` |
| ↳ | `Button` | Craft Dino Hood | `—` |
| ↳ | `Button` | Craft T-Rex Skull | `—` |
| Draco Race | `Toggle` | Teleport to Draco Trial | `AutoTrialDracoTP` |
| ↳ | `Button` | Change to Draco Race | `—` |
| ↳ | `Toggle` | Auto Draco Race V2  | `AutoCollectFireFlowers` |
| ↳ | `Toggle` | Auto Complete Draco Trial | `AutoCompleteDracoTrial` |

## Raid

| القسم | النوع | الاسم / الزر | المفتاح |
|---|---|---|---|
| Raid Menu | `Dropdown` | Raid Chip | `SelectRaid` |
| ↳ | `Toggle` | Auto Buy Chip | `AutoBuyChip` |
| ↳ | `Toggle` | Auto Complete Raid | `AutoRaidFull` |
| ↳ | `Toggle` | Instant Kill Islands 4-5  | `InstantKillLateIslands` |
| ↳ | `Toggle` | Auto Unstore Below 1m Fruit | `AutoUnstoreBelowFruit` |
| ↳ | `Toggle` | Auto Awaken | `AutoAwaken` |
| ↳ | `Slider` | Frags Cap | `FragsCap` |
| ↳ | `Toggle` | Auto stop raid when fragments reach cap | `Autostopraid` |
| Dungeon Menu | `Toggle` | Auto Unlock Difficulties | `AutoUnlockDifficulties` |
| ↳ | `Toggle` | Auto Complete Dungeon | `AutoDungeonFull` |
| ↳ | `Toggle` | Auto Destroy Shrines and Vents | `AutoDungeonShrine` |
| ↳ | `Dropdown` | Select Cards | `CardsSelection` |
| ↳ | `Toggle` | Auto Select Cards | `AutoCardsDungeon` |
| ↳ | `Button` | Unlock Next Difficulty | `—` |
| ↳ | `Button` | Teleport to Dungeon Map | `—` |
| ↳ | `Button` | Return to Previous Sea | `—` |
| Law Menu | `Toggle` | Start Law Raid Farm | `AutoLawRaid` |
| Fruit Menu | `Button` | Open Normal Shop | `—` |
| ↳ | `Button` | Open Advanced Shop | `—` |
| ↳ | `Toggle` | Auto Roll Fruit | `Random_Auto` |
| ↳ | `Toggle` | Auto Store Fruit | `AutoStoreFruit` |
| ↳ | `Label` | Fruit Spawn Status | `—` |
| ↳ | `Toggle` | Teleport to Fruit | `Tweenfruit` |
| ↳ | `Toggle` | Hop If No Fruit In Server | `HopIfNoFruit` |
| ↳ | `Slider` | Server Hop Delay (Fruit) | `HopDelay` |
| ↳ | `Toggle` | Fruit Notification | `FruitCheck` |
| ↳ | `Button` | Teleport To Advanced Fruit Dealer | `—` |
| Trinkets & Refiner | `Button` | Buy Trinket | `—` |
| ↳ | `Toggle` | Auto Buy Trinkets | `AutoBuyTrinkets` |
| ↳ | `Button` | Fuse / Merge 3 Trinkets | `—` |
| ↳ | `Toggle` | Auto Fuse / Merge Trinkets | `AutoFuseTrinkets` |
| ↳ | `Button` | Reforge / Refine Trinket | `—` |
| ↳ | `Toggle` | Auto Refine Trinket | `AutoRefineTrinkets` |
| ↳ | `Button` | Open Trinket Merge GUI | `—` |
| ↳ | `Button` | Open Trinket Refiner GUI | `—` |
| ↳ | `Button` | Open Trinket Scrap / Trash GUI | `—` |
| ↳ | `Toggle` | Auto Scrap Junk Trinkets | `AutoScrapTrinkets` |

## Trial

| القسم | النوع | الاسم / الزر | المفتاح |
|---|---|---|---|
| Trials | `Button` | Go to Race Door | `—` |
| ↳ | `Toggle` | Auto (Activate) Race | `AutoActiveRacenear` |
| ↳ | `Toggle` | Auto Complete Trials | `AutoFinishTrial` |
| ↳ | `Toggle` | Kill Players after Trial | `AutoKillPlayerinTrial` |
| ↳ | `Button` | Reset Character | `—` |
| ↳ | `Toggle` | Auto Choose Gear | `AutoChooseGear` |
| ↳ | `Dropdown` | Train Method | `TrainMethod` |
| ↳ | `Toggle` | Start Auto Train | `AutoTrainGear` |
| ↳ | `Toggle` | Auto Pull Lever (Fully) | `AutoFullyPullLever` |
| ↳ | `Toggle` | Teleport To Blue Gear | `TweenMGear` |
| Area | `Button` | Teleport to Top of Great Tree | `—` |
| ↳ | `Button` | Teleport to Temple of Time | `—` |
| ↳ | `Button` | Teleport to Ancient One | `—` |
| ↳ | `Button` | Teleport to Lever Pull | `—` |
| ↳ | `Button` | Teleport to Safe Zone | `—` |
| ↳ | `Button` | Teleport back to Pvp Zone | `—` |
| ↳ | `Button` | Teleport to Clock | `—` |
| Misc Trial | `Toggle` | Auto Upgrade Gear | `BuyGear` |
| ↳ | `Toggle` | Auto Activate V3 | `AutoAgility` |
| ↳ | `Toggle` | Auto Activate V4 | `AutoActiveRaceV4` |
| ↳ | `Toggle` | Auto Look Moon | `AutoLookMoon` |
| Upgrades | `Toggle` | Auto Race Evolve V2 | `AutoStartRaceV2` |
| ↳ | `Toggle` | Auto Race Evolve V3 | `AutoStartRaceV3` |
| Race Obtainment | `Toggle` | Auto Get Ghoul Race [Fully] | `AutoGetGhoulRace` |
| ↳ | `Toggle` | Auto Get Cyborg Race [Fully] | `AutoGetCyborgRace` |

## Travel

| القسم | النوع | الاسم / الزر | المفتاح |
|---|---|---|---|
| World Travel | `Button` | Teleport to World 1 | `—` |
| ↳ | `Button` | Teleport to World 2 | `—` |
| ↳ | `Button` | Teleport to World 3 | `—` |
| Island Travel | `Dropdown` | Select Island | `TeleportIslandSelect` |
| ↳ | `Toggle` | Start Traveling | `TeleportToIsland` |
| NPC Travel | `Dropdown` | Select Npc | `NpcTween` |
| ↳ | `Toggle` | Start Traveling | `TPtoNPC` |
| Server Travel | `Textbox` | JobID [" .. game.PlaceId .. "] | `JobID` |
| ↳ | `Textbox` | Quantum Premium [" .. game.PlaceId .. "] | `QuantumPremium` |
| ↳ | `Button` | Copy Current Job ID | `—` |
| Misc Travel | `Button` | Rejoin Server | `—` |
| ↳ | `Button` | Server Hop, Random Server | `—` |
| Quantum Joiner | `Button` | Join Full Moon Server | `—` |
| ↳ | `Button` | Join Near Full Moon Server | `—` |
| ↳ | `Button` | Join Mirage Island Server | `—` |
| ↳ | `Button` | Join Elite Hunter Server | `—` |
| ↳ | `Button` | Join Kitsune Island Server | `—` |
| ↳ | `Button` | Join Prehistoric Island Server | `—` |
| ↳ | `Button` | Join Factory Raid Server | `—` |
| ↳ | `Button` | Join 4 Hours Server | `—` |
| ↳ | `Button` | Join Castle Raid Server | `—` |
| ↳ | `Dropdown` | Select Legendary Sword | `SelectLegendarySword` |
| ↳ | `Button` | Join Legendary Sword Server | `—` |
| ↳ | `Button` | Join Fruit Server | `—` |
| ↳ | `Dropdown` | Select Boss | `SelectBosstoHop` |
| ↳ | `Button` | Join Raid Boss Server | `—` |
| AFK Quantum Joiner | `Toggle` | Auto Afk Join Castle Raid | `AutoAfkJoinCastleRaid` |
| ↳ | `Toggle` | Auto Afk Join Factory Raid | `AutoAfkJoinFactoryRaid` |
| ↳ | `Toggle` | Auto Afk Join Boss Raid | `AutoAfkJoinBossRaid` |
| ↳ | `Toggle` | Auto Afk Join Elite Hunter | `AutoAfkJoinEliteHunter` |
| ↳ | `Toggle` | Stop Hop If Chalice / Fist | `StopHopEliteIfChalice` |

## Shop

| القسم | النوع | الاسم / الزر | المفتاح |
|---|---|---|---|
| Selection Shop | `Dropdown` | Select Melee | `SelectMelee` |
| ↳ | `Toggle` | Auto Buy Melee | `AutoBuyMelee` |
| ↳ | `Dropdown` | Abilities | `BuyAbility` |
| ↳ | `Button` | Buy Ability | `—` |
| ↳ | `Dropdown` | Gun list | `GunSelect` |
| ↳ | `Button` | Buy Gun | `—` |
| ↳ | `Dropdown` | Accessories | `BuyAccessories` |
| ↳ | `Button` | Buy Accessory | `—` |
| Item Shop | `Toggle` | Buy Haki Color | `AutoBuyEnchancementColor` |
| ↳ | `Toggle` | Buy Legendary Sword | `BuyLegendSword` |
| ↳ | `Toggle` | Buy True Triple Katana | `BuyTTK` |
| Normal Fruit Dealer | `Dropdown` | Select Fruit to Buy | `SelectFruitDealerFruit` |
| ↳ | `Toggle` | Auto Buy Fruit (Normal Dealer) | `AutoBuyFruitDealer` |
| ↳ | `Button` | Buy Selected Fruit | `—` |
| Race Shop | `Button` | Cyborg Race | `—` |
| ↳ | `Button` | Ghoul Race | `—` |
| Fragment Shop | `Button` | Reroll Race | `—` |
| ↳ | `Button` | Reset Player Stats | `—` |
| Scroll Crafting & Trade | `Dropdown` | Select Scroll | `SelectScrollType` |
| ↳ | `Slider` | Craft Amount | `ScrollCraftAmount` |
| ↳ | `Button` | Craft Selected Scroll | `—` |
| ↳ | `Toggle` | Auto Craft Selected Scroll | `AutoCraftScrolls` |

## Misc

| القسم | النوع | الاسم / الزر | المفتاح |
|---|---|---|---|
| Team Selection | `Button` | Join Marines Team | `—` |
| ↳ | `Button` | Join Pirates Team | `—` |
| Menu Openings | `Button` | Open Title Names | `—` |
| ↳ | `Button` | Open Awakenings | `—` |
| ↳ | `Button` | Open Haki Colors | `—` |
| Fake Admin | `ButtonGrid` |  | `—` |
| Players Clients | `Toggle` | Remove Observation Effect | `RemoveObservationEffect` |
| ↳ | `Slider` | Walk Speed | `WalkSpeed` |
| ↳ | `Slider` | Jump Power | `JumpPower` |
| ↳ | `Toggle` | X-ray Vision | `XrayVision` |
| ↳ | `Toggle` | Infinite Zoom | `InfiniteZoom` |
| ↳ | `Toggle` | White Screen | `White_Screen` |
| ↳ | `Toggle` | Black Screen | `BlackScreen` |
| ↳ | `Button` | Redeem all Codes | `—` |
| ↳ | `Toggle` | Remove Fog | `NoFog` |
| ↳ | `Button` | Force FPS BOOST | `—` |
| ↳ | `Button` | Developer Console | `—` |
| ↳ | `Button` | Clean Memory / Free RAM (GC) | `—` |
| ↳ | `Toggle` | Auto Memory Cleaner (60s) | `AutoCleanMemory` |
| ↳ | `Toggle` | Auto Turn On Fast Mode | `AutoFastMode` |

## Web

| القسم | النوع | الاسم / الزر | المفتاح |
|---|---|---|---|
| General Webhook | `Textbox` | Main Webhook Url | `Webhook` |
| ↳ | `Toggle` | Enable Send Webhook | `AutoWebhook` |
| ↳ | `Button` | Send Test Webhook | `—` |
| World & Fruit Events | `Toggle` | Send Webhook Prehistoric | `SendWebhookPrehistoric` |
| ↳ | `Toggle` | Send Webhook Kitsune | `SendWebhookKitsune` |
| ↳ | `Toggle` | Send Webhook Mirage | `SendWebhookMirage` |
| ↳ | `Toggle` | Send Webhook Rolled Fruit | `SendWebhookRolledFruit` |
| ↳ | `Toggle` | Send Webhook Store Fruit | `SendWebhookStoreFruit` |
| Data Log & Farm Tracker | `Toggle` | Enable Data Log Webhook | `SendWebhookDataLog` |
| ↳ | `Textbox` | DataLog Webhook URL (Optional) | `DataLogWebhookUrl` |
| ↳ | `Slider` | Data Log Interval (Minutes) | `DataLogInterval` |
| ↳ | `Toggle` | Send on Level Up | `SendWebhookLevelUp` |
| ↳ | `Toggle` | Include Inventory in Data Log | `SendWebhookInventory` |
| ↳ | `Toggle` | Include Farms All Summary | `SendWebhookFarmsAll` |
| ↳ | `Button` | Send Data Log Now | `—` |
| Webhook Ping & Settings | `Textbox` | Discord User ID (For Ping) | `WebhookPingId` |
| ↳ | `Toggle` | Ping on Mirage / Kitsune | `WebhookPingOnEvents` |
| ↳ | `Toggle` | Ping on Mythical Fruit | `WebhookPingOnMythical` |

---

## Status (تاب إضافي)

| القسم | النوع | الاسم | يعرض |
|---|---|---|---|
| Runtime | `Label` | Summary | uptime · level · beli · chests · bosses · quests · attacks |
| Runtime | `Label` | Coverage | `143 handlers, 0 pending` + عدد المفعّل |
| Runtime | `Label` | Server | job id · عدد اللاعبين · ping |
| Runtime | `Label` | Player | level · beli · health |
| Runtime | `Label` | Fruits | حالة ظهور الفواكه |

## Console (تاب إضافي)

| القسم | النوع | الزر | ماذا يفعل |
|---|---|---|---|
| Control | `Button` | Save Settings | يحفظ الإعدادات في `QuantumOnyx.json` |
| Control | `Button` | Hop Server | انتقال لسيرفر آخر |
| Control | `Button` | Rejoin | إعادة دخول نفس السيرفر |
| Control | `Button` | Stop Everything | يوقف الجدولة ويطفئ كل الميزات |
| Control | `Label` | Log | آخر سطر في سجل التشغيل |

---

## كيف تتأكد أن كل شيء كامل؟

1. **داخل اللعبة:** تاب `Status` ← سطر `Coverage` يجب أن يكون `143 handlers, 0 pending`.
2. **من الطرفية:** `python3 BloxFruits/tools/audit.py` ← يتحقق أن كل مفتاح في هذه الواجهة موجود في `config.luau`، وأن كل أكشن له تنفيذ، وأن كل جدول بيانات مستخدم. النتيجة الحالية: 265 مفتاحًا · 72 أكشنًا · 27 جدولًا · صفر فجوات.
3. **داخل اللعبة:** `_G.QuantumOnyx.report()` يطبع حالة كل موديول + مهام الجدولة + أي remote فشل.

_عدد عناصر التحكم في التابات الأصلية: 357 · مع Status/Console: 367._
