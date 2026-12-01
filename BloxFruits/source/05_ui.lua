-- This File Deobfuscation With Arena Devs.
--
-- Reconstructed UI tree (Quantum Onyx).
-- Source: PROTO 5871207 and friends in BloxFruits.deobfuscated.lua — each block below is one
-- leaf of the VM, its strings were the literal arguments of the UI calls.
-- Argument grouping is heuristic (order of the literal pool), names/descriptions are exact.

-- PROTO 5871207 / state 13803
ui.CreateDropdown("SeaLevelSelected", "ZoneList", "Select Zone")

-- PROTO 5871207 / state 479099
ui.addButton("Join Full Moon Server", "Quantum Joiner")
ui.addMenu()
ui.addButton("LegendarySwordNames")
ui.addButton("Join Near Full Moon Server")
ui.addButton("Join Mirage Island Server", "Join Elite Hunter Server")
ui.addButton("Join Kitsune Island Server")
ui.addButton()
ui.addButton("Join Prehistoric Island Server")
ui.addButton("Join Factory Raid Server")
ui.addButton("Join 4 Hours Server")
ui.addButton("Join Castle Raid Server", "SelectLegendarySword", "Select Legendary Sword")

-- PROTO 5871207 / state 562313
ui.CreateToggle("AutoChooseGear", "TrainMethods", "Auto Choose Gear")

-- PROTO 5871207 / state 1849011
ui.addButton("Open Awakenings", "OpenAwakenings")

-- PROTO 5871207 / state 2326839
ui.CreateDropdown("AutoFarmBoss")
ui.CreateToggle("Auto Farm Boss")
ui.CreateToggle("Auto Kill All Bosses", "AutoKillAllBosses", "GetBossQuest")
ui.CreateToggle("Automatically takes the boss quest before attacking", "Get Boss Quest", "turn on auto skill or gun shooting for destroying vases")
ui.addMenu("Auto Summon Kill Tyrant Of The Skies")
ui.CreateToggle()
ui.CreateToggle("Uses Skull Guitar custom shoot to destroy Tyrant vases", "Use Skull Guitar for Vases", "ShootGunTyrant")
ui.addMenu("AutoChest")
ui.CreateToggle("Start Farming Chest", "Gold", "Silver")
ui.CreateDropdown("Silver", "Diamond", "Gold")
ui.CreateToggle("Stop If Items", "StopChest", "AutoHopChest")
ui.CreateToggle("Number of shots to fire per attack cycle", "ChestHopCount", "Chest Hop Target Count")
ui.CreateSlider("Stop Hop If Chalice / Fist", "StopHopChestIfChalice")
ui.CreateToggle("Home", "Lerp")
ui.addSection("TweenService", "TweenMode", "Farm Settings")
ui.addMenu("Lerp")
ui.CreateDropdown("Tween Option", "Tweening Speed")
ui.CreateSlider("TweenSpeed", "Farm Distance", "PosY")
ui.CreateSlider("Bring Radius")
ui.CreateSlider("BringMonsterRadius", "Pos Method", "Orbit")
ui.CreateDropdown("Legit Attack", "Start Bring")
ui.CreateToggle("BringMonster", "Fast Attack")
ui.CreateDropdown("FastSettings", "Fast Attack", "Attack Method")
ui.CreateSlider("Fast Attack Delay", "FastAttackDelay", "Fast Attack")
ui.CreateToggle("AutoAttack")
ui.CreateToggle("QuantumAttack", "Quantum Attack", "AutoAttackGun")
ui.CreateToggle("Auto Attack Gun", "DragonstormMode", "Spread Damage")
ui.CreateDropdown("Single Damage", "Gun Shoot Amount")
ui.CreateSlider("ShootAmount", "Gets the quest without teleporting to the quest NPC")
ui.CreateToggle("RemoveAnimationFast", "Remove Fast Attack Animation", "attackmobs")
ui.CreateToggle("attack mobs")
ui.CreateToggle("attack players", "attackplayers", "Auto Activate Observation Haki")
ui.CreateToggle("AutoSetSpawnPoint")
ui.CreateToggle("Auto Set Spawn Point", "callback")
ui.CreateToggle("QuestDebounce", "Debounce Quests", "BypassGetQuest")
ui.CreateToggle("Marines", "TeamSelectLoad")
ui.CreateDropdown("Select Team", "Auto Load Script on Load", "AutoLoadScriptonLoad")
ui.CreateToggle("Works on higher unc executors", "callback", "DisableDamageCounter")
ui.CreateToggle("Disable Damage Counter", "ToggleDamageCounter", "Disable Notifications")
ui.CreateToggle("callback", "Water", "Walk in Water")
ui.CreateToggle("ToggleHopAdmin", "Auto Hop When Admin Joined", "HopWhenAdmin")
ui.CreateToggle("AntiAFK", "Anti Afk", "callback")
ui.CreateToggle("RemoveEffects")
ui.addButton("RemoveEffects", "Remove Effects")

-- PROTO 5871207 / state 2509099
ui.addButton("Shop")
ui.addSection("Selection Shop")
ui.addMenu("MeleeNames", "Select Melee", "SelectMelee")

-- PROTO 5871207 / state 2879783
ui.CreateDropdown("Slingshot")
ui.addButton("GunNames", "Buy Ability", "GunSelect")

-- PROTO 5871207 / state 2917042
ui.addMenu("SelectPlayer", "callback")
ui.CreateDropdown()
ui.addButton("Refresh Player List", "CamLock", "OnCamLockToggle")
ui.CreateToggle("SpectatePlayer", "callback", "Spectate Player")
ui.CreateToggle("OnSpectateToggle", "OnTPPlayerToggle", "Teleport to Player")
ui.CreateToggle("callback", "TeleporttoPlayer")
ui.CreateToggle("EnableAimbot", "Enable Aimbot ", "Get Player Quest")

-- PROTO 5871207 / state 3034765
ui.addButton("NoFog")
ui.CreateToggle("Remove Fog", "ForceFPSBoost", "Force FPS BOOST")

-- PROTO 5871207 / state 3140250
ui.CreateToggle("AutoBuyMelee", "Auto Buy Melee", "Abilities")

-- PROTO 5871207 / state 3190689
ui.addButton("Buy Trinket", "Trinkets & Refiner", "BuyTrinket")

-- PROTO 5871207 / state 3244670
ui.addButton("ToggleUpgradeDragonTalon", "callback", "Auto Upgrade Dragon Talon")
ui.CreateToggle("AutoUpgradeDragonTalon", "Craft Volcanic Magnet")
ui.addButton("Craft Dragonheart")
ui.addButton("AutoTrialDracoTP")
ui.addButton("Craft Dragonstorm", "Craft Dino Hood")
ui.addButton("Craft T-Rex Skull", "Draco Race")
ui.addMenu("Teleport to Draco Trial")
ui.CreateToggle("ChangeDracoRace", "_AutoTrialDracoToggle", "Change to Draco Race")

-- PROTO 5871207 / state 3414507
ui.addButton("Open Trinket Scrap / Trash GUI", "OpenTrinketScrapGUI")

-- PROTO 5871207 / state 3767673
ui.addButton("TPDungeonHub", "Teleport to Dungeon Map")

-- PROTO 5871207 / state 3862883
ui.addButton("don't turn off Auto Drive when farming sea events, it's connected", "Floats your boat high in the air when fighting sea events to prevent damage", "AutoFarmSeaEvents")
ui.CreateToggle("AutoRepairBoat", "Auto Repair Boat", "Protect Boat (Float in Combat)")
ui.CreateToggle("AutoBuyNewBoatWhendies", "Auto Buy New Boat When dies", "ResetPlayerdestroyboat")
ui.CreateToggle("Auto Reset Charater if boat destroyed", "Auto Dodge Terror Shark")
ui.CreateToggle("DodgeTerror", "DodgefSeabeast")
ui.CreateToggle("Auto Dodge Seabeast", "UseDragonSforSeabeasts")
ui.CreateToggle("Use M1 DragonStorm for Seabeast/ships")
ui.CreateSlider("ManualBoatSpeed", "Manual Speed", "Manual Increase Boat Speed")
ui.CreateToggle("Fishing", "RodsList")
ui.addMenu("SelectedRod", "Fishing Rods")

-- PROTO 5871207 / state 3909163
ui.CreateSlider("SpeedBoat", "Boat Speed", "SeaEventTargets")

-- PROTO 5871207 / state 3919741
ui.addSection("Halloween Event")
ui.CreateToggle("Default", "Auto Hunt Pumpkin", "SaveKey")
ui.CreateToggle("Callback", "Auto Spooky Gacha", "AutoRollSpookyGacha")
ui.CreateToggle("Default", "ESP Pumpkins", "ESP Halloween")
ui.CreateToggle("Secret Quests")
ui.addMenu("AutoCompleteSecretQuests", "Auto Complete Secret Quests")
ui.CreateToggle("None")
ui.addLabel("Secret Quests Tracker", "SecretTrackerLabel", "Checking progress...")
ui.CreateDropdown("None", "SecretTrackerDropdown", "Finished Secret Quests")
ui.addButton("Melee", "Refresh Secret Quests Tracker", "SelectWeapon")
ui.addMenu("Main Farm", "Gun", "Melee")
ui.CreateDropdown("Nearest", "No Quest")
ui.CreateDropdown("Quest", "Quest", "FarmMode")
ui.CreateSlider("Auto Farm")
ui.CreateToggle("AutoFarm")
ui.CreateToggle("Accept Quest for Bones/Cakes", "AcceptQuests", "Take Quest")
ui.CreateToggle("MasteryFarm", "Enable Mastery")
ui.CreateToggle("HealthMob")
ui.CreateSlider("Health Mob%", "Auto_Random_Surprise", "Auto Random Surprise")
ui.CreateToggle("AutoPray")
ui.CreateToggle("Auto Pray")
ui.CreateToggle("Auto Try Luck", "AutoTryLuck")
ui.CreateToggle("Auto Katakuri", "AutoFarmPrince", "Ignore Katakuri")
ui.CreateToggle("Auto Dough King")
ui.CreateToggle("AutoDoughKing", "this function will make the Auto Dough King only focus on boss and will not try to get chalice")
ui.CreateToggle("Ignore Farm Dough King Item", "IgnoreDoughChaliceFarm", "Select Material")

-- PROTO 5871207 / state 4026929
ui.addButton("Open Trinket Refiner GUI")

-- PROTO 5871207 / state 4311634
ui.addButton("Law Menu")
ui.addMenu("Start Law Raid Farm")
ui.CreateToggle("AutoLawRaid", "task", "wait")
ui.addSection()
ui.addMenu("Open Normal Shop", "Fruit Menu", "OpenNormalFruitShop")

-- PROTO 5871207 / state 4470959
ui.addButton("TPDungeonBack", "Return to Previous Sea")

-- PROTO 5871207 / state 4564710
ui.CreateDropdown("OpenFishIndex", "Open Fish Index")

-- PROTO 5871207 / state 5354361
ui.addButton("Buy Gun", "BuyAccessories", "Accessories")

-- PROTO 5871207 / state 5426889
ui.addButton("Automatically scraps surplus trinkets for simulation data")
ui.CreateToggle("Auto Scrap Junk Trinkets", "AutoScrapTrinkets", "Trial")
ui.addMenu("InitTempleOfTime", "InitTempleOfTime")

-- PROTO 5871207 / state 5473403
ui.CreateDropdown("AutoCardsDungeon", "Auto Select Cards")
ui.CreateToggle("Unlock Next Difficulty", "UnlockDungeonDifficulty")

-- PROTO 5871207 / state 5869965
ui.CreateToggle("Sea_1")
ui.CreateSlider("CreateTextbox", "Sea_1", "Sea_2")

-- PROTO 5871207 / state 5963064
ui.CreateDropdown("Start Traveling")
ui.CreateToggle("TeleportToIsland", "NPCList", "_TravelToggle")
ui.addMenu("NPC Travel", "NpcTween")

-- PROTO 5871207 / state 6321683
ui.addButton("ServerHop", "Server Hop, Random Server")

-- PROTO 5871207 / state 6412548
ui.addButton("Auto Refine Trinket")
ui.CreateToggle("AutoRefineTrinkets", "Open Trinket Merge GUI", "OpenTrinketMergeGUI")

-- PROTO 5871207 / state 6432709
ui.addButton("FuseTrinkets", "Auto Buy Trinkets")
ui.CreateToggle("AutoBuyTrinkets", "Fuse / Merge 3 Trinkets")

-- PROTO 5871207 / state 7021928
ui.addButton("callback", "AutoCleanMemory")
ui.CreateToggle("Auto Memory Cleaner (60s)")
ui.CreateToggle("OnFastModeToggle", "Automatically enables the game's built-in Fast Mode setting to maximize FPS", "Auto Turn On Fast Mode")
ui.addSection("General Webhook")
ui.addMenu("Main Webhook Url", "Webhook", "CreateTextbox")
ui.CreateToggle("SendTestWebhook", "Send Test Webhook")

-- PROTO 5871207 / state 7087398
ui.addButton("Raids_Chip")
ui.CreateToggle("AutoCollectFireFlowers", "Auto Draco Race V2 ", "Raid")
ui.addMenu("Raid Chip")

-- PROTO 5871207 / state 7591611
ui.addButton("Select Boat", "BoatsList", "Sevent")
ui.addMenu("PirateBrigade", "BoatSelected")

-- PROTO 5871207 / state 7914406
ui.addButton("AutoWhiteBelt")
ui.CreateToggle("Auto White Belt", "Auto Purple Belt")
ui.CreateToggle("AutoPurpleBelt", "Dragon")
ui.addSection("Prehistoric Event")
ui.addMenu("AutoFindPrehistoricIsland", "Auto Find Prehistoric Island")
ui.CreateToggle("_FindPrehistoricIsland", "AutoTeleportPrehistoric")
ui.CreateToggle("Teleport to Prehistoric Island", "Uses Skull Guitar custom shoot to patch the volcano", "Auto Complete Volcanic Event")
ui.CreateToggle("Use Skull Guitar for Volcano")
ui.CreateToggle("ShootGunVolcano", "AutoCollectBones", "Auto Collect Bones")
ui.CreateToggle("Auto Collect Dragon Eggs")
ui.CreateToggle("AutoCollectEgg")
ui.CreateToggle("AutoQuestBlaze", "Auto Farm Blaze Ember", "Bazooka")
ui.CreateDropdown("Use Shoot Gun for tree quest", "ShootGunBlaze")
ui.CreateToggle("Teleport to Dragon Hunter", "TPDragonHunter")

-- PROTO 5871207 / state 8355601
ui.CreateDropdown("GetAllBoats", "GetAllBoats")

-- PROTO 5871207 / state 8878992
ui.addButton("Teleport to Dragon Wizard", "TPDragonWizard")

-- PROTO 5871207 / state 9263897

-- PROTO 5871207 / state 9692740
ui.CreateToggle("Auto Buy Chip", "AutoBuyChip", "this will ignore fruit skins")
ui.CreateToggle("Automatically unlocks Hard and Challenge difficulties using Simulation Data", "_AutoRaidToggle")
ui.CreateToggle("AutoUnstoreBelowFruit", "Auto Unstore Below 1m Fruit", "Auto Awaken")
ui.CreateToggle("Frags Cap", "FragsCap")
ui.CreateSlider("Auto stop raid when fragments reach cap", "Autostopraid")
ui.CreateToggle("Dungeon Menu", "AutoUnlockDifficulties", "Auto Unlock Difficulties")
ui.CreateToggle("Auto Complete Dungeon", "AutoDungeonFull", "Auto Destroy Shrines and Vents")
ui.CreateToggle("DungeonCards", "CardsSelection", "Select Cards")

-- PROTO 5871207 / state 10105022
ui.addButton("Remove Observation Effect", "Misc")
ui.addSection("Players Clients")
ui.CreateToggle("SetJumpPower", "Walk Speed")
ui.CreateSlider("callback", "WalkSpeed", "callback")
ui.CreateSlider("JumpPower")
ui.CreateToggle("XrayVision", "X-ray Vision", "ToggleXray")
ui.CreateToggle("ToggleInfiniteZoom", "callback", "callback")
ui.CreateToggle("BlackScreen", "callback", "Black Screen")
ui.CreateToggle("Redeem all Codes", "RedeemAllCodes")

-- PROTO 5871207 / state 10190568
ui.CreateDropdown("Join Raid Boss Server", "JoinRaidBossServer")

-- PROTO 5871207 / state 10543144
ui.CreateDropdown("SelectedBait", "BaitsList", "Baits")

-- PROTO 5871207 / state 11002972
ui.addButton("Heavenly Blood", "Heightened Senses", "Energy Core")
ui.CreateToggle("AutoFinishTrial", "Auto Complete Trials")
ui.CreateToggle("Kill Players after Trial", "AutoKillPlayerinTrial")
ui.CreateToggle("Reset Character", "ResetCharHead")

-- PROTO 5871207 / state 11118448
ui.addButton("BuyCyborgRace", "Race Shop")
ui.addMenu("Cyborg Race")

-- PROTO 5871207 / state 11301830
ui.addButton("Server Menu")
ui.addMenu("Server Status")
ui.addLabel("Loading...", "Auto Collect Berries", "_ServerInfo")
ui.addLabel("Loading...", "Player Status", "AutoBerrySafe")
ui.addLabel("Fruit Stock", "Loading fruit stock...")
ui.addButton("Refresh Fruit Stock", "Dragon")
ui.addMenu("Berry Farm")
ui.CreateToggle("Hop If No Berries", "HopIfNoBerries")
ui.addMenu("Belt Obtainment", "Teleport to Dojo Trainer", "TPDojoTrainer")

-- PROTO 5871207 / state 11364388
ui.addButton("CleanMemory", "Clean Memory / Free RAM (GC)")

-- PROTO 5871207 / state 11818588
ui.addMenu("Blox Fruit", "Melee", "Gun")
ui.CreateDropdown("Blox Fruit Skills", "Z", "BloxFruitKeys")
ui.CreateDropdown("C", "Z", "X")
ui.CreateDropdown("Z", "Sword Skills", "SwordKeys")
ui.CreateDropdown("Z", "step", "Gun Skills")
ui.CreateDropdown("Z", "X", "Auto Use Skills")
ui.addMenu("Skills Settings", "Z Hold Time (ms)", "HoldTime_Z")
ui.CreateSlider("step", "X Hold Time (ms)", "HoldTime_X")
ui.CreateSlider("step", "C Hold Time (ms)", "HoldTime_C")
ui.CreateSlider("V Hold Time (ms)")
ui.CreateSlider("HoldTime_V", "step", "step")
ui.CreateSlider("F Hold Time (ms)", "HoldTime_F", "step")
ui.CreateSlider("step", "MeleeDelay")
ui.CreateSlider("Melee Skill Delay (ms)", "step")
ui.CreateSlider("Sword Skill Delay (ms)", "SwordDelay", "GunDelay")
ui.CreateSlider("Gun Skill Delay (ms)", "step", "Sub")
ui.addSection("AutoSecondSea")
ui.addMenu("Auto Second Sea Quest")
ui.CreateToggle("Auto Third Sea Quest", "AutoThirdSea", "Quest Farm")
ui.addMenu("Complete Saber Quest")
ui.CreateToggle("AutoUnlockSaber")
ui.CreateToggle("AutoBartiloQuest", "Complete Bartilo Quest", "Complete Citizen Quest")
ui.CreateToggle("CompleteCitizenQuest")
ui.CreateToggle("Complete Rainbow Haki Quest", "GetRainbowHaki")
ui.addMenu("Items Farm", "AutoYama")
ui.CreateToggle("Auto Get Yama (Fully)", "AutoTushita", "Auto Get Tushita (Fully)")
ui.CreateToggle("Auto Get Rengoku (Fully)")
ui.CreateToggle("AutoRengoku", "Auto Get TTK (Fully)", "AutoTTK")
ui.addMenu("Sword Mastery", "Auto Mastery Swords (Fully)")
ui.CreateToggle("AutoMasterySwords", "AutoDeathStep", "Fight Style Obtainment")
ui.addMenu("Auto Death Step")
ui.CreateToggle("Auto Sharkman Karate")
ui.CreateToggle("AutoSharkmanKarate", "Auto Electric Claw", "AutoElectricClaw")
ui.CreateToggle("AutoDragonTalon", "Auto Dragon Talon", "Timely Farm")
ui.addSection("Auto Elite Hunter")
ui.CreateToggle("AutoTaskEliteHunter", "AutoFactoryRaid", "Auto Factory Raid")
ui.CreateToggle("AutoFarmPirateRaid", "Auto Pirate Raid")
ui.CreateToggle("AutoSoulReaper", "Auto Soul Reaper", "AutoDarkbeard")
ui.CreateToggle("AutoGreybeard", "Auto Greybeard")
ui.CreateToggle("Auto Cursed Captain", "AutoCursedCaptain")
ui.CreateToggle("AutoOpenColorsTask", "Auto Open Colors Plate")
ui.CreateToggle("AutoRipIndra")
ui.CreateToggle("Auto True Form Rip Indra")
ui.addMenu("Other Farm", "AutoFarmObservation", "Start Farm Observation")
ui.CreateToggle("Auto Get Observation V2", "AutoKenV2", "StartObsHop")
ui.CreateToggle("Farm Observation Hopping", "Auto Dummy Training", "DummyTraining")
ui.CreateToggle("AutoFindMirageIsland", "Sevent", "Mirage Event")
ui.addSection("Auto Find Mirage Island")
ui.CreateToggle("AutoTeleportMirage", "Teleport to Mirage")
ui.CreateToggle("Kitsune Event")
ui.addMenu("Auto Find Kitsune Island", "AutoFindKitsuneIsland")
ui.CreateToggle("Teleport to Shrine", "AutoTeleportKitsune")
ui.CreateToggle("Auto Collect Azure Embers", "CollectAzure", "SetAzureEmber")
ui.CreateSlider("Auto Trade Azure Ember", "TradeAzureEmber")
ui.CreateToggle("BribeLeviathan", "Leviathan Hunt")
ui.addMenu("Bribe")

-- PROTO 5871207 / state 12513520
ui.CreateDropdown("Refresh Boats")
ui.addButton("ESPMyBoat", "ESP My Boat")
ui.CreateToggle("AutoSail")
ui.CreateToggle("Auto Drive", "BuyNewBoat", "Buy New Boat")

-- PROTO 5871207 / state 12520126
ui.addButton("Automatically merges 3 matching trinkets to upgrade grade", "Auto Fuse / Merge Trinkets", "AutoFuseTrinkets")
ui.CreateToggle("RefineTrinket", "Reforge / Refine Trinket")

-- PROTO 5871207 / state 12741787
ui.addButton("Automatically crafts scrolls when you have sufficient materials", "Auto Craft Selected Scroll", "AutoCraftScrolls")
ui.CreateToggle("Misc")
ui.addSection("Team Selection")
ui.addMenu("Join Marines Team")
ui.addButton("Join Pirates Team")
ui.addButton("Open Title Names", "Menu Openings")
ui.addMenu("OpenTitleNames")

-- PROTO 5871207 / state 13104846
ui.addButton("Buy Accessory", "Buy Haki Color")
ui.addMenu("Item Shop", "DealerFruitList")
ui.CreateToggle("AutoBuyEnchancementColor")
ui.CreateToggle("BuyLegendSword", "Buy Legendary Sword")
ui.CreateToggle("Buy True Triple Katana", "BuyTTK", "Buddha-Buddha")
ui.addSection("SelectFruitDealerFruit")
ui.addMenu("Normal Fruit Dealer")

-- PROTO 5871207 / state 13544684
ui.CreateDropdown("TPtoNPC")
ui.CreateToggle("Start Traveling", "game", "Travel")
ui.addSection("Server Travel", "TeleportJobID")
ui.addMenu("PlaceId", "]", "CreateTextbox")
ui.addButton("RejoinServer", "Copy Current Job ID")
ui.addMenu("Misc Travel", "Rejoin Server")

-- PROTO 5871207 / state 13704856
ui.addButton("WebhookPingId")
ui.addMenu("Discord User ID (For Ping)", "Webhook Ping & Settings", "CreateTextbox")
ui.CreateToggle("Ping on Mirage / Kitsune", "WebhookPingOnEvents", "Ping on Mythical Fruit")

-- PROTO 5871207 / state 14189055
ui.addButton("OpenAdvFruitShop", "Open Advanced Shop")

-- PROTO 5871207 / state 14556197
ui.addButton("Join Legendary Sword Server")
ui.addButton("BossHopNames", "Join Fruit Server", "SelectBosstoHop")

-- PROTO 5871207 / state 15301790
ui.CreateDropdown("AutoBuyFruitDealer", "Auto Buy Fruit (Normal Dealer)")
ui.CreateToggle("BuySelectedFruit", "Buy Selected Fruit")

-- PROTO 5871207 / state 15367912
ui.addButton("SendWebhookPrehistoric", "World & Fruit Events")
ui.addMenu("Send Webhook Prehistoric")
ui.CreateToggle("SendWebhookKitsune", "Send Webhook Kitsune")
ui.CreateToggle("SendWebhookMirage")
ui.CreateToggle("Send Webhook Mirage", "Send Webhook Rolled Fruit", "SendWebhookRolledFruit")
ui.CreateToggle("SendWebhookStoreFruit", "Send Webhook Store Fruit", "Web")
ui.addSection("SendWebhookDataLog")
ui.addMenu("Enable Data Log Webhook", "Data Log & Farm Tracker")
ui.CreateToggle("DataLog Webhook URL (Optional)", "CreateTextbox", "DataLogWebhookUrl")
ui.CreateSlider()
ui.CreateToggle("Send on Level Up", "SendWebhookLevelUp", "SendWebhookInventory")
ui.CreateToggle("Include Inventory in Data Log", "SendWebhookFarmsAll", "Include Farms All Summary")
ui.CreateToggle("SendDataLogNow", "Send Data Log Now")

-- PROTO 5871207 / state 15442116
ui.addButton("OpenDevConsole", "Developer Console")

-- PROTO 5871207 / state 15624213
ui.CreateToggle("AutoTrainGear", "Start Auto Train", "TweenMGear")
ui.addMenu("Area")
ui.addButton("Teleport to Top of Great Tree")
ui.addButton("Teleport to Temple of Time", "Teleport to Ancient One")
ui.addButton("Teleport to Lever Pull")
ui.addButton("Teleport to Safe Zone", "Teleport back to Pvp Zone")
ui.addButton("Teleport to Clock")
ui.addButton("Auto Upgrade Gear", "Trial")
ui.addMenu("Misc Trial", "BuyGear")
ui.CreateToggle("Auto Activate V3")
ui.CreateToggle("AutoAgility")
ui.CreateToggle("AutoActiveRaceV4", "Auto Activate V4", "Auto Look Moon")
ui.addMenu("Auto Race Evolve V2", "Upgrades")
ui.CreateToggle("AutoStartRaceV2", "Auto Race Evolve V3")
ui.CreateToggle("AutoStartRaceV3", "Race Obtainment", "Auto Get Ghoul Race [Fully]")
ui.CreateToggle("AutoGetGhoulRace", "Auto Get Cyborg Race [Fully]")
ui.CreateToggle("AutoGetCyborgRace", "ActiveIslands", "Teleport to World 1")
ui.addButton("Teleport to World 2", "Teleport to World 3")
ui.addButton("Island Travel")
ui.addMenu("_ActiveIslands")

-- PROTO 5871207 / state 15911557
ui.CreateDropdown("Auto Farm Material")
ui.CreateToggle("AutoMaterial", "BossNames", "Select Boss")
ui.addMenu("SelectBoss", "Boss Farm")

-- PROTO 5871207 / state 16473562
ui.addButton("Auto Fishing", "Auto_Fishing")
ui.CreateToggle("AutoGetChest", "Auto Catch Chest")
ui.CreateToggle("AutoCraftBait", "Auto Craft Bait", "Auto Get / Complete Angler Quest")
ui.CreateToggle("AutoSellFish", "BerryESP", "Auto Sell Fish")
ui.CreateToggle("Auto Use Rod Skill", "AutoUseRodSkill", "PlayerESP")
ui.addMenu("Auto Fish Slap")
ui.CreateToggle("AutoSlap", "Player", "Player Stats")
ui.addSection("Player Status")
ui.addMenu("Scanning for Information...")
ui.addLabel()
ui.CreateSlider("PointsSlider", "Select Points", "IslandESP")
ui.CreateToggle("Defense", "Defense")
ui.CreateToggle("Sword", "Sword", "Gun")
ui.CreateToggle("Gun", "Devil Fruit", "DemonFruit")
ui.CreateToggle("Start Adding Stats", "AutoStats", "ChestESP")
ui.addSection("Player", "ESP Menu", "ESPPlayer")
ui.addMenu("Players ESP", "Island", "Islands ESP")

-- PROTO 5871207 / state 16576406
ui.CreateToggle("Random_Auto", "Auto Roll Fruit")
ui.CreateToggle("Auto Store Fruit", "AutoStoreFruit")
ui.addLabel("Scanning for fruit...", "Fruit Spawn Status")
ui.CreateToggle("Teleport to Fruit", "Tweenfruit")
ui.CreateToggle("HopIfNoFruit", "Hop If No Fruit In Server", "FruitCheck")
ui.CreateToggle("Teleport To Advanced Fruit Dealer", "TPAdvFruitDealer")

-- PROTO 5871207 / state 16601290
ui.addButton("Common Scroll", "Fragment Shop")
ui.addMenu("SelectScrollType", "Mythical Scroll", "Common Scroll")
ui.addButton("Reroll Race", "Reset Player Stats")
ui.addMenu("Scroll Crafting & Trade", "Select Scroll", "Rare Scroll")
ui.CreateDropdown("Craft Amount", "ScrollCraftAmount")
ui.CreateSlider("Craft Selected Scroll", "CraftScroll")

-- PROTO 5871207 / state 16743460
ui.addButton("BuyGhoulRace", "Ghoul Race")
