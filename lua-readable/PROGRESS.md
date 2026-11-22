# Lua-readable progress report

This is an experimental reading aid, not completion of S1–S3. All output below was generated and inspected statically, never executed. The output is not proven equivalent to the input and does not reconstruct missing VM information.

Latest tests: standalone 140/140; targeted Discord/PSU 77/77; targeted MoonSec/shared-cleaner 14/14. These do not prove behavior on a real PSU payload or end-to-end deployment. Docker is unavailable here; the added image-build smoke check has not been run in an image.

The formatter now avoids adjacent minus signs being parsed as a comment, separates parenthesized call statements, and preserves parenthesized non-prefix bases. Output is reparsed and structurally compared with the transformed AST including identifier binding flags; this is a formatting guard, not an equivalence proof. Parenthesized string/table call sugar is conservatively rejected where multivalue arity may change. Dispatcher conversion also conservatively bounds locals across each scope.

Remaining: general scope-aware dataflow and unresolved analysis, full expression/call/table handling, semantic naming, CFG structuring and devirtualization, full Luau syntax, strict OS memory isolation, and comprehensive property/fixture coverage. The hello fixture still retains unresolved guard and instruction placeholders, not the requested original program. The worker heap limit is not a total-memory limit; CLI output writes are not atomic. PSU engine failures before Lua output are not repaired by this cleaner.

## PSU field-call and naming follow-up

The reader additionally combines adjacent `r = object.field; r = r(args)` and
indexed equivalents when `r` is a dominating unambiguous local, is not captured,
and is absent from the lookup and arguments. The lookup stays before argument
evaluation. Unique generated callback parameters can receive a property-based
label, and child names can be derived from explicitly present fields and literal
arguments. These names are hints, not recovered original identifiers. Commented
unluac output is deliberately not rewritten, to preserve its comments. Tests use
synthetic Lua; a real PSU payload is still needed to investigate its VM decoder
and verify whether these patterns occur in actual output.

## PSU callback follow-up

An additional scoped SELF pattern can rewrite a local receiver method invocation
inside a callback when the alias is private and no nested closure can observe the
receiver. Repeated generated callback parameters can be renamed per function,
with hints inferred from a sole property assignment. These remain guessed names,
not original identifiers. Uninitialized arguments and reused register values
are not fabricated; instructions whose dataflow is not proven are retained.
An adjacent `v12 = global; v12 = v12(...)` pattern can be simplified without
reordering statements when the register is not captured or read by arguments.
Uninitialized detection recognizes generated-style `vN` registers and can
analyze straight-line functions and simple if/do blocks. A post-branch read is
marked only if the value is definitely uninitialized on every analyzed path;
while/repeat loops are analyzed conservatively with iteration-wide write
invalidation; numeric/generic for loops remain opaque and invalidate possible
writes. Nested local declarations and captures remain unsupported. The overall count
stays unknown when chunk analysis is incomplete, while the pass counter can
record partial findings. This identifies possible missing values, not their
original values.
The PSU integration test uses synthetic Lua as data only. No real PSU payload,
user sample, or generated Lua has been executed.

## Value extraction follow-up

The `values` pass exposes only literal values already present in the input. It
keeps the original assignments and limits propagation to straight-line blocks
with unambiguous function-local bindings; no missing constant is reconstructed.
Literal values are not propagated across control-flow boundaries, writes,
captured locals, upvalues or ambiguous shadowing. The pass can be disabled.

The upstream PSU classifier contains cases where handlers with unresolved
operand fields are classified as `nop`, and the chunk decoder has a fallback
that represents unrecognized constant tags as null. These are code observations,
not proof that either caused the provided output; the tag fallback may reflect
an actual wrapper's nil case. The raw unluac file and original PSU input are
needed to trace any particular missing value. No upstream engine behavior was
changed in this follow-up.

## tests/fixtures/hello_lift.lua

Target: lua51. Counters and report: `{"family":"exfuscator","assumptions":[],"passes":{"parse":224,"structure":0,"dispatcher":1,"normalize":0,"unresolved":0,"exprs":0,"values":4,"calls":0,"names":0,"format":1},"unresolvedValues":null,"namesGuessed":0,"unstructured":0}`.

First up to 60 lines (static candidate):

```lua
-- reading aid, equivalence not proven
-- assumptions: none
-- unresolved: unknown values, 0 names guessed
error("UNRESOLVED: runtime guards and environment have not been recovered")
local UNRESOLVED_ENV = nil
local UNRESOLVED_GETGLOBAL, UNRESOLVED_ERROR, UNRESOLVED_UPVALUES = nil, nil, nil
local UNRESOLVED_PACK, UNRESOLVED_UNPACK, UNRESOLVED_CLOSURE = nil, nil, nil
local UNRESOLVED_INSTRUCTION, UNRESOLVED_EDGE = nil, nil
local prototype_0, prototype_1
prototype_0 = function(...)
    local r4, r5, r6, r7, r9, r10, r11, r20
    local __lr_pc = 0
    while true do
        if __lr_pc == 0 then
            __lr_pc = 1
        elseif __lr_pc == 1 then
            r4 = function(...)
                return prototype_1(...)
            end
            r5 = UNRESOLVED_ENV.print
            r6 = r4
            r7 = "Lua"
            r6 = UNRESOLVED_PACK(r6("Lua"))
            r9 = 200
            r10 = 200
            r10 = 200 / 200
            r11 = 0
            if r10 > r9 then
                __lr_pc = 2
            else
                __lr_pc = 9
            end
        elseif __lr_pc == 2 then
            __lr_pc = 4
        elseif __lr_pc == 3 then
            UNRESOLVED_INSTRUCTION(151, 15)
            r11 = r10 .. r9
            r10 = r10 * r9
            r10 = r9 * r10
            r10 = r10 - r9
            r10 = r10 * r9
            r10 = r10 * r9
            __lr_pc = 4
        elseif __lr_pc == 4 then
            r5(UNRESOLVED_UNPACK(r6))
            do
                return
            end
            __lr_pc = 5
        elseif __lr_pc == 5 then
            r20 = 839
            UNRESOLVED_INSTRUCTION(184, 26)
            do
                return
            end
            __lr_pc = 6
        elseif __lr_pc == 6 then
            r20 = 121
            UNRESOLVED_INSTRUCTION(211, 29)
            do
```

## ExFuscator/tests/fixtures/golden.lua

Target: lua51. Counters and report: `{"family":"lua","assumptions":[],"passes":{"parse":610,"structure":0,"dispatcher":0,"normalize":0,"unresolved":0,"exprs":0,"values":0,"calls":0,"names":0,"format":1},"unresolvedValues":null,"namesGuessed":0,"unstructured":0}`.

First up to 60 lines (static candidate):

```lua
-- reading aid, equivalence not proven
-- assumptions: none
-- unresolved: unknown values, 0 names guessed
local seed = "hello v6"
local log = {}
local stats = {hits = 0, misses = 0}
local function join(...)
    local out = ""
    for i = 1, select("#", ...) do
        out = out .. tostring(select(i, ...))
    end
    return out
end
local function fmt(a, n)
    local s = string.format("%s-%s", a, string.rep("*", n))
    table.insert(log, #s)
    return s
end
local function dedupe(list)
    local seen, out = {}, {}
    for _, v in ipairs(list) do
        if not seen[v] then
            seen[v] = true
            out[#out + 1] = v
        end
    end
    return out
end
local function makeCounter(start)
    local total = start
    return function(n)
        total = total + n
        if total % 2 == 0 then
            stats.hits = stats.hits + 1
        else
            stats.misses = stats.misses + 1
        end
        return total
    end
end
local function matmul(A, B)
    local n, m, p = #A, #B, #B[1]
    local C = {}
    for i = 1, n do
        C[i] = {}
        for j = 1, p do
            local sum = 0
            for k = 1, m do
                sum = sum + A[i][k] * B[k][j]
            end
            C[i][j] = sum
        end
    end
    return C
end
local function matToString(m)
    local s = ""
    for i = 1, #m do
        if i > 1 then
            s = s .. " "
```

## ExFuscator/tests/fixtures/raw_lift.lua

Target: lua51. Counters and report: `{"family":"exfuscator","assumptions":[],"passes":{"parse":5195,"structure":0,"dispatcher":10,"normalize":2,"unresolved":1,"exprs":0,"values":85,"calls":0,"names":0,"format":1},"unresolvedValues":null,"namesGuessed":0,"unstructured":0}`.

First up to 60 lines (static candidate):

```lua
-- reading aid, equivalence not proven
-- assumptions: none
-- unresolved: unknown values, 0 names guessed
error("UNRESOLVED: runtime guards and environment have not been recovered")
local UNRESOLVED_ENV = nil
local UNRESOLVED_GETGLOBAL, UNRESOLVED_ERROR, UNRESOLVED_UPVALUES = nil, nil, nil
local UNRESOLVED_PACK, UNRESOLVED_UNPACK, UNRESOLVED_CLOSURE = nil, nil, nil
local prototype_0, prototype_1, prototype_2, prototype_3, prototype_4, prototype_5, prototype_6, prototype_7, prototype_8, prototype_9, prototype_10
prototype_0 = function(...)
    local r7, r8, r9, r10, r11, r12, r13, r14, r15, r16, r17, r18
    local r19, r20, r21, r22, r23, r24, r25, r26, r27, r28, r29, r30
    local r31, r32, r33, r34, r35, r36, r37, r38, r40, r41, r42, r43
    local r44
    local __lr_pc = 0
    while true do
        if __lr_pc == 0 then
            __lr_pc = 1
        elseif __lr_pc == 1 then
            r7 = "hello v6"
            r8 = {}
            error("UNRESOLVED: DECOY_183 at instruction 3")
            r44 = r43
            r40 = 398
            r41 = 398
            r41 = 398 / 398
            r42 = 0
            if r41 > r40 then
                __lr_pc = 4
            else
                __lr_pc = 2
            end
        elseif __lr_pc == 2 then
            __lr_pc = 3
        elseif __lr_pc == 3 then
            error("UNRESOLVED: DECOY_177 at instruction 198")
            r41 = r40 * r41
            error("UNRESOLVED: DECOY_142 at instruction 200")
            r44 = r43
            r41 = r41 % r40
            r41 = r40
            __lr_pc = 4
        elseif __lr_pc == 4 then
            r9 = {}
            r10 = 0
            r9.hits = 0
            r11 = 0
            r9.misses = 0
            r10 = function(...)
                return prototype_1(...)
            end
            r11 = UNRESOLVED_CLOSURE(prototype_2)
            r12 = function(...)
                return prototype_3(...)
            end
            r13 = UNRESOLVED_CLOSURE(prototype_4)
            error("UNRESOLVED: DECOY_211 at instruction 249")
            r44 = r43
            r14 = function(...)
                return prototype_6(...)
            end
```

## ExFuscator/tests/fixtures/raw_lift_rev12.lua

Target: lua51. Counters and report: `{"family":"exfuscator","assumptions":[],"passes":{"parse":5195,"structure":0,"dispatcher":10,"normalize":2,"unresolved":1,"exprs":0,"values":85,"calls":0,"names":0,"format":1},"unresolvedValues":null,"namesGuessed":0,"unstructured":0}`.

First up to 60 lines (static candidate):

```lua
-- reading aid, equivalence not proven
-- assumptions: none
-- unresolved: unknown values, 0 names guessed
error("UNRESOLVED: runtime guards and environment have not been recovered")
local UNRESOLVED_ENV = nil
local UNRESOLVED_GETGLOBAL, UNRESOLVED_ERROR, UNRESOLVED_UPVALUES = nil, nil, nil
local UNRESOLVED_PACK, UNRESOLVED_UNPACK, UNRESOLVED_CLOSURE = nil, nil, nil
local prototype_0, prototype_1, prototype_2, prototype_3, prototype_4, prototype_5, prototype_6, prototype_7, prototype_8, prototype_9, prototype_10
prototype_0 = function(...)
    local r7, r8, r9, r10, r11, r12, r13, r14, r15, r16, r17, r18
    local r19, r20, r21, r22, r23, r24, r25, r26, r27, r28, r29, r30
    local r31, r32, r33, r34, r35, r36, r37, r38, r40, r41, r42, r43
    local r44
    local __lr_pc = 0
    while true do
        if __lr_pc == 0 then
            __lr_pc = 1
        elseif __lr_pc == 1 then
            r7 = "hello v6"
            r8 = {}
            error("UNRESOLVED: DECOY_183 at instruction 3")
            r44 = r43
            r40 = 398
            r41 = 398
            r41 = 398 / 398
            r42 = 0
            if r41 > r40 then
                __lr_pc = 4
            else
                __lr_pc = 2
            end
        elseif __lr_pc == 2 then
            __lr_pc = 3
        elseif __lr_pc == 3 then
            error("UNRESOLVED: DECOY_177 at instruction 198")
            r41 = r40 * r41
            error("UNRESOLVED: DECOY_142 at instruction 200")
            r44 = r43
            r41 = r41 % r40
            r41 = r40
            __lr_pc = 4
        elseif __lr_pc == 4 then
            r9 = {}
            r10 = 0
            r9.hits = 0
            r11 = 0
            r9.misses = 0
            r10 = function(...)
                return prototype_1(...)
            end
            r11 = UNRESOLVED_CLOSURE(prototype_2)
            r12 = function(...)
                return prototype_3(...)
            end
            r13 = UNRESOLVED_CLOSURE(prototype_4)
            error("UNRESOLVED: DECOY_211 at instruction 249")
            r44 = r43
            r14 = function(...)
                return prototype_6(...)
            end
```
