'use strict';

/**
 * GoofyScrator Dumper v14 — environment logger and deobfuscation for the
 * GoofyScrator Anti-Tamper v14 shell.
 *
 * Two halves, both static-first:
 *   1. deobfuscation — `decode.js` unwraps the packed program graph and decrypts
 *      every constant, `lift.js` inlines those constants back into the driver the
 *      file itself carries;
 *   2. environment log — the recovered driver is replayed inside Arena Env (a
 *      simulated Roblox/Luau state with an in-memory file system and no network),
 *      and every environment write, call, print, request and file hit is recorded.
 *
 * The submitted file is never executed. Only the statements the lift recovered are
 * replayed, and a statement that could not be recovered is reported as such instead
 * of being guessed at.
 */

const crypto = require('node:crypto');
const path = require('node:path');
const { decodeShell } = require('./decode');
const { decodeV141Shell } = require('./shell-v141');
const { extractDriver, rewriteDriver, recoveredScript } = require('./lift');

const DEFAULT_TIMEOUT_MS = 30000;
const NETWORK_CALL = /(?:HttpGet|HttpPost|HttpGetAsync|HttpPostAsync|request|http_request)$/i;
const FILE_CALL = /(?:writefile|readfile|appendfile|delfile|listfiles|isfile|makefolder|delfolder)$/i;
const URL_PATTERN = /https?:\/\/[^\s"'<>()`\\]+/g;

/**
 * Arena Env lives beside the bot in a checkout and under TOOLS_ROOT in the image,
 * so it is resolved by candidate and required lazily: a deployment without `Env/`
 * loses the environment log, not the deobfuscation, and certainly not the process.
 */
function loadDumpLuau() {
  const repoRoot = path.resolve(__dirname, '../../..');
  const candidates = [
    path.join(repoRoot, 'Env', 'luau-dumper.js'),
    path.join(process.env.TOOLS_ROOT || path.join(repoRoot, 'tools'), 'Env', 'luau-dumper.js'),
  ];
  for (const candidate of candidates) {
    try {
      const module = require(candidate);
      if (typeof module?.dumpLuau === 'function') return module.dumpLuau;
    } catch { /* try the next layout */ }
  }
  return null;
}

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function textOf(value) {
  return typeof value === 'string' ? value : '';
}

/** Pull the environment observations out of an Arena Env trace. */
function readTrace(payload) {
  const trace = {
    status: textOf(payload?.diagnostics?.status) || 'not_run',
    error: textOf(payload?.diagnostics?.error).slice(0, 400),
    prints: [],
    envWrites: [],
    envCalls: [],
    missingCalls: [],
    requests: [],
    files: [],
    urls: [],
    events: 0,
  };
  for (const event of payload?.trace?.events || []) {
    trace.events += 1;
    const name = textOf(event.name || event.path);
    const args = textOf(event.args);
    if (event.type === 'invoke' && name === 'print') {
      const text = args.replace(/^"|"$/g, '');
      const marker = /^\[goofy-v14:([a-z-]+)\]\s*(.*)$/s.exec(text);
      if (!marker) { trace.prints.push(text); continue; }
      if (marker[1] === 'env-write') trace.envWrites.push(marker[2]);
      else if (marker[1] === 'env-call') trace.envCalls.push(marker[2]);
      else if (marker[1] === 'env-call-missing') trace.missingCalls.push(marker[2]);
      continue;
    }
    if (NETWORK_CALL.test(name)) trace.requests.push({ call: name, arguments: args.slice(0, 300) });
    else if (FILE_CALL.test(name)) trace.files.push({ call: name, arguments: args.slice(0, 300) });
  }
  const haystack = `${JSON.stringify(payload?.trace?.events || [])}\n${textOf(payload?.renderedTrace)}`;
  trace.urls = [...new Set([...haystack.matchAll(URL_PATTERN)].map((match) => match[0].replace(/[.,;:!?]+$/, '')))]
    .filter((url) => url.length >= 12);
  return trace;
}

/**
 * Decode one file and, unless disabled, log what the recovered driver does.
 *
 * @param {string} source
 * @param {{label?:string, timeoutMs?:number, trace?:boolean, dumpLuau?:Function}} options
 */
// A separate, observed minified VM family uses a contiguous encoded pool and
// randomized identifiers. Recognizing its shape is diagnostic only: it is not a
// decoder, proof of provenance, or permission to execute the submitted file.
function looksLikeMinifiedV14(source) {
  return typeof source === 'string'
    && /getfenv\s+and\s+getfenv\s*\(\s*\)\s*or\s+_ENV\s+or\s+_G/.test(source)
    && /runtime error-1301/.test(source)
    && /\bfor\s+[A-Za-z_]\w*\s*=\s*1\s*,\s*91\s+do\b/.test(source)
    && /%\s*65521\b/.test(source)
    && /\bgsub\s*\(\s*["']\.\+["']\s*,\s*function\b/.test(source);
}

async function logSource(source, options = {}) {
  const label = String(options.label || 'input.lua');
  const bytes = Buffer.byteLength(String(source || ''), 'utf8');
  const started = Date.now();
  const empty = {
    label, bytes, sha256: sha256(String(source || '')), elapsedMs: 0,
    status: 'not_decoded', errorCode: '', errorMessage: '', shellVersion: null,
    format: null, constants: [], decodedStrings: {}, driver: null,
    recovered: '', trace: null,
  };

  if (typeof source !== 'string' || !source.trim()) {
    return { ...empty, errorCode: 'EMPTY', errorMessage: 'empty input' };
  }

  // v14.1 is a different shell, not a newer v14: it carries no packed program, so the
  // v14 reader finds nothing to unwrap. Its own arithmetic layer is decoded first, and
  // whatever it hands to loadstring is then read as the file's real body.
  const outer = decodeV141Shell(source);
  if (outer.detected && !outer.decoded) {
    return { ...empty, shellVersion: 'v14.1', errorCode: 'GOOFY_V141_NOT_DECODED', errorMessage: outer.error };
  }
  const layer = outer.detected ? outer.decoded : null;
  const body = layer ? layer.payload : source;

  const shell = decodeShell(body);
  const decoded = shell.decoded;
  // A v14.1 payload that is not itself a v14 pack is the script: the shell wrapped a
  // plain chunk, and the bytes it built are the whole recovery.
  const plainPayload = Boolean(layer) && !decoded;
  if (!layer && shell.error) {
    if (looksLikeMinifiedV14(source)) {
      const bootstrap = require('./minified-bootstrap').readMinifiedBootstrap(source);
      return { ...empty,
        errorCode: bootstrap.status === 'decoded' ? 'GOOFY_V14_BOOTSTRAP_ONLY' : 'GOOFY_V14_MINIFIED_UNSUPPORTED',
        errorMessage: bootstrap.status === 'decoded' ? 'bootstrap graph decoded; protected payload not recovered' : shell.error,
        // Metadata only; do not expose decrypted values, paths, or credentials.
        bootstrap: bootstrap.status === 'decoded' ? { nodes: bootstrap.graph.v.length, prototypes: Object.keys(bootstrap.graph.g).length } : null,
      };
    }
    return { ...empty, errorCode: 'GOOFY_V14_NOT_DECODED', errorMessage: shell.error };
  }
  if (plainPayload && !body.trim()) {
    return { ...empty, shellVersion: 'v14.1', errorCode: 'GOOFY_V141_NOT_DECODED', errorMessage: 'the decoded payload is empty' };
  }

  const driver = decoded ? extractDriver(body) : null;
  const lifted = driver ? rewriteDriver(driver.body, decoded.constants) : null;
  const recovered = lifted
    ? recoveredScript(lifted, { label, constants: decoded.constants.length, instructions: decoded.instructionCount, shell: lifted.shell })
    : (plainPayload ? body : '');

  const observation = {
    ...empty,
    status: 'decoded',
    elapsedMs: 0,
    shellVersion: layer ? 'v14.1' : 'v14',
    format: {
      shell: layer ? 'v14.1' : 'v14',
      v141: layer ? layer.format : null,
      programs: decoded ? decoded.programs : 0,
      instructions: decoded ? decoded.instructionCount : 0,
      constants: decoded ? decoded.constants.length : 0,
      constantErrors: decoded ? decoded.constantErrors.length : 0,
      hashedConstants: Boolean(decoded && decoded.hashes !== null),
      sealedProbes: Object.keys(shell.shell?.sealed || {}).length,
      packedBytes: textOf(shell.shell?.packedProgram).length,
      constantPoolBytes: textOf(shell.shell?.programConstantData).length,
      payloadBytes: layer ? Buffer.byteLength(body, 'utf8') : 0,
      plainPayload,
    },
    constants: decoded ? decoded.constants.map((constant) => ({
      index: constant.index,
      kind: constant.kind,
      value: constant.kind === 'number' && !Number.isFinite(constant.value) ? String(constant.value) : constant.value,
      encoded: constant.encoded,
    })) : [],
    decodedStrings: decoded ? decoded.decodedStrings : {},
    instructionArguments: decoded ? decoded.arguments : {},
    driver: lifted
      ? { found: true, statements: lifted.statements, unresolved: lifted.unresolved, shell: lifted.shell }
      : { found: false, statements: [], unresolved: [], shell: [] },
    recovered,
  };

  // The replay is optional: a caller that only wants the static deobfuscation gets
  // no runtime at all, and a sandbox that cannot start is reported as not_run rather
  // than silently claiming the payload was observed.
  // The replay covers exactly what was recovered: the lifted statements for a v14
  // pack, and the payload itself for a v14.1 shell that wrapped a plain chunk.
  if (options.trace !== false && recovered.trim()) {
    const dumpLuau = typeof options.dumpLuau === 'function' ? options.dumpLuau : loadDumpLuau();
    if (!dumpLuau) {
      observation.trace = {
        status: 'not_run', error: 'Arena Env runtime is not available in this deployment',
        prints: [], envWrites: [], envCalls: [], missingCalls: [], requests: [], files: [], urls: [], events: 0,
      };
      observation.elapsedMs = Date.now() - started;
      return observation;
    }
    try {
      const run = await dumpLuau(recovered, {
        timeoutMs: Math.max(2000, Math.min(Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS, 120000)),
        trace: true,
        profile: options.profile,
      });
      const payload = JSON.parse(run.source);
      observation.trace = readTrace(payload);
    } catch (error) {
      observation.trace = {
        status: 'not_run', error: String(error?.message || error).slice(0, 300),
        prints: [], envWrites: [], envCalls: [], missingCalls: [], requests: [], files: [], urls: [], events: 0,
      };
    }
  }

  observation.elapsedMs = Date.now() - started;
  return observation;
}

/** Remove anything that looks like a live credential from text this module emits. */
function scrub(text) {
  const { scrubCredentials } = require('../credential-scrub');
  return scrubCredentials(String(text ?? ''));
}

function cell(value) {
  return scrub(value).replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ');
}

function luaValue(constant) {
  if (constant.kind === 'string') return JSON.stringify(constant.value);
  if (constant.kind === 'boolean') return constant.value ? 'true' : 'false';
  if (constant.kind === 'number') return String(constant.value);
  return '(undecoded)';
}

function reportMarkdown(observations, meta = {}) {
  const generatedAt = meta.generatedAt || new Date().toISOString();
  const lines = [
    '# GoofyScrator Dumper v14 — تقرير فك وتحليل بيئي',
    '',
    `- أُنشئ: ${generatedAt}`,
    `- عدد الملفات: ${observations.length}`,
    '- المحرّك: GoofyScrator Dumper — فك ساكن لبرنامج GoofyScrator v14 وحمولة غلاف v14.1، ثم إعادة تشغيل ما استُعيد فقط داخل Arena Env.',
    '',
  ];

  for (const item of observations) {
    lines.push(`## ${scrub(item.label)}`, '');
    lines.push(`- الحجم: ${item.bytes} بايت — SHA-256: \`${item.sha256}\``);
    if (item.status !== 'decoded') {
      lines.push(`- الحالة: **لم يُفك** (${item.errorCode}) — ${scrub(item.errorMessage)}`);
      lines.push('- الملف ليس غلاف GoofyScrator v14 معروفًا: لم يُعثر على حزمة برنامج يمكن فكها. لا شيء هنا يعني أنه آمن أو خطير؛ التحليل لم يحدث.');
      lines.push('');
      continue;
    }

    const v141 = item.format.v141;
    if (v141) {
      lines.push(`- الحالة: **فُكّ غلاف v14.1** في ${item.elapsedMs} مللي ثانية`);
      lines.push('');
      lines.push('### غلاف v14.1 (فك ساكن، بلا تنفيذ)', '',
        'غلاف v14.1 ليس v14: لا حزمة برنامج ولا مجمّع ثوابت، بل أبجدية أرقام ومفتاح XOR وسلسلة تحكم. هذه أرقامه:', '',
        '| البند | القيمة |', '|---|---|',
        `| أبجدية الأرقام | ${v141.alphabet} رمزًا |`,
        `| أزواج الأرقام | ${v141.digits / 2} زوجًا (${v141.digits} رمزًا) |`,
        `| مفتاح XOR | ${v141.keystream.keyBytes} بايت، بخطوة ×${v141.keystream.multiplier}+${v141.keystream.offset} |`,
        `| حمولة مفكوكة | ${v141.bytes} بايت |`,
        `| حشو لا يُقرأ | ${v141.junkChars} حرفًا${v141.junkUsed ? ' (مُستعمل في مكان آخر)' : ''} |`,
        `| توزيع ميت | ${v141.dispatch.arms} فرعًا، ${v141.dispatch.references - 1} استدعاء |`,
        `| سلسلة تحكم | ${v141.chain ? `${v141.chain.nodes} عقدة، ${v141.chain.steps} خطوة، ${v141.chain.decoy ? 'تأخير محض' : 'لا تنتهي نظيفًا'}` : 'غائبة'} |`,
        `| فحص البيئة | ${v141.guard.present ? `${v141.guard.checks.length} دالة قياسية${v141.guard.singleRun ? '، تشغيل واحد' : ''}` : 'غائب'} |`,
        `| أكواد الفشل | ${v141.guard.errors.length ? v141.guard.errors.map((code) => `\`runtime error-${code}\``).join('، ') : 'لا شيء'} |`,
        '');
      lines.push(item.format.plainPayload
        ? 'الغلاف بنى نصًا واحدًا وسلّمه إلى `loadstring`؛ الحمولة نص Lua عادي، ولا حزمة v14 داخلها. الحشو والتوزيع والسلسلة لا تحمل بايتات.'
        : 'الحمولة التي بناها الغلاف هي حزمة v14، وقد فُكّت في الجدول التالي.');
      lines.push('');
    }

    if (!item.format.plainPayload) {
    lines.push(`- الحالة: **فُكّ البرنامج** في ${item.elapsedMs} مللي ثانية`);
    lines.push('');
    lines.push('| البند | القيمة |', '|---|---|',
      `| برامج في الحزمة | ${item.format.programs} |`,
      `| تعليمات | ${item.format.instructions} |`,
      `| ثوابت مفكوكة | ${item.format.constants} |`,
      `| ثوابت فشلت | ${item.format.constantErrors} |`,
      `| ثوابت ببصمة (hash) | ${item.format.hashedConstants ? 'نعم' : 'لا'} |`,
      `| فحوص مانع العبث (sealed) | ${item.format.sealedProbes} |`,
      `| حجم الحزمة المشفّرة | ${item.format.packedBytes} حرف |`,
      `| حجم مجمع الثوابت | ${item.format.constantPoolBytes} حرف |`, '');
    lines.push('');
    }

    if (item.constants.length) {
      lines.push('### الثوابت المفكوكة', '', '| # | النوع | القيمة |', '|---|---|---|');
      for (const constant of item.constants) {
        lines.push(`| ${constant.index} | ${constant.kind} | \`${cell(luaValue(constant))}\` |`);
      }
      lines.push('');
    }

    const decodedStrings = Object.entries(item.decodedStrings || {});
    if (decodedStrings.length) {
      lines.push('### جدول النصوص الجاهز في الغلاف', '', 'هذه ليست مشفّرة في الملف؛ الغلاف نفسه يحملها كنصوص:', '');
      for (const [key, value] of decodedStrings) lines.push(`- \`${key}\` → \`${cell(value)}\``);
      lines.push('');
    }

    if (item.format.plainPayload) {
      lines.push('### الحمولة المفكوكة من الغلاف', '', 'هذا هو النص الذي بناه الغلاف وسلّمه إلى `loadstring`، كما هو:', '', '```lua',
        scrub(item.recovered).trimEnd().slice(0, 4000), '```', '');
    }
    if (!item.format.plainPayload) {
    lines.push('### السواقات المستعادة', '');
    if (item.driver.statements.length) {
      for (const statement of item.driver.statements) {
        const note = statement.kind === 'env-write' ? 'كتابة في البيئة'
          : statement.kind === 'env-call' ? 'استدعاء من البيئة' : 'عبارة';
        lines.push(`- (${note}) \`${cell(statement.lua)}\``);
      }
    } else {
      lines.push('- لم تُستعد أي عبارة قابلة للتشغيل.');
    }
    lines.push('');
    }

    const trace = item.trace;
    if (trace) {
      lines.push('### السجل البيئي (تشغيل داخل Arena Env)', '');
      lines.push(`- حالة التشغيل: ${trace.status}${trace.error ? ` — ${scrub(trace.error)}` : ''}`);
      lines.push(`- أحداث مسجّلة: ${trace.events}`);
      if (trace.prints.length) lines.push(`- مخرجات print: ${trace.prints.map((text) => `\`${cell(text)}\``).join('، ')}`);
      if (trace.envWrites.length) lines.push(`- كتابات في البيئة: ${trace.envWrites.map((text) => `\`${cell(text)}\``).join('، ')}`);
      if (trace.envCalls.length) lines.push(`- استدعاءات من البيئة: ${trace.envCalls.map((text) => `\`${cell(text)}\``).join('، ')}`);
      if (trace.missingCalls.length) lines.push(`- دوال غير متوفرة في المحاكاة: ${trace.missingCalls.map((text) => `\`${cell(text)}\``).join('، ')}`);
      for (const request of trace.requests) lines.push(`- استدعاء شبكة: \`${cell(request.call)}\` بوسائط \`${cell(request.arguments)}\``);
      for (const file of trace.files) lines.push(`- استدعاء ملفات: \`${cell(file.call)}\` بوسائط \`${cell(file.arguments)}\``);
      if (trace.urls.length) lines.push(`- روابط ظهرت في التشغيل: ${trace.urls.map((url) => `\`${cell(url)}\``).join('، ')}`);
      if (!trace.events && trace.status === 'completed') lines.push('- التشغيل اكتمل دون أي حدث بيئي: السواقة المستعادة لا تفعل شيئًا يمكن رصده.');
      lines.push('');
    } else {
      lines.push('### السجل البيئي', '', '- لم يُشغّل شيء (`--no-trace` أو لا عبارات مستعادة).', '');
    }

    if (item.driver.unresolved.length) {
      lines.push('### ما لم يُستعد', '');
      for (const entry of item.driver.unresolved) lines.push(`- \`${cell(entry.line)}\` — ${scrub(entry.reason)}`);
      lines.push('');
    }
    if (item.driver.shell.length) {
      lines.push('### بنية الغلاف (لا تُشغّل)', '', 'هذه أسطر فك التشفير ومانع العبث في الغلاف نفسه، لا سلوك الحمولة:', '');
      for (const line of item.driver.shell) lines.push(`- \`${cell(line)}\``);
      lines.push('');
    }
  }

  lines.push('## حدود هذا التقرير', '',
    '- الفك ساكن: الأرقام تأتي من بايتات الملف، ولا يُنفَّذ الملف الأصلي إطلاقًا.',
    '- السجل البيئي يخص **السواقات المستعادة فقط**، داخل محاكاة Arena Env: ملفاتها في الذاكرة، ولا شبكة (`SANDBOX_NET=off`).',
    '- نجاح الفك لا يعني أن الملف آمن، ولا أن السلوك في Roblox الحقيقي مطابق.',
    '- أي توكن أو بيانات اعتماد ظهرت في النصوص أو السجل استُبدلت بـ `[credential removed]` قبل الكتابة.',
    '');
  return `${lines.join('\n')}\n`;
}


/** `node DiscordBot/src/goofy-v14/logger.js <file…> [--out report.md] [--json results.json] [--recovered-dir dir] [--no-trace] */
async function main(argv) {
  const fs = require('node:fs');
  const path = require('node:path');
  const files = [];
  const options = { trace: true };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--no-trace') options.trace = false;
    else if (argument === '--out') options.out = argv[++index];
    else if (argument === '--json') options.json = argv[++index];
    else if (argument === '--recovered-dir') options.recoveredDir = argv[++index];
    else if (argument === '--timeout') options.timeoutMs = Number(argv[++index]) || DEFAULT_TIMEOUT_MS;
    else if (argument === '--generated-at') options.generatedAt = argv[++index];
    else if (argument === '--help' || argument === '-h') options.help = true;
    else files.push(argument);
  }
  if (options.help || !files.length) {
    process.stderr.write('usage: node DiscordBot/src/goofy-v14/logger.js <file.lua|txt> [...] [--out report.md] [--json results.json] [--recovered-dir DIR] [--no-trace] [--timeout MS]\n');
    return files.length ? 0 : 2;
  }
  const observations = [];
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    observations.push(await logSource(source, { label: path.basename(file), ...options }));
  }
  if (options.recoveredDir) {
    fs.mkdirSync(options.recoveredDir, { recursive: true });
    for (const item of observations) {
      if (item.status !== 'decoded') continue;
      const target = path.join(options.recoveredDir, `${item.label.replace(/[^\w.-]+/g, '_')}.recovered.lua`);
      fs.writeFileSync(target, item.recovered, { mode: 0o600 });
    }
  }
  if (options.out) fs.writeFileSync(options.out, reportMarkdown(observations, { generatedAt: options.generatedAt }), 'utf8');
  if (options.json) {
    fs.writeFileSync(options.json, JSON.stringify({ generatedAt: options.generatedAt || new Date().toISOString(), observations }, (key, value) => (
      key === 'recovered' ? undefined : value
    ), 2), 'utf8');
  }
  if (!options.out && !options.json) process.stdout.write(reportMarkdown(observations, { generatedAt: options.generatedAt }));
  const failed = observations.filter((item) => item.status !== 'decoded').length;
  return failed ? 1 : 0;
}

if (require.main === module) {
  main(process.argv.slice(2)).then((code) => process.exit(code)).catch((error) => {
    process.stderr.write(`${error?.message || error}\n`);
    process.exit(1);
  });
}

module.exports = { looksLikeMinifiedV14, logSource, reportMarkdown, readTrace, scrub, luaValue, cell, main };
