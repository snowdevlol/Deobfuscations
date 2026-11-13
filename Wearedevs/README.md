# Wearedevs Deobfuscator (Service Layer)

Deobfuscator for wearedevs.net/obfuscator scripts, built on top of the Prometheus engine (pinned fork).

## Structure
- engine/   Prometheus-Deobfuscator fork (cloned by setup.sh, pinned commit)
- server.js HTTP API for VPS / Discord bot
- route.js  engine router (wearedevs vs rbx.lol signatures)
- setup.sh  installer

## Install (VPS / Termux)
    pkg install nodejs git   (Termux)
    ./setup.sh

## CLI
    node engine/bin/pdeobf.js script.lua -o clean.lua

## HTTP API
    node server.js              # PORT env optional, default 8080
    curl -X POST --data-binary @script.lua http://127.0.0.1:8080/deobfuscate

Response: {"ok":true,"code":"...","notes":[...],"warnings":[...]}

## Discord bot integration
See bot-example.js (discord.js v14): slash command uploads the file, calls deobfuscate() directly in-process, replies with the cleaned file.
