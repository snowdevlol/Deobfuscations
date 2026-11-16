'use strict';

const path = require('node:path');

const SUPPORTED_LANGUAGES = new Set(['en', 'ar', 'rs']);
const DEFAULT_LANGUAGE = 'en';

// Translation tables keyed by language code, then by string key.
// Command names and technical terms are preserved (not translated).
const translations = {
  en: {
    status_clyde_native: "VM helpers were replaced with source-style operators. Protected metatables or altered globals can behave differently; use --vm-exact in the CLI to keep VM arithmetic.",
    status_clyde_vmretained: "VM arithmetic helpers were retained because source reconstruction could not safely identify their uses.",
    status_clyde_no_findings: "Automated review found no listed issues; equivalence to the original is not guaranteed.",
    status_clyde_partial: "Processed with review warnings",
    status_clyde_review: "⚠️ **Clyde review: please note.**",
    status_clyde_stack: "Values may have been lost across VM stack blocks.",
    status_clyde_callmeta: "Native calls may differ from VM callable dispatch for protected metatables or modified globals; review before running.",
    status_clyde_undefined: "Some generated names refer to unresolved globals.",
    status_clyde_uninitialized: "Some generated locals are read without a recovered assignment.",
    status_clyde_field: "A recovered literal table has a field read with no visible initializer or write; it may be intentional or set dynamically.",
    status_clyde_stalled: "A dispatcher appears stuck in an empty branch.",
    status_clyde_unavailable: "Automatic review could not be completed.",
    status_clyde_review_limit: "The attached result is not verified equivalent to the original; provide the protected sample for investigation.",
    // --- Language command ---
    lang_set: 'Language set to English.',
    lang_set_ar: 'اللغة محددة إلى العربية.',
    lang_set_rs: 'Jezik je postavljen na srpski.',
    lang_invalid: 'Invalid language code. Use: `.leg en`, `.leg ar`, or `.leg rs`.',
    lang_invalid_ar: 'رمز لغة غير صالح. استخدم: `.leg en`، `.leg ar`، أو `.leg rs`.',
    lang_invalid_rs: 'Nevažeći kod jezika. Koristite: `.leg en`, `.leg ar`, ili `.leg rs`.',

    // --- Help ---
    help_title: 'Deobfuscation Bot Help',
    help_description: 'Multilingual Lua/Luau deobfuscation bot using Discord Components V2.',
    help_category_language: 'Language',
    help_category_deobfuscation: 'Deobfuscation',
    help_cmd_leg: '`.leg <en|ar|rs>` — Set your language preference.',
    help_cmd_deobf: '`.deobf <code|attachment>` — Auto-detect engine (Prometheus, LuaObfuscator, Clyde, MoonSec, rbx.lol) and deobfuscate.',
    help_cmd_lob: '`.lob <code|attachment>` — Statically deobfuscate LuaObfuscator Chaotic Good/Evil. VM-folder variants may be unsupported.',
    help_cmd_prom: '`.prom <code|attachment>` — Reconstruct Prometheus VM output. Uses isolated Luau/WASM only for extracted constant/string helpers, not the full script or result.',
    help_cmd_clyd: '`.clyd <code|attachment>` — Clyde deobfuscation.',
    help_cmd_ms2: '`.ms2 <code|attachment>` — MoonSec V2 deobfuscation.',
    help_cmd_msc: '`.msc <code|attachment>` — MoonSec auto (V2/V3) deobfuscation.',
    help_cmd_ms3: '`.ms3 <code|attachment>` — MoonSec V3 deobfuscation.',
    help_cmd_rbx: '`.rbx <code|attachment>` — rbx.lol deobfuscation (local, no AI).',
    help_cmd_dump: '`.dump <code|attachment>` — runs the script in an isolated Lua VM with a fake Roblox environment and returns the Luau it recorded. Behavioural output, not the original source.',
    status_dump_note_chain_blocked: '🔒 The payload is a real Luau program, but every layer inside it stays encoded ({hints}). It needs live Roblox data (`game`) to finish decoding, so the last layer cannot be produced offline. Tip: run `.clyd` on the ORIGINAL file — for this build family it yields plain, runnable source (~14 KB) instead.',
    status_dump_note_chain: '🔗 Unwrapped {count} extra layer(s) on a real Luau VM ({sizes} bytes). Stopped because the next layer needs a live Roblox object to continue ({reason}). The file is readable and runs; it is not yet the final plain source.',
    status_dump_note_runtime: '🧬 The logger saw no Roblox calls, so this is the source the script **generated at runtime** and handed to load() — for Clyde Maximum that is the entire decoded inner VM, not a reconstruction.',
    status_dump_note: '⚠️ Behavioural output: this is what the dumper *observed* the script do ({lines} recorded lines), not the original source. Code that only runs inside Roblox will be missing.',
    err_dumper_unavailable: 'The environment dumper runtime is not installed on this instance.',
    err_dumper_empty: 'The dumper recorded nothing. The script did not run long enough at the top level to touch its environment, or it refused to run outside Roblox.',
    help_file_input: 'File input: attach a `.lua`, `.luau`, or `.txt` file (or reply to one).',
    help_supported_languages: 'Supported languages: English (en), Arabic (ar), Serbian (rs). Default: English.',
    help_default_language: 'Default language: English.',

    // --- Processing status ---
    status_received: 'Received your request.',
    status_processing: 'Processing with {engine}…',
    status_complete: 'Deobfuscation complete.',
    status_failed: 'Deobfuscation failed.',
    status_engine: 'Engine: {engine}',
    status_filename: 'File: {filename}',
    status_duration: 'Duration: {duration}ms',
    status_output: 'Output file: {filename}',

    // --- Errors (localized, no secrets/stack traces) ---
    err_missing_attachment: 'No attachment or code provided. Attach a `.lua`, `.luau`, or `.txt` file, or include code in your message.',
    err_unsupported_extension: 'Unsupported file extension. Only `.lua`, `.luau`, and `.txt` files are accepted.',
    err_empty_file: 'The file is empty. Please provide a non-empty file.',
    err_file_too_large: 'File is too large. Maximum size is {max} bytes.',
    err_invalid_utf8: 'File is not valid UTF-8 text.',
    err_download_failed: 'Failed to download the attached file.',
    err_engine_unavailable: 'The requested engine is currently unavailable.',
    err_unsupported_format: 'The provided script is not in a supported obfuscated format.',
    err_deobfuscation_failed: 'Deobfuscation failed. The script could not be processed.',
    err_output_syntax_invalid: 'The decompiler output is not valid Luau syntax, so no output file was attached. This sample may use unsupported control flow.',
    err_clayde_unrecognized: 'Clyde did not recognize this input.',
    err_clayde_failed: 'Clyde deobfuscation failed.',
    err_clayde_detail: 'Clyde deobfuscation failed: {detail}',
    err_moonsec_decompile_failed: 'MoonSec was deobfuscated but could not be rebuilt into readable Lua source.',
    err_moonsec_v2_failed: 'MoonSec V2 failed to decompile this format. Some V2 formats are not currently supported.',
    err_luaobfuscator_failed: 'LuaObfuscator could not decode this input, or its output was empty/invalid. Only supported Chaotic Good and Chaotic Evil variants are handled.',
    err_prometheus_failed: 'Prometheus could not reconstruct this input into a valid source file. This sample may use unsupported control flow or protection.',
    err_engine_exit: 'The engine did not recognize the file or could not decode it. Make sure the script is encrypted with this tool and in a supported format.',
    err_no_output: 'The engine finished without writing an output file, so the input is most likely in a format this engine cannot fully lift yet. Nothing was attached to avoid handing you a misleading result.',
    err_timeout: 'Processing timed out. Please try again with a smaller script.',
    err_internal_error: 'An internal error occurred. Please try again later.',

    // --- Misc ---
    cooldown: 'You are on cooldown. Please wait {ms}ms before trying again.',
    not_allowed_guild: 'This bot is not allowed in this guild.',
    not_allowed_user: 'You are not allowed to use this bot.',
  },
  ar: {
    status_clyde_native: "استُبدلت مساعدات VM بعمليات السورس؛ قد يختلف السلوك مع metatables المحمية أو الدوال العامة المعدّلة. استخدم --vm-exact في CLI للإبقاء على حسابات VM.",
    status_clyde_vmretained: "تعذّر تحديد استخدامات مساعدات VM بأمان، لذا بقيت في الناتج.",
    status_clyde_no_findings: "لم تجد المراجعة الآلية المشكلات التي تفحصها؛ لا يضمن ذلك تطابق الناتج مع الأصل.",
    status_clyde_partial: "تمت المعالجة مع تحذيرات المراجعة",
    status_clyde_review: "⚠️ **ملاحظات مراجعة Clyde.**",
    status_clyde_stack: "قد تكون قيم مكدس الـVM مفقودة بين الكتل.",
    status_clyde_callmeta: "قد تختلف الاستدعاءات الأصلية عن طريقة VM مع metatables المحمية أو الدوال العامة المعدّلة؛ راجع الناتج قبل تشغيله.",
    status_clyde_undefined: "بعض الأسماء المولّدة تشير إلى متغيرات عامة غير معرّفة.",
    status_clyde_uninitialized: "بعض المتغيرات المولّدة تُقرأ دون إسناد مستعاد.",
    status_clyde_field: "يوجد حقل يُقرأ من جدول مستعاد دون تهيئة أو كتابة ظاهرة؛ قد يكون غيابه مقصودًا أو يُضبط ديناميكيًا.",
    status_clyde_stalled: "يبدو أن موزّع التنفيذ عالق في فرع فارغ.",
    status_clyde_unavailable: "تعذّر إكمال المراجعة الآلية.",
    status_clyde_review_limit: "الملف المرفق غير مضمون التكافؤ مع الأصل؛ أرسل العينة المشفّرة للتحقق.",
    // --- Language command ---
    lang_set: 'تم تعيين اللغة إلى الإنجليزية.',
    lang_set_ar: 'تم تعيين اللغة إلى العربية.',
    lang_set_rs: 'تم تعيين اللغة إلى الصربية.',
    lang_invalid: 'رمز لغة غير صالح. استخدم: `.leg en`، `.leg ar`، أو `.leg rs`.',
    lang_invalid_ar: 'رمز لغة غير صالح. استخدم: `.leg en`، `.leg ar`، أو `.leg rs`.',
    lang_invalid_rs: 'رمز لغة غير صالح. استخدم: `.leg en`، `.leg ar`، أو `.leg rs`.',

    // --- Help ---
    help_title: 'مساعدة بوت إزالة التشويش',
    help_description: 'بوت إزالة تشويش Lua/Luau متعدد اللغات باستخدام Discord Components V2.',
    help_category_language: 'اللغة',
    help_category_deobfuscation: 'إزالة التشويش',
    help_cmd_leg: '`.leg <en|ar|rs>` — تعيين تفضيل اللغة.',
    help_cmd_deobf: '`.deobf <الكود|المرفق>` — الكشف التلقائي عن المحرك (Prometheus, LuaObfuscator, Clyde, MoonSec, rbx.lol) وإزالة التشويش.',
    help_cmd_lob: '`.lob <الكود|المرفق>` — فك ساكن لصيغ LuaObfuscator Chaotic Good وChaotic Evil؛ قد لا تدعم صيغ مجلد VM.',
    help_cmd_prom: '`.prom <الكود|المرفق>` — إعادة بناء VM في Prometheus. يستخدم Luau/WASM لدوال فك الثوابت والسلاسل المستخرجة فقط، ولا يشغّل الملف كاملًا أو الناتج.',
    help_cmd_clyd: '`.clyd <الكود|المرفق>` — إزالة تشويش Clyde.',
    help_cmd_ms2: '`.ms2 <الكود|المرفق>` — إزالة تشويش MoonSec V2.',
    help_cmd_msc: '`.msc <الكود|المرفق>` — إزالة تشويش MoonSec تلقائي (V2/V3).',
    help_cmd_ms3: '`.ms3 <الكود|المرفق>` — إزالة تشويش MoonSec V3.',
    help_cmd_rbx: '`.rbx <الكود|المرفق>` — إزالة تشويش rbx.lol محليًا دون AI.',
    help_cmd_dump: '`.dump <الكود|المرفق>` — يشغّل السكربت في Lua معزول ببيئة Roblox وهمية ويعيد الـLuau المسجّل. ناتج سلوكي وليس المصدر الأصلي.',
    status_dump_note_chain_blocked: '🔒 The payload is a real Luau program, but every layer inside it stays encoded ({hints}). It needs live Roblox data (`game`) to finish decoding, so the last layer cannot be produced offline. Tip: run `.clyd` on the ORIGINAL file — for this build family it yields plain, runnable source (~14 KB) instead.',
    status_dump_note_chain: '🔗 Unwrapped {count} extra layer(s) on a real Luau VM ({sizes} bytes). Stopped because the next layer needs a live Roblox object to continue ({reason}). The file is readable and runs; it is not yet the final plain source.',
    status_dump_note_chain_blocked: '🔒 The payload is a real Luau program, but every layer inside it stays encoded ({hints}). It needs live Roblox data (`game`) to finish decoding, so the last layer cannot be produced offline. Tip: run `.clyd` on the ORIGINAL file — for this build family it yields plain, runnable source (~14 KB) instead.',
    status_dump_note_chain_blocked: '🔒 الحمولة برنامج Luau حقيقي، لكن كل طبقاته الداخلية تبقى مشفّرة ({hints}). تحتاج بيانات Roblox حيّة (`game`) لإكمال الفك، لذا لا يمكن إنتاج الطبقة الأخيرة دون اتصال. جرّب `.clyd` على الملف الأصلي — لعائلة هذا البناء يعطي مصدرًا مقروءًا وقابلًا للتشغيل (~14 كيلوبايت).',
    status_dump_note_chain: '🔗 فُكّت {count} طبقة إضافية على محرك Luau حقيقي ({sizes} بايت). التوقف لأن الطبقة التالية تحتاج كائن Roblox حيًا للمتابعة ({reason}). الملف مقروء ويعمل، لكنه ليس المصدر النهائي بعد.',
    status_dump_note_runtime: '🧬 لم يرصد الـlogger أي نداء Roblox، لذا هذا هو المصدر الذي **ولّده السكربت وقت التشغيل** وقدّمه إلى load() — في Clyde Maximum هذا هو الـVM الداخلي المفكوك بالكامل، لا إعادة بناء.',
    status_dump_note: '⚠️ ناتج سلوكي: هذا ما *لاحظه* الـDumper من تنفيذ السكربت ({lines} سطرًا مسجّلًا)، وليس المصدر الأصلي. أي كود يعمل داخل Roblox فقط سيكون ناقصًا.',
    err_dumper_unavailable: 'محرك الـDumper غير مثبّت على هذه النسخة.',
    err_dumper_empty: 'لم يسجّل الـDumper شيئًا: السكربت لم يُنفّذ ما يلمس بيئته، أو رفض العمل خارج Roblox.',
    help_file_input: 'إدخال الملف: أرفق ملف `.lua`، `.luau`، أو `.txt` (أو رد على ملف).',
    help_supported_languages: 'اللغات المدعومة: الإنجليزية (en)، العربية (ar)، الصربية (rs). الافتراضي: الإنجليزية.',
    help_default_language: 'اللغة الافتراضية: الإنجليزية.',

    // --- Processing status ---
    status_received: 'تم استلام طلبك.',
    status_processing: 'جاري المعالجة باستخدام {engine}…',
    status_complete: 'اكتمل إزالة التشويش.',
    status_failed: 'فشل إزالة التشويش.',
    status_engine: 'المحرك: {engine}',
    status_filename: 'الملف: {filename}',
    status_duration: 'المدة: {duration}ms',
    status_output: 'ملف الإخراج: {filename}',

    // --- Errors (localized, no secrets/stack traces) ---
    err_missing_attachment: 'لم يتم توفير مرفق أو كود. يرجى إرفاق ملف `.lua`، `.luau`، أو `.txt`، أو تضمين الكود في رسالتك.',
    err_unsupported_extension: 'امتداد ملف غير مدعوم. فقط ملفات `.lua`، `.luau`، و `.txt` مقبولة.',
    err_empty_file: 'الملف فارغ. يرجى توفير ملف غير فارغ.',
    err_file_too_large: 'الملف كبير جدًا. حد الرفع هو {max} بايت.',
    err_invalid_utf8: 'الملف ليس نص UTF-8 صالح.',
    err_download_failed: 'فشل تحميل الملف المرفق.',
    err_engine_unavailable: 'المحرك المطلوب غير متاح حاليًا.',
    err_unsupported_format: 'النص المقدم ليس بتنسيق مشوش مدعوم.',
    err_deobfuscation_failed: 'فشل إزالة التشويش. لا يمكن معالجة النص.',
    err_output_syntax_invalid: 'المصدر الناتج ليس بصياغة Luau صالحة، لذلك لم أرفق ملفًا. قد تستخدم العينة تدفق تنفيذ غير مدعوم.',
    err_clayde_unrecognized: 'لم يتعرف مفكك Clyde على الملف.',
    err_clayde_failed: 'فشل فك تمويه Clyde.',
    err_clayde_detail: 'فشل فك تمويه Clyde: {detail}',
    err_moonsec_decompile_failed: 'تم فك MoonSec لكن تعذر إعادة بناء هذا الملف إلى مصدر Lua مقروء.',
    err_moonsec_v2_failed: 'تعذر فك هذا الملف بمفكك MoonSec V2 التجريبي. بعض صيغ V2 غير مدعومة حاليًا.',
    err_luaobfuscator_failed: 'تعذر فك هذا الملف بصيغة LuaObfuscator مدعومة، أو كان الناتج فارغًا/غير صالح. الدعم الحالي لـChaotic Good وChaotic Evil فقط.',
    err_prometheus_failed: 'تعذر إعادة بناء هذا الملف المشوش بـPrometheus إلى مصدر صالح. قد تستخدم العينة تدفقًا أو حماية غير مدعومين.',
    err_engine_exit: 'المحرك لم يتعرف على الملف أو تعذّر فكّه. تأكد أن السكربت مشفر بهذه الأداة وبصيغة مدعومة.',
    err_no_output: 'انتهى المحرك دون إنشاء ملف ناتج، وغالبًا أن الصيغة غير مدعومة كاملًا بعد. لم أرفق أي ملف لتجنّب نتيجة مضللة.',
    err_timeout: 'انتهت مهلة المعالجة. يرجى المحاولة مرة أخرى بنص أصغر.',
    err_internal_error: 'حدث خطأ داخلي. يرجى المحاولة مرة أخرى لاحقًا.',

    // --- Misc ---
    cooldown: 'أنت في فترة انتظار. يرجى الانتظار {ms}ms قبل المحاولة مرة أخرى.',
    not_allowed_guild: 'هذا البوت غير مسموح به في هذا الخادم.',
    not_allowed_user: 'أنت غير مصرح لك باستخدام هذا البوت.',
  },
  rs: {
    status_clyde_native: "VM pomoćne funkcije zamenjene su izvornim operatorima. Zaštićene metatabele i izmenjeni globali mogu se ponašati drugačije; --vm-exact zadržava VM aritmetiku.",
    status_clyde_vmretained: "VM aritmetičke pomoćne funkcije su zadržane jer njihove upotrebe nisu bezbedno prepoznate.",
    status_clyde_no_findings: "Automatska provera nije našla navedene probleme; podudaranje sa originalom nije zagarantovano.",
    status_clyde_partial: "Obrađeno uz upozorenja provere",
    status_clyde_review: "⚠️ **Napomene Clyde provere.**",
    status_clyde_stack: "Vrednosti VM steka mogu nedostajati između blokova.",
    status_clyde_callmeta: "Izvorni pozivi mogu se razlikovati od VM poziva uz zaštićene metatabele ili izmenjene globalne funkcije; proverite rezultat.",
    status_clyde_undefined: "Neka generisana imena upućuju na nerazrešene globale.",
    status_clyde_uninitialized: "Neke generisane promenljive čitaju se bez obnovljene dodele.",
    status_clyde_field: "Polje obnovljene tabele se čita bez vidljive inicijalizacije ili dodele; možda je namerno ili dinamički postavljeno.",
    status_clyde_stalled: "Izgleda da je dispečer zaglavljen u praznoj grani.",
    status_clyde_unavailable: "Automatska provera nije dovršena.",
    status_clyde_review_limit: "Priloženi izlaz nije potvrđeno ekvivalentan originalu; dostavite zaštićeni uzorak za proveru.",
    // --- Language command ---
    lang_set: 'Jezik je postavljen na engleski.',
    lang_set_ar: 'Jezik je postavljen na arapski.',
    lang_set_rs: 'Jezik je postavljen na srpski.',
    lang_invalid: 'Nevažeći kod jezika. Koristite: `.leg en`, `.leg ar`, ili `.leg rs`.',
    lang_invalid_ar: 'Nevažeći kod jezika. Koristite: `.leg en`, `.leg ar`, ili `.leg rs`.',
    lang_invalid_rs: 'Nevažeći kod jezika. Koristite: `.leg en`, `.leg ar`, ili `.leg rs`.',

    // --- Help ---
    help_title: 'Pomoć bota za deobfuskaciju',
    help_description: 'Višenjezični Lua/Luau bot za deobfuskaciju koristeći Discord Components V2.',
    help_category_language: 'Jezik',
    help_category_deobfuscation: 'Deobfuskacija',
    help_cmd_leg: '`.leg <en|ar|rs>` — Postavite svoj jezik.',
    help_cmd_deobf: '`.deobf <kod|prilog>` — Automatska detekcija motora (Prometheus, LuaObfuscator, Clyde, MoonSec, rbx.lol) i deobfuskacija.',
    help_cmd_lob: '`.lob <kod|prilog>` — Statička deobfuskacija LuaObfuscator Chaotic Good/Evil; VM varijante možda nisu podržane.',
    help_cmd_prom: '`.prom <kod|prilog>` — Rekonstrukcija Prometheus VM-a. Luau/WASM se koristi samo za izdvojene pomoćne funkcije, ne za celu skriptu ili rezultat.',
    help_cmd_clyd: '`.clyd <kod|prilog>` — Clyde deobfuskacija.',
    help_cmd_ms2: '`.ms2 <kod|prilog>` — MoonSec V2 deobfuskacija.',
    help_cmd_msc: '`.msc <kod|prilog>` — MoonSec automatska (V2/V3) deobfuskacija.',
    help_cmd_ms3: '`.ms3 <kod|prilog>` — MoonSec V3 deobfuskacija.',
    help_cmd_rbx: '`.rbx <kod|prilog>` — rbx.lol deobfuskacija (lokalno, bez AI).',
    help_cmd_dump: '`.dump <kod|prilog>` — pokreće skriptu u izolovanom Lua VM sa lažnim Roblox okruženjem i vraća zabeleženi Luau. Bihevioralni izlaz, ne originalni izvor.',
    status_dump_note_chain_blocked: '🔒 The payload is a real Luau program, but every layer inside it stays encoded ({hints}). It needs live Roblox data (`game`) to finish decoding, so the last layer cannot be produced offline. Tip: run `.clyd` on the ORIGINAL file — for this build family it yields plain, runnable source (~14 KB) instead.',
    status_dump_note_chain: '🔗 Unwrapped {count} extra layer(s) on a real Luau VM ({sizes} bytes). Stopped because the next layer needs a live Roblox object to continue ({reason}). The file is readable and runs; it is not yet the final plain source.',
    status_dump_note_chain_blocked: '🔒 The payload is a real Luau program, but every layer inside it stays encoded ({hints}). It needs live Roblox data (`game`) to finish decoding, so the last layer cannot be produced offline. Tip: run `.clyd` on the ORIGINAL file — for this build family it yields plain, runnable source (~14 KB) instead.',
    status_dump_note_chain_blocked: '🔒 Payload je pravi Luau program, ali svaki sloj ostaje kodiran ({hints}) i traži Roblox podatke za dalje. Probaj `.clyd` na originalnom fajlu.',
    status_dump_note_chain: '🔗 Otvoreno {count} dodatnih slojeva na pravom Luau VM ({sizes} bajtova). Zaustavljeno jer sledeći sloj zahteva Roblox objekat ({reason}).',
    status_dump_note_runtime: '🧬 Logger nije video Roblox pozive, pa je ovo izvor koji je skripta **generisala u toku rada** i predala load()-u — za Clyde Maximum to je ceo dekodirani unutrašnji VM.',
    status_dump_note: '⚠️ Bihevioralni izlaz: ovo je ono što je Dumper *posmatrao* ({lines} zabeleženih linija), ne originalni izvor. Kod koji radi samo u Roblox-u nedostaje.',
    err_dumper_unavailable: 'Dumper runtime nije instaliran na ovoj instanci.',
    err_dumper_empty: 'Dumper nije zabeležio ništa. Skripta se nije izvršila dovoljno dugo ili je odbila da radi van Roblox-a.',
    help_file_input: 'Unos datoteke: priložite `.lua`, `.luau`, ili `.txt` datoteku (ili odgovorite na jednu).',
    help_supported_languages: 'Podržani jezici: engleski (en), arapski (ar), srpski (rs). Podrazumevano: engleski.',
    help_default_language: 'Podrazumevano: engleski.',

    // --- Processing status ---
    status_received: 'Vaš zahtev je primljen.',
    status_processing: 'Obrada se izvršava sa {engine}…',
    status_complete: 'Deobfuskacija je završena.',
    status_failed: 'Deobfuskacija je neuspešna.',
    status_engine: 'Motor: {engine}',
    status_filename: 'Datoteka: {filename}',
    status_duration: 'Trajanje: {duration}ms',
    status_output: 'Izlazna datoteka: {filename}',

    // --- Errors (localized, no secrets/stack traces) ---
    err_missing_attachment: 'Nije priložena datoteka ili kod. Priložite `.lua`, `.luau`, ili `.txt` datoteku, ili uključite kod u poruku.',
    err_unsupported_extension: 'Nepodržana ekstenzija datoteke. Samo `.lua`, `.luau`, i `.txt` datoteke su prihvaćene.',
    err_empty_file: 'Datoteka je prazna. Molimo pružite nepraznu datoteku.',
    err_file_too_large: 'Datoteka je prevelika. Maksimalna veličina je {max} bajtova.',
    err_invalid_utf8: 'Datoteka nije važeći UTF-8 tekst.',
    err_download_failed: 'Preuzimanje priložene datoteke je neuspešno.',
    err_engine_unavailable: 'Traženi motor trenutno nije dostupan.',
    err_unsupported_format: 'Navedeni skripta nije u podržanoj ofuskovanom formatu.',
    err_deobfuscation_failed: 'Deobfuskacija je neuspešna. Skripta nije moguće obraditi.',
    err_output_syntax_invalid: 'Izlaz dekompajlera nije važeći Luau, pa datoteka nije priložena. Ovaj uzorak možda koristi nepodržan tok kontrole.',
    err_clayde_unrecognized: 'Clyde motor nije prepoznao ovaj unos.',
    err_clayde_failed: 'Clyde deobfuskacija je neuspešna.',
    err_clayde_detail: 'Clyde deobfuskacija je neuspešna: {detail}',
    err_moonsec_decompile_failed: 'MoonSec je deobfuskovan ali se nije mogao ponovo graditi u čitljiv izvor Lua.',
    err_moonsec_v2_failed: 'MoonSec V2 nije uspio dekompilovati ovaj format. Neke V2 formate trenutno nisu podržane.',
    err_luaobfuscator_failed: 'LuaObfuscator nije mogao da dekodira unos ili je izlaz prazan/nevažeći. Podržane su samo Chaotic Good i Chaotic Evil varijante.',
    err_prometheus_failed: 'Prometheus nije uspeo da rekonstruiše važeći izvor. Uzorak možda koristi nepodržan tok kontrole ili zaštitu.',
    err_engine_exit: 'Motor nije prepoznao datoteku ili nije mogao je dekodirati. Prikazite da je skripta šifrovana ovim alatkom i u podržanom formatu.',
    err_no_output: 'Motor je završio bez izlazne datoteke, pa format verovatno još nije u potpunosti podržan. Ništa nije priloženo da se izbegne obmanjujući rezultat.',
    err_timeout: 'Vremensko ograničenje obrade je isteklo. Pokušajte ponovo sa manjim skriptom.',
    err_internal_error: 'Došlo je do interne greške. Molimo pokušajte ponovo kasnije.',

    // --- Misc ---
    cooldown: 'Ste na ochladi. Molimo sačekajte {ms}ms pre nego što pokušate ponovo.',
    not_allowed_guild: 'Ovaj bot nije dozvoljen na ovom serveru.',
    not_allowed_user: 'Niste dozvoljeni da koristite ovaj bot.',
  },
};

function t(key, lang = DEFAULT_LANGUAGE, params = {}) {
  const langTable = translations[lang] || translations[DEFAULT_LANGUAGE];
  let message = langTable[key] || translations[DEFAULT_LANGUAGE][key] || key;

  // Replace {param} placeholders
  if (params && typeof params === 'object') {
    message = message.replace(/\{(\w+)\}/g, (match, name) => {
      return params[name] !== undefined ? String(params[name]) : match;
    });
  }

  return message;
}

function isSupportedLanguage(lang) {
  return SUPPORTED_LANGUAGES.has(lang);
}

module.exports = {
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE,
  t,
  isSupportedLanguage,
  translations,
};
