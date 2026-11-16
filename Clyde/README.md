hey yall :3 (made by @_jmi.)

# ClydeDeobf

# made by OmniDBF owner @_jmi. (0x6a6d) <<https://dsc.gg/odbf>>

a Clyde deobfuscator i made because why not.

supports newer Clyde versions and different VM/protection setups. it doesn't run the input script either — everything is done statically.

also used in **OmniDBF**, my own deobfuscation bot.

## use

```bash
npm ci
node cli.js obfuscated.lua
node cli.js obfuscated.lua -o clean.lua
```

## معالجة ناتج Clyde بأداة MooNard

بعد نجاح فك Clyde، يشغّل `cli.js` مرحلة معالجة مستندة إلى الملف المرفق
`ClydeDecomplier.js` (مع الاحتفاظ باسم صاحبه داخل الملف). أمر البوت `.clyd`
يستخدم نفس الـCLI، لذلك يستفيد من هذه المرحلة تلقائيًا أيضًا. العملية ساكنة
ولا تُنفّذ السكربت المفكوك.

النسخة المرفقة محفوظة كما وصلت داخل `vendor/ClydeDecomplier.js`، وتستدعيها
واجهة `ClydeDecomplier.js` على النص المفكوك، ثم تقبل مخرجاتها تلقائيًا فقط
عندما تحافظ على الرموز الأصلية. إذا غيّرت الرموز أو تعذر فحصها، تستخدم
الواجهة التنفيذ المحصّن السابق بدل اعتماد تغييرات غير مثبتة؛ كما تُحفظ أدوات
التسمية الآمنة و`--safe-clean`. لذلك لا تُطبّق كل تحويلات المرفق تلقائيًا.
يمكن تجربة المرفق دون الحاجز مباشرة عبر
`node vendor/ClydeDecomplier.js input.lua -o output.lua`، لكن مخرجاته غير
مضمونة التكافؤ: مثلًا قد يحذف `or nil` مع تغيير نتيجة `false`، وقد يغيّر
توقيع الدالة. راجع الناتج واختبره قبل استخدامه.

يفحص المسار الناتج الخام أولاً، ثم يحوّل مساعدات العمليات التي يثبت شكلها إلى
عمليات Luau أصلية ويحذف ترويسة Clyde VM غير اللازمة للقراءة. هذا هو السلوك
الافتراضي لإزالة كتلة `__clyde_vm_*` من بداية الملف. قد يختلف استدعاء
metamethod مع metatable محمية أو دوال عامة معدّلة؛ يصدر CLI تحذير مراجعة
ويحتفظ `--vm-exact` بمساعدات VM عند الحاجة إلى سلوكها الملتقط.
أسماء المتغيرات مستنتجة وليست بالضرورة أسماء المصدر.
تُختصر بعض المتغيرات المؤقتة أحادية الاستخدام في العبارة التالية فقط عندما
يقع استخدامها أولًا في ترتيب التقييم؛ تُحفظ الاستدعاءات وآثارها وعدد النتائج.
التعبيرات أو الحلقات التي لا يثبت هذا فيها تبقى دون اختصار.
يمكن أيضًا دمج نسخ نتائج الاستدعاء المتعددة إلى إسناد واحد عندما تكون الوجهات
محلية ومثبتة، ويُستدل على أسماء مكرّر `pairs` و`ipairs` من ترتيب النتائج فقط؛
هذه أسماء مستنتجة على نهج MoonSec وليست أسماء المصدر، ولا يُحذف تحضير VM.
حتى عندما تكون المعاملات أعدادًا ثابتة، تُحفظ المساعدات: قد تكون استدعاءات
`type` و`math.floor` داخلها قابلة للملاحظة أو معدّلة.

يمكن اختيار إعادة بناء العمليات الأصلية صراحةً عند تفضيل سهولة القراءة:

```bash
node cli.js obfuscated.lua -o exact-vm.lua --vm-exact
```

**تحذير:** الوضع الافتراضي قد يغيّر سلوك metatables المحمية أو الدوال العامة
المعدّلة أو القسمة الصحيحة، لذلك يُصدر تنبيهًا ولا يضمن تكافؤ VM. الخيار
`--source-operators` يبقى متاحًا للتوافق. حتى `--vm-exact` لا يضمن تطابق
بقية الناتج مع المصدر المفقود.
للحصول على الرفع الخام دون مرحلة السورس أو الـDecompiler:

```bash
node cli.js obfuscated.lua -o raw.lua --no-restore
```

إذا تعذر تحليل تحويل العمليات تبقى المساعدات دون تعديل. وإذا تعذرت معالجة
الـDecompiler أو تجاوز النص حدوده، يبقى الناتج السابق للـDecompiler. تحذيرات
المكدس والمراجع غير المعرّفة لا تعالج القيم المفقودة؛ وغياب التحذيرات لا يضمن
صحة السكربت وقت التشغيل.
كما تُراجع حقول الجداول الحرفية المحلية المستعادة: عند قراءة حقل دون تهيئة أو
كتابة ظاهرة قد يظهر التنبيه `field` مع اسمه في CLI. هذا استدلال محافظ وليس
إثباتًا لنقص إعداد: قد يكون الحقل الغائب مقصودًا، أو يُهيّأ ديناميكيًا. لا
تُضاف قيمة افتراضية، وقد لا يُكتشف النقص في الجداول التي تهرب إلى كود آخر أو
تستخدم حقولًا ديناميكية أو في الصيغ التي يتعذر تحليلها.

يعيد الـDecompiler تنسيق الناتج بشكل مقروء ويتحقق من ثبات الرموز قبل اعتماد
التنسيق. إذا كانت مسافات المصدر الأصلي وأسطره أو تعليقاتُه قد أزالتها الحماية،
فلا توجد معلومات كافية لاستعادتها طبق الأصل؛ التنسيق الناتج مُعاد إنشاؤه وليس
دليلًا على تنسيق المصدر. للحفاظ على الموجود فعلًا في ملف مفكوك، استخدم
`--preserve-layout` في الأداة المستقلة؛ مع `--no-rename` تُحفظ محتويات الإدخال
دون تغيير. التسمية المستنتجة تقريبية، بما فيها استنتاج مصدر أسماء مستعارة
بأسلوب مشابه لفحص MoonSec، وليست استعادة مؤكدة لأسماء المصدر.

قد يضع CLI تعليقات `-- Clyde review: ...` قرب تحذيرات قابلة للتحديد في الناتج
النهائي، مثل حقل محتمل الفقدان، أو مرجع مولّد غير معرّف، أو مكدس مستعاد، أو
حلقة dispatch مشتبه بها. وللأداة المستقلة الخيار `--annotate`. هذه ملاحظات
احتمالية لا تؤكد وجود خطأ؛ لا تُخمن المواضع إذا تعذر التحليل، ولا تُصلح
أخطاء الصياغة أو الحالات التي لا يمكن تحديد موضعها. يظل تحذير CLI/Bot العام
مهمًا. لا تُغيّر التعليقات الرموز البرمجية، لكن إضافتها تغيّر أرقام الأسطر.

تُبسّط استدعاءات من شكل `(f or nil)(...)` إلى `f(...)` فقط عندما يثبت أن `f`
ربط دالة محلية غير معاد إسنادها. تبقى صيغ `or nil` الأخرى إذا كان حذفها قد
يغيّر سلوك `false` أو يغيّر معنى VM.

يمكن تشغيل أداة MooNard بشكل مستقل على ملف مفكوك مسبقًا للوصول إلى بقية خياراتها:

```bash
# تنظيف محافظ لملف مفكوك مسبقًا؛ يحافظ على التعليقات والتوجيهات
node ClydeDecomplier.js clean.lua -o restored.lua --safe-clean
# الحفاظ على المسافات والأسطر والتعليقات الموجودة في ملف الإدخال، مع تسمية آمنة فقط
node ClydeDecomplier.js clean.lua -o layout.lua --preserve-layout
# إبقاء النص كما هو مع إضافة تعليقات مراجعة موضعية حين يمكن تحديد الموضع
node ClydeDecomplier.js clean.lua -o review.lua --preserve-layout --no-rename --annotate
# إظهار جميع الخيارات
node ClydeDecomplier.js --help
```

**تنبيه:** الوضع المستقل الافتراضي (بدون `--safe-clean`) يستخدم تحويلات إضافية
قد تغيّر السلوك؛ راجع الناتج واختبره قبل الاعتماد عليه. لا يمكن لمرحلة
المعالجة هذه إصلاح فك Clyde فاشل أو ضمان أن ناتجًا مفكوكًا سابقًا يعمل في Roblox.
استدعاء `deobfuscateClyde` البرمجي يستمر بإرجاع الناتج الخام؛ ويمكن لمن يدمجه
أن يستدعي `restoreClydeOutput` من `clyde/postprocess.js` بعد نجاح الفك.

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
npm test
```

The fixture is generated from the V2 Stack-VM mode at `https://clyde-v3.fun/` and is
included only to verify static decoding. The deobfuscator never executes the protected
script.

When a newer Max/VM variant can only be peeled to encrypted binary, Clyde now returns
an explicit failure instead of writing that binary as if it were readable Lua.

The Stack-VM V2 Maximum path decodes the outer layers, nested cipher, constant
pools, variable-length bytecode and masked handler table statically. Supported
masked V2 Stack-VM cores are lifted through the same symbolic/AST pipeline as
Normal. Unsupported VM variants or opcode/control-flow cases fail with a stage
and reason instead of returning a protected inner VM as a successful result.
The implementation is not a complete decompiler for every Clyde build.

The symbolic lifter covers protected calls when their open result list is
forwarded safely, fixed-result calls and varargs, and straight-line and path-sensitive upvalue
closing. It also lowers sealed numeric (`FORPREP`/`FORLOOP`) and generic
(`TFOR`) loops when their stack discipline and control flow can be established.
The separate heuristic that replaced iterator setup and a nearby conditional
with a generic `for` is conservatively bypassed: it could discard an unrelated
branch or observable iterator/metatable behavior. In those cases the explicit
loop is retained. This does not disable the VM-proven `TFOR` lowering above.
Upvalue reads retain any false-to-nil behavior actually present in the verified
VM handler; removing such `or nil` without proof would change VM behavior.
Prototype parameter counts do not establish whether the original source used
varargs, and inferred names or signatures are not original-source recovery.
Overlapping control-flow regions can fall back to a program-counter dispatcher
(up to 2,048 reachable blocks). That fallback rejects values carried on the VM
stack between blocks rather than guessing their values. The older structured
path still contains approximate stack-leak recovery, so its successful output is
not proof of equivalence when stack values cross blocks. Some nested or branching
loops and other open-result consumption patterns may still be rejected.

Known limitations: native calls do not yet reproduce the VM's special callable
metatable dispatch in every case. For example, a table with a protected proxy
metatable may cause the verified VM to invoke a different `__call` than Luau's
native call. The CLI and bot report `callmeta` as an advisory for VM lifts with
calls; it is not proof that a particular call differs. `--vm-exact` preserves
arithmetic helpers, not this call protocol. Emitted fixed parameters plus `...`
also do not reproduce all observable debug signature metadata of the VM's
variadic wrapper. The original source signature is unknown, so dropping `...`
or claiming an exact source signature would be speculative. Review and compare
behavior in the target environment; full Luau or Clyde coverage is not established.

The test suite also re-encodes small trusted programs into a decoded masked
Maximum core to exercise handler mapping and bytecode decoding. The main
regressions do not execute protected input. With Luau configured they compare generated loop behavior
against small reference implementations, including nil values, callable tables,
metamethod side effects, positive/negative steps, and NaN.

Success output is parsed with `luaparse` using a conservative Lua 5.3 subset of
Luau and checked for known incomplete constructs. This is not a full Luau
validator and does not prove semantic equivalence; valid Luau-only syntax may be
rejected. The Discord bot additionally checks syntax with its configured Luau
compiler (or its StyLua parser fallback). Failure objects may include `stage`,
`reason`, and, where available, `prototype`, `pc`, `opcode`, and `stackDepth`.
Instruction locations refer to the current decoded/canonicalized stream.

To additionally check generated output, trusted opcode microprograms and isolated
verified VM helpers with an installed Luau compiler and runtime:

```bash
LUAU_COMPILE_EXECUTABLE=/path/to/luau-compile LUAU_EXECUTABLE=/path/to/luau npm test
```

The Nebula-style regression fixture is synthetic, not an authenticated copy
of a user's original source. It compares the independent restorer's behavior
under mocked events with and without a retry setting. To additionally run the
static regression against a locally supplied protected sample, set
`CLYDE_NEBULA_SAMPLE=/path/to/sample` when running the suite. That input and its
lifted output are never executed, and the structural checks cannot establish
behavioral equivalence with the original program.

An **optional**, separate ProtectH differential test executes both the original
fixture and its lift in the standalone Luau CLI with an allowlisted offline
Roblox mock, restricted `loadstring`, and a 10-second process timeout. It does
not use Roblox or the real network/filesystem/scheduler. It exercises player
and heartbeat events, a delayed nearby-player check, UI refresh, and a vector
`__sub` call. Run it only if you accept executing this fixture in that local
sandbox; by default it is skipped:

```bash
CLYDE_RUN_PROTECTH_SANDBOX=1 LUAU_COMPILE_EXECUTABLE=/path/to/luau-compile LUAU_EXECUTABLE=/path/to/luau npm test
```

## Coverage and safety notes

The AST cleanup and naming pass operates only on Clyde's own structured output;
it is not a general Lua/Luau source parser. Naming is restricted to generated
locals with evidence (for example `game:GetService` or a loop counter) and
avoids known bindings and identifier collisions. It does not reconstruct type
annotations, generics, interpolation, or arbitrary Luau source syntax.

Nested Max prototypes are parsed at their own table depth; for the supported
shared-dispatch form the children use the parent's shuffled opcode table. Missing
or ambiguous handlers fail with a diagnostic instead of returning legacy
pseudo-Lua. The older Max path rejects child encoding it cannot prove rather than
guessing based on operand values.

For the bundled ProtectH fixture, shuffled opcode 43 is subtraction through the
VM's explicit `__sub` dispatcher (not canonical opcode 43, `FORLOOP`). Shuffled
8 performs right-to-left multi-concatenation and 46 performs floor division via
`__idiv`; both are mapped, though neither appears as an executed instruction in
this fixture. Verified helper bodies are reproduced using internal IR operations
and runtime wrappers rather than native arithmetic substitutions. Protected
metatables, custom metamethods, fallback behavior, evaluation order and captured
versus live builtin aliases are covered by differential tests. The fixture's
original and lifted traces match in the restricted mock scenario above.

Normal and supported masked/Maximum paths use the same arithmetic verifier.
The mapper requires whole-body AST matches and verified aliases; changed,
shadowed or reassigned helpers are refused. Some masked variants prepend calls
whose result is unused. Those calls can have side effects or fail when a builtin
is overridden; arithmetic handlers with such a prefix are intentionally left
unmapped rather than stripping the call. Other VM variants and unusual host
execution environments remain unsupported. The mocked ProtectH comparison does
not prove equivalence in Roblox or for all possible inputs; syntax validation
alone never proves behavior.

## Decompile decoded V2 instructions

The existing `cli.js` is the normal entry point for protected scripts; it
already decodes and decompiles supported Clyde V2 inputs. For development or
integration, `decompile-ir.js` also accepts a JSON file containing **already
canonicalized Clyde V2 Stack-VM** instructions and emits Luau. This is not a
Lua/Luau binary bytecode decompiler and does not unpack protected input:

```json
{"K":[2,3],"code":[4,0,4,1,9,31,1],"protos":[]}
```

```bash
node decompile-ir.js program.json -o program.luau
```

`K` is the constant pool and `code` is the canonical word stream. Optional
child entries use `C` (words), `K` (pool, or omitted to inherit), `P` (nested
prototypes), `U` (upvalue pairs `[kind, index]`, where kind 1 captures a parent
local and 0 a parent upvalue), and `nParams`. Opcode shuffling, encoded jump
keys, and CTX must be resolved before using this interface. Invalid bytecode and
unsupported instructions fail with a diagnostic; no partial source is emitted.
Programmatic users can call `require('./decompiler').decompile(program)`.
This interface inherits the same coverage and semantic limitations as the
protected-input decompiler.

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

Advanced validation status, reproducible before/after fixtures, runtime scope,
and remaining limitations are documented in [ADVANCED_VALIDATION.md](ADVANCED_VALIDATION.md).
