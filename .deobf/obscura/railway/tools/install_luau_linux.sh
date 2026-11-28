#!/usr/bin/env bash
# Provision the official Linux Luau binaries into tools/linux.
# Use when building with Nixpacks instead of the provided Dockerfile.
set -euo pipefail
version="${LUAU_VERSION:-0.748}"
here="$(cd "$(dirname "$0")" && pwd)"
dest="$here/linux"
mkdir -p "$dest"
tmp="$(mktemp -d)"
curl -fsSL -o "$tmp/luau.zip" \
  "https://github.com/luau-lang/luau/releases/download/${version}/luau-ubuntu.zip"
unzip -qo "$tmp/luau.zip" -d "$dest"
chmod +x "$dest"/*
rm -rf "$tmp"
printf 'installed: %s\n' "$(ls "$dest" | tr '\n' ' ')"
