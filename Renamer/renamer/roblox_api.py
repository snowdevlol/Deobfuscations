"""Small, intentionally conservative offline Roblox knowledge base."""
SERVICES = {
    "Players": "RobloxService", "RunService": "RobloxService",
    "ReplicatedStorage": "RobloxService", "ServerStorage": "RobloxService",
    "ServerScriptService": "RobloxService", "TweenService": "RobloxService",
    "HttpService": "RobloxService", "UserInputService": "RobloxService",
    "ContextActionService": "RobloxService", "MarketplaceService": "RobloxService",
    "StarterGui": "RobloxService", "CoreGui": "RobloxService", "Lighting": "RobloxService",
    "Teams": "RobloxService", "CollectionService": "RobloxService",
    "DataStoreService": "RobloxService", "Workspace": "RobloxService",
}
ROOTS = {"game": "RobloxDataModel", "workspace": "RobloxInstance", "script": "RobloxInstance"}
INSTANCE_PROPERTIES = {
    "LocalPlayer": "RobloxPlayer", "Character": "RobloxInstance", "PlayerGui": "RobloxInstance",
    "Humanoid": "RobloxInstance", "Parent": "RobloxInstance", "PrimaryPart": "RobloxInstance",
    "Name": "String", "ClassName": "String", "UserId": "Number", "Health": "Number",
    "Position": "Vector3", "CFrame": "CFrame", "Enabled": "Boolean", "Visible": "Boolean",
    "Value": "Unknown", "Changed": "Function",
}
SERVICE_METHODS = {
    "GetService": "Function", "FindService": "Function", "WaitForChild": "Function",
    "FindFirstChild": "Function", "GetChildren": "Function", "GetDescendants": "Function",
    "Connect": "Function", "Disconnect": "Function", "Clone": "Function", "Destroy": "Function",
    "IsA": "Function", "GetAttribute": "Function", "SetAttribute": "Function",
}
SERVICE_NAMES = {name: name for name in SERVICES}
