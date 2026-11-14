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
    "Value": "Unknown", "Changed": "Function", "MaxHealth": "Number", "WalkSpeed": "Number",
    "JumpPower": "Number", "DisplayName": "String", "Team": "RobloxInstance",
    "Size": "Vector3", "Velocity": "Vector3", "AssemblyLinearVelocity": "Vector3",
    "Orientation": "Vector3", "Anchored": "Boolean", "CanCollide": "Boolean",
    "Transparency": "Number", "Text": "String", "TextColor3": "Color3",
    "BackgroundColor3": "Color3", "PlayerScripts": "RobloxInstance", "MoveDirection": "Vector3",
}
SERVICE_METHODS = {
    "GetService": "Function", "FindService": "Function", "WaitForChild": "Function",
    "FindFirstChild": "Function", "GetChildren": "Function", "GetDescendants": "Function",
    "Connect": "Function", "Disconnect": "Function", "Clone": "Function", "Destroy": "Function",
    "IsA": "Function", "GetAttribute": "Function", "SetAttribute": "Function",
    "HttpGet": "Function", "HttpGetAsync": "Function", "GetObjects": "Function",
}
SERVICE_NAMES = {name: name for name in SERVICES}
