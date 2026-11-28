# تقرير: تفكيك حمولة Obscura (تحليل ساكن، بلا تنفيذ)

الملف: `artifacts/obscura-payload.txt` (1,008,822 بايت) — حمولة محمية ببانر
`Protected and obfuscated by Obscura`.

## 1. التصحيح الأساسي: ليست Base64

| فحص | نتيجة |
|---|---|
| حروف Base64 فقط؟ | لا — 237,448 هروب عشري `\ddd` وحده |
| إنتروبيا أكبر 3 كتل | **7.99** (عشوائي تقريبًا) |
| XOR أحادي البايت؟ | لا (أفضل نسبة ASCII 0.41) |
| ما هي؟ | **VM بتعليمات 9 بايت** مشفّرة بمفتاح (chunk id, رقم التعليمة) |

## 2. المعادلات المستخرجة من الحمولة نفسها

```
كل تعليمة = 9 بايت = 3 كلمات 24-بت
lfl = b7<<16|b8<<8|b9 , lfm = b4<<16|b5<<8|b6 , lfn = b1<<16|b2<<8|b3

lfg:  lfl -= (14843800 + ip*11250992) % LCK
      lfm -= (lfl_key + 12296506)      % LCK
      lfn -= (lfm_key + 12296506)      % LCK
      إن pid != 0:  -= (110291 + pid*2654435761 + ip*40503 [+0/+97/+194]) % LCK

lcs(c,ip,f) = ((c*9963877 % LCK * 4733998) % LCK - lcq(ip,f)) % LCK
lcq         = _ksbase + _nc + _chn        (كلها صيغ مغلقة، ثوابتها في الملف)
LCK = 16777213
```

`lbw()` ليس فكّ تشفير — هو **فحص سلامة** (fold تدريجي) فقط، لذا البايتات تُقرأ كما هي.
`lch()` هو XOR بـ 241 — يخص جدول النصوص لا التعليمات.

## 3. النتيجة المُثبتة (207/207 كتلة)

```
LCK=16777213   _NST=256   laf=108   handlers=81
كتل = 207      تعليمات = 20,673
كل الأوبكودات داخل 1..108 : 207/207 كتلة
مواضع الأوبكود المستخدمة = 69 / 108
أكثرها: 59 (3397) ، 100 (3086) ، 53 (1118) ، 74 (1030) ، 57 (494)
```

استُعيد `pid` ذاتيًا لـ113 كتلة (شرط: كل أوبكود ∈ 1..108) — لا تخمين.

## 4. ما تبقّى للـ Deobfuscator الكامل

1. **دلالات 81 هاندلرًا** في `lah` عبر جدول `laf` (108 مدخلًا، 27 منها `false`) → جدول opcode → معنى.
2. **جدول النصوص**: `nyt` + `lch` (XOR 241 + خريطة `lz`) + الكتل النصية الكبيرة.
3. **الرافع (lifter)**: تعليمات → Lua مقروء (تعبيرات، شروط، حلقات، استدعاءات).
4. **المخرج**: `dump.xml` + `dump.lua` + اختبارات تحقق (fold/تنفيذ مقارن داخل مضيف معزول).

بند مفتوح: تركيب فحص السلامة `lbw` على مستوى شجرة الكتل لم يطابق `lcd` بعد — لا يُدّعى إنجازه.

## 5. الملفات

المتتبَّع في git:

- `.deobf/obscura/decode.py` — فاكّ التعليمات (يشتغل على أي حمولة بنفس الإصدار)
- `.deobf/obscura/handlers.py` — مستخرج جدول `lah` وخريطة `laf`
- `.deobf/obscura/lua_literal.py` — مفكّك الهروب الحرفي (`\b \v \r \f \n \a \t \ddd`)
- `.deobf/obscura/out/bytecode.json` — 207 كتلة: pid + توزيع الأوبكود (بلا أي كود مصدري)
- `.deobf/obscura/out/op_map.csv` — أوبكود → موضع هاندلر → تكرار
- `.deobf/obscura/railway/` — Dockerfile + launcher + install script + README

محليًا فقط (غير متتبَّع، بقاعدة عدم إعادة التوزيع):

- `artifacts/obscura-payload.txt` — الحمولة نفسها
- `out/handlers.json` — أجسام الهاندلرات حرفيًا من الحمولة
- `out/recovered/result.lua` — **متتبَّع** (الكود المفكوك، 63KB)
- باقي `out/recovered/` (`result.asm.txt`, `result.mixed.lua`) و`result.ir.json` — محليًا فقط

## 6. تقدّم المرحلة 1 (الاستعداد للسورس)

- استُخرجت **101 هاندلرًا** من `lah` (مواضع 1..141، 55,472 حرفًا) بحالها.
- كل الـ81 موضعًا التي يشير إليها `laf` مُستخرجة: `unresolved: []`.
- `laf` مُفهرس 1-based: أوبكود `o` → `lah[laf[o]]`. تحقّق: 69/69 أوبكود مستخدم محلول.
- 27 موضعًا في `laf` قيمته `false` (أوبكود غير مستخدم)، و12 موضعًا غير مستخدم في هذه الحمولة.
- الملفات: `out/handlers.json` (المواضع + الأجسام + خريطة op→slot)، `out/op_map.csv` (81 صفًا).

أكثر الأوبكودات: 59→slot 31 (3397)، 100→slot 8 (3086)، 53→slot 22 (1118)، 74→slot 10 (1030).

## 7. تشغيل المرجع (deobf.zip) على حمولتنا

شُغِّل المرجع على `artifacts/obscura-payload.txt` ساكنًا (بلا تنفيذ الحمولة):

```
Decoding VM prototypes / Checking VM integrity / Normalizing instructions
Decoding VM constants (207/207)
Recovered 151 functions
Verified VM integrity 1767458899
Result: result.lua  (63,231 بايت)
```

- **`1767458899` = نفس `lcd`** الذي استخرجته يدويًا: قراءتي للبايتات مطابقة بايتًا ببايت،
  ويُغلق البند المفتوح في القسم 4 (تركيب فحص السلامة عبر شجرة الكتل هو ما كان ناقصًا).
- المخرجات في `out/recovered/`: `result.lua` (الكود المفكوك)، `result.asm.txt`
  (20,673 تعليمة بأسماء معيارية مثل `CONSTANT/JUMP/CLOSURE`)، `result.mixed.lua`،
  `result.manifest.json`. ملف `result.ir.json` (6.2MB) لم يُنسخ.
- ما فُكّ: سكربت «Proton Services» — 151 دالة، أولها إصلاح `select`/`getmetatable`،
  ثم `game:GetService` و`getgenv`/`clonefunction`.
- ملاحظة: السكربت النهائي البعيد غير مضمّن في هذه الالتقاطة (الأداة صرّحت بذلك).

## 8. مشكلة exe على Railway

- الأربعة في `tools/` كلها PE ويندوز؛ ولا سطر واحد في الأرشيف يستدعيها (README ينص أنها غير مطلوبة).
- الحل في `railway/`: `Dockerfile` (ينزّل Luau الرسمي لمنصة Linux إلى `tools/linux` ويضيفه للـPATH)،
  `tools/launcher.py` (حلّ مسار حسب المنصة + `--selftest`)، `.dockerignore` (يستثني `tools/*.exe`)،
  و`tools/install_luau_linux.sh` لبناء Nixpacks.
- مُختبَر: 4/4 مع `LUAU_TOOLS_DIR`، 4/4 مع PATH، وفشل نظيف برسالة توضيحية عند الغياب.

## 9. تطوير وموثوقية (بعد المراجعة)

**الفك نفسه:** `Keystream` صار صنفًا مستقلًا، و`make_payload.py` يبني حمولة
اصطناعية بالمعادلات المعكوسة — أي أن الصحة تُثبت **بدون** أي ملف محمي.

**سلوك عند المدخلات الغريبة (كان يُرمي Traceback، الآن رسالة + رمز خروج):**

| الحالة | قبل | بعد |
|---|---|---|
| ملف ليس Obscura | `AttributeError` | `PayloadError`: لا ثوابت `lck/lcl` — `exit 2` |
| ملف فارغ/قصير | `IndexError` | رسالة صريحة — `exit 2` |
| `_NST` ناقص | صمت | `_NST must have 256 entries` — `exit 2` |
| كتلة مقطوعة (ليست مضاعف 9) | قد يفشل | `truncated_bytes` في التقرير + فكّ ما تيسّر |
| `pid` خاطئ أو غائب | فشل صامت | استعادة ذاتية + `pid_source=recovered` |
| عدّة `pid` صالحة | لا تمييز | `ambiguous_ids` في التقرير (0 في حمولتنا) |

**واجهة أوامر:** `--json`، `--asm`، `--check` (رمز خروج فقط)، `--max-pid`.
`--asm` ينتج تعليمة/سطر: `op57 slot21 5914389 0`.

**اختبارات:** `13 passed` في 1.6 ثانية (`python -m pytest .deobf/obscura/tests -q`)،
منها round-trip كامل (تشفير↔فك)، استعادة `pid`، كتلة مقطوعة، مدخلات غير صالحة،
واختبار على الحمولة الحقيقية يُتخطّى تلقائيًا عند غيابها (207/207، 20,673 تعليمة، 69 أوبكود).

**CI:** `.github/workflows/obscura-decoder.yml` يشغّل الاختبارات + CLI على fixture مولّد.
مهم: كل وظائف Actions في هذا المستودع تفشل بـ**0 steps** (تخطيط/فوترة)، بما فيها
`77Fuscator integration` القائمة من قبل — لذلك الـworkflow يدوي (`workflow_dispatch`)
حتى لا يظهر ✗ أحمر على الـPR لأمر بيئي. التفعيل التلقائي سطر واحد موثّق داخله.

**Docker:** التنزيل صار best-effort (فشل أصول Luau لا يكسر البناء — مهم لـarm64)،
الحاوية تعمل بمستخدم غير جذر `uid 10001`، و`HEALTHCHECK` يفحص اعتماديات التشغيل
الفعلية (`lupa`, `luaparser`) لا الأدوات الاختيارية.

## 10. استنباط ثوابت الـVM من الحمولة (بدل افتراضها)

كانت الأداة تعمل بثوابت مكتوبة يدويًا؛ أي إصدار يغيّر رقمًا واحدًا يفشل. الآن
`mine_scheme()` يقرأ أجسام الدوال المساعدة من الحمولة نفسها:

| الدالة المقروءة | الثوابت المستخرجة |
|---|---|
| `lcs` | مضروبا الفك |
| `_ksbase` | 3 معاملات |
| `_chn` | معامل واحد |
| `_nc` | 6 معاملات |
| حلقة `_HC` | البذرة + 3 معاملات |
| `lfg` | مرحلتان + معاملا الكيستريم |
| كتلة `pid` | 3 معاملات + إزاحتان (`+97`, `+194`) |

**النتيجة على حمولتنا: `scheme fields mined from payload: 25/25`** — والقيم
المستخرجة مطابقة تمامًا للافتراضات القديمة، أي لا تغيير في النواتج (207/207 كما هي).

عند غياب الأجسام تُستخدم الافتراضات ويُطبع:
`defaults used for: <الحقول>` — لا فشل صامت.

**اختبار حاسم:** `test_custom_scheme_roundtrip` يبني حمولة بـ25 ثابتًا **مختلفًا**،
والفك يستنبطها ويعيد بناء التعليمات الأصلية بدقة — أي أن التعميم مُثبت لا مُدّعى.
اختبار آخر يثبت أن حمولة الحمولة الحقيقية تستنبط `Scheme()` الافتراضي حقلًا بحقل.

العدد الكلي للاختبارات الآن: **17 passed** في 1.8 ثانية.

## 11. دعم تبديل الأوبكود (`_dop % N + 1`)

بعض الإصدارات لا تفهرس `laf` بالأوبكود مباشرة بل عبر `map[_dop % N + 1]`.
الأداة تكتشف الشكل من نص الإرسال نفسه وتضبط التحقق:

| الشكل | التحقق |
|---|---|
| `lah[laf[_dop]]` (direct) | `1 ≤ op ≤ len(laf)` |
| `x[map[_dop%N+1]]` (permuted) | `laf[op % N]` يجب ألا يكون `false` |

- في الوضع permuted يُستخدم مسبار من 12 تعليمة (بدل 6) لاستعادة `pid`، لأن مساحة
  القيم أوسع. اختُبر: استعادة `pid` صحيح مع خريطة فيها 24 موضعًا `false` من 97.
- `modulus > len(laf)` يُرفض برسالة صريحة بدل فكّ صامت خاطئ.
- الحمولة الحالية `dispatch=direct` وتبقى 207/207.

## 12. ربط الأداة بالبوت

- أمر جديد: **`.obsc <attachment|URL>`** (ومرادفه **`.obs`**) → ملف `.txt` فيه تفريغ التعليمات
  (رقم الكتلة، `pid`، الأوبكود، الموضع، المعاملان) + سطر ملخّص.
- `.deobf/obscura/bot_adapter.py` يطبّق الحدّ الأقصى 8MB ويُرجع: 0 نجاح، 2 إدخال/قراءة،
  3 ليست حمولة Obscura (برسالة واضحة).
- الربط: `TOOLS['.obsc']` + `TOOL_COMMANDS` + `parseCommand` + `help_cmd_obsc` + `case 'obscura'`
  في `buildInvocation` (`OBSCURA_ADAPTER` / `OBSCURA_PYTHON` قابلة للتجاوز).
- 6 اختبارات Node جديدة (`test/obscura-static.test.js`)، والكامل: **1389 اختبارًا / 1243 ناجح / 0 فشل / 146 متخطّى**.

## تنبيه أمان

لا تشغّل الحمولة على المضيف ولا داخل أي بيئة تملك مفاتيحك. كل ما ورد أعلاه تحليل
ساكن على البايتات فقط.

## 13. Bot delivery hardening (why `.obs` could say "internal error")

Three separate defects made a failed or successful run look like an internal fault:

1. **The dump was treated as Lua source.** `runToolRaw` fell through to the generic source
   formatter/validator, so every dump produced `formattingWarning`, `Output requires review`
   and `Detection: Unknown` even though the file is a bytecode listing, not code.
2. **Adapter exit codes were unmapped.** `bot_adapter.py` exits `3` for "not an Obscura payload"
   and `2` for "input too large"; both reached the user as `err_engine_exit`, and any other
   failure fell through `userError()` to the generic *"An internal error occurred."*
3. **Nothing distinguished our own output from a wrong file.** The handler accepted whatever
   the decoder wrote, including a truncated or empty file.

Fixes:

| Layer | Change |
| --- | --- |
| `src/tools.js` | `obscura` short-circuits after the size checks: the output must start with `; Obscura VM bytecode`, otherwise `OBSCURA_FAILED` and the file is removed. Returns `formattingWarning: false, syntax: 'text'`. |
| `src/tools.js` | `obscura` bypasses the source-oriented final scans alongside `luac`/`mnv`/`eat`/`xhider`/`luraph`. |
| `src/tools.js` | `ENGINE_EXIT` is mapped from the adapter's stderr: `not an Obscura payload` → `OBSCURA_UNSUPPORTED`, `input too large` → `OBSCURA_INPUT_LIMIT`, anything else → `OBSCURA_FAILED`. |
| `src/index.js` | Those three codes resolve to localized sentences; `result.note` explains that the attachment is a bytecode dump and that nothing was executed. |
| `src/index.js` | If a failure still resolves to the generic message, a bounded code-only breadcrumb (`Unclassified handler failure: <code>`) is logged — never the message, never content. |
| `test/obscura-static.test.js` | Two integration tests drive the real `handleMessage` with the real adapter: a valid payload must be delivered with the bytecode note and no syntax warning, and a non-Obscura file must produce the specific "not a payload the static Obscura decoder recognizes" reply — asserting that `internal error` never appears. |

## 14. Packaging the decoder with the bot (`OBSCURA_UNAVAILABLE`)

Users hit `OBSCURA_UNAVAILABLE` in production: the adapter was resolved from
`REPO_ROOT/.deobf/obscura/bot_adapter.py`, but deployments that build only the
`DiscordBot/` directory (and the Docker image, which copies just
`DiscordBot/src`) never contained that path. The command could never work there,
regardless of the input.

The adapter now ships inside the bot tree:

```
DiscordBot/src/obscura/{bot_adapter.py,decode.py,handlers.py,lua_literal.py}
DiscordBot/test/fixtures/obscura/sample.txt     # build-time smoke input
```

`paths().obscuraAdapter` resolves the first existing candidate:

1. `$OBSCURA_ADAPTER`
2. `DiscordBot/src/obscura/bot_adapter.py`  (ships with the app)
3. `$TOOLS_ROOT/obscura/bot_adapter.py`
4. `<repo>/.deobf/obscura/bot_adapter.py`   (development source)

The Docker image runs the adapter on the bundled sample during build and fails
if the dump marker is missing, so a silently missing decoder cannot ship again.
Two tests guard the layout: one asserts the resolved adapter lives under
`DiscordBot/src/obscura`, the other asserts the shipped copies stay
byte-identical to `.deobf/obscura` (edit both, or copy them over).

`.deobf/obscura` remains the source of truth for development and tests; the
`DiscordBot/src/obscura` copy is what production runs.

## 15. Detection and routing

Obscura inputs used to report `Detection: Unknown; insufficient evidence.` even
when the whole VM was present, because no detector knew the family.

`detect.js` now has two evidences:

| Evidence | Confidence | Condition |
| --- | --- | --- |
| `banner` | low | a leading `Protected and obfuscated by Obscura` comment (forgeable) |
| `obscuraVmShape` | medium | a numeric `laf={…}` table, at least eight `lah[<local>]=function(...)` handlers, and both mined constants `lck=`/`lcl=` |

The shape is what the decoder itself relies on, so a file that detects as
Obscura is the same file the static decoder can parse. An incomplete shape
(table + constants but one handler) is deliberately *not* claimed.

When any other command receives a file that detects as Obscura, the result
carries a hint pointing at `.obs`/`.obsc` instead of leaving the user to
re-submit it to an unrelated engine.

## 16. Roadmap to runnable source

`LIFTER.md` (same directory) records the three gates between the current dump and
executable Lua — opcode semantics, constants/strings, and emission — together with
the measurements behind them (207 blocks, 69 raw opcodes, 36 operations, 101
handlers, 8 state-dependent opcodes, 11 fingerprint collisions). The dump is not
a stepping stone we can skip: it is the input every later milestone consumes.

## 17. Semantic opcode names (milestone 1)

The dump now names opcodes when the build is known:

| Build fingerprint | Named opcodes | Source |
| --- | --- | --- |
| `f3899dd789f7` | 61 of 69 | `opcode_names.json`, keyed by `sha256(laf | lck | lcl)` |

Verification: names were cross-checked against an independent decode of the same
build across all 20,673 instructions (`CLEAR_CELL`, `CLOSURE`, `SET_CELL`,
`CONSTANT`, `JUMP`, `PUSH_BOOLEAN`, … appear at identical positions in both).
Eight opcodes decode to two different operations depending on VM state and are
deliberately left unnamed; a build not in the table prints no names at all.

Format change: each instruction line gained a name column —
`  00004  op100    CONSTANT                 slot8         3259        0`.

## 18. Decoded string literals (milestone 2, part 1)

`Payload.strings()` decodes the payload's own literals: each `\ddd` byte is XORed
with `241`, which is exactly what the payload's `lch` helper does. The bot writes
them to `*.strings.txt` and attaches it next to the dump.

* 561 string literals are parsed; 24 survive as printable, unique text.
* Verified against the payload's own banner and API names (`pcall`, `error`,
  `debug`, `gethook`, `integrity`, `select`, `string`, `byte`, `math`, `floor`,
  `rep`, `dump`, `checksum`, `tostring`, `type`, `game`, `table`, `rawget`,
  `request`, `http_request`, `isfunctionhooked`, `loadstring`, `next`).
* Constant blobs: 207 blobs for 207 blocks, and every one of the 3,086 `CONSTANT`
  operands lands inside its block's blob on a valid tag byte — proof of the
  offset model, with zero exceptions.

## 19. Constant inventory (milestone 2, part 2a)

`Payload.constant_blocks()` / `Payload.constant_records()` expose the constant
model that was proven but not yet decoded:

```
; constants=3086 uses in 207 blobs (tag0x3086); operand = byte offset into the block's own blob
```

* 207 blobs (`nyt="…"`) for 207 blocks, in source order.
* 3,086 `CONSTANT` uses, all tag `0`, all inside their block's blob (no
  out-of-range offset).
* Each tag-0 record carries three big-endian 3-byte fields; decoding them to the
  final number needs the rolling `lgi` state — see `LIFTER.md` for the negative
  result of the first attempt, so it is not repeated.

## 20. Using the provided lifter (optional engine)

The Obscura lifter is **bundled with the bot** at
`DiscordBot/src/obscura/engine/` — the source supplied for this deployment — so
`.obs` recovers source with no configuration at all. `OBSCURA_ENGINE_DIR` still
overrides it for hosts that keep their own copy:

```
OBSCURA_ENGINE_DIR=/path/to/engine   # folder containing deobfuscate.py
```

With it present, `.obs` / `.obsc`:

1. runs the static decoder as before (dump, opcode names, constants, strings);
2. runs `deobfuscate.py <input> --output-dir <tmp> --keep-terminal-loader`;
3. takes `<run>/result.lua` only if it parses as Luau, then sends it as the
   **only attachment** (`*.recovered.luau`) — the dump and the literal list are
   internal diagnostics and are not attached when a lifter ran;
4. reports `Tool: Obscura recovered source (operator lifter)` and `Output syntax:
   Luau`.

If the engine is missing, fails, or emits something that does not parse, the
behaviour falls back to the static dump — a lifter can never make the command
worse. Verified with the supplied engine: 63,231 bytes of Luau, `sha256`
`bd25fec…` (identical to `obscura-recovery/recovered-loader.lua`).

### Where the engine lives

Checked in this order:

1. `OBSCURA_ENGINE_DIR=/opt/obscura-engine` (operator override);
2. `DiscordBot/src/obscura/engine/` — **bundled, the default**;
3. `<repo>/.deobf/obscura-engine/` (local copy, git-ignored).

`OBSCURA_ENGINE_DISABLE=1` forces the static dump.

The engine needs two Python modules, `lupa==2.8` and `luaparser==4.0.0`.

**In the container image they are baked in.** The runtime image has no `pip`
(`python3: No module named pip`), so a build stage installs them and the bot
finds them without installing anything:

```
/app/obscura-deps   (lupa==2.8, luaparser==4.0.0, antlr4, multimethod)
/app/goofy-deps     (already present; used as a second choice)
```

Probe order: `OBSCURA_DEPS` -> `GOOFY_DEPS` -> `/app/obscura-deps` ->
`/app/goofy-deps` -> `.deobf/obscura-deps` -> system interpreter -> install.

On a host **with** pip the modules are installed automatically on first use:

```
python3 -m pip install --target .deobf/obscura-deps -r src/obscura/engine/requirements.txt
```

`--target` is used because it needs no root, no virtualenv, and it is not blocked
by distributions that mark the system interpreter as externally managed
(PEP 668) — plain `pip install --user` fails there with
`error: externally-managed-environment`. The engine then runs with
`PYTHONPATH=.deobf/obscura-deps`.

If the install cannot run (no network, no pip) the command still works: it
returns the dump and the note names the exact engine error.

Self-check that the bot sees it:

```bash
node -e "const {obscuraEngineDir}=require('./DiscordBot/src/tools');\
console.log(obscuraEngineDir(), require('fs').existsSync(obscuraEngineDir()+'/deobfuscate.py'))"
```

Both locations are ignored by git, so an installed engine can never end up in a
commit.

## 21. Coverage on other builds

Two changes make `.obs` work beyond the one wrapper the static decoder was
written for:

**The lifter runs first.** `runToolRaw` calls the bundled lifter before the
static decoder. Builds the decoder cannot recognise (a different Base85
wrapper, other opcode tables, standalone readers) are handled by the lifter
instead of failing with "not a payload the static decoder recognizes". The dump
remains the fallback, and it now carries the lifter's error so the note explains
what stopped the recovery.

**Obscura links are handed to the lifter.** `https://api.obscuravm.com/...`
answers only the loader's request shape; a plain download returns the
"Protected by Obscura" page. When the request came in as a URL and the host is
`*.obscuravm.com`, the URL itself is passed to the lifter, which fetches it with
the right headers. Any other host is ignored and the uploaded file is used, so
this cannot be used to make the bot fetch arbitrary URLs.
