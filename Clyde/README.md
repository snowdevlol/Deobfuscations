hey yall :3 (made by @_jmi.)

# ClydeDeobf

# made by OmniDBF owner @_jmi. (0x6a6d) <<https://dsc.gg/odbf>>

a Clyde deobfuscator i made because why not.

supports newer Clyde versions and different VM/protection setups. it doesn't run the input script either — everything is done statically.

also used in **OmniDBF**, my own deobfuscation bot.

## use

```bash
node cli.js obfuscated.lua
node cli.js obfuscated.lua -o clean.lua
```

## current support

* Clyde V2 - V6
* stack VM
* register VM
* debug / normal
* most protection combinations

some stuff is still being worked on, so don't expect it to magically fix everything.

This copy includes the V2 Stack-VM fixes used by this repository: nested prototype
lifting, empty child constant-pool fallback, per-handler arithmetic/concat inference,
and remapping of child proto bytecode through the same shuffled handler table.

Run the regression fixture with:

```bash
node test/clyde_v2_test.js
```

The fixture is generated from the V2 Stack-VM mode at `https://clyde-v3.fun/` and is
included only to verify static decoding. The deobfuscator never executes the protected
script.

When a newer Max/VM variant can only be peeled to encrypted binary, Clyde now returns
an explicit failure instead of writing that binary as if it were readable Lua.

The Stack-VM V2 Maximum path has a static outer-layer decoder. It reconstructs the
shuffled alphabet, stream key, custom Base64 stream, and LZSS payload without
executing the protected script. The current site-generated Maximum fixture still
contains a nested VM/cipher layer after that step; Clyde reports this explicitly
instead of returning the nested VM as a misleading large attachment. The nested
lifter remains separate work and is not claimed as complete here.

## how it works

basically it finds the Clyde stuff, decodes the constants/instructions, rebuilds the control flow and turns it back into readable Luau.

no execution of the obfuscated script.

## ai / open code

some parts were made with help from AI and open code.

i'm not gonna lie and say i manually wrote every single line lol.

## credits

made by @_jmi.

part of **OmniDBF**

jesus loves u

if you find something broken, open an issue instead of spamming my dms.

## license

MIT
