'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {dumpLuau} = require('../../Env/luau-dumper');

const BANNER = /Luraph Obfuscator v([0-9][0-9.]*)/;
const BANNER_URL = 'https://lura.ph/';
const ABSOLUTE_URL = /https?:\/\/[^\s"'<>()`\\]+/g;
const NETWORK_CALL = /(HttpGet|HttpPost|HttpGetAsync|HttpPostAsync)$/;
const CAPTURE_MARKER = 'source passed to loadstring';
const DEFAULT_TIMEOUT_MS = 45000;

function versionOf(source) {
  const match = BANNER.exec(String(source || '').slice(0, 512));
  return match ? match[1] : null;
}

function urlsIn(text) {
  const found = [];
  for (const match of String(text || '').matchAll(ABSOLUTE_URL)) {
    const url = match[0].replace(/[.,;:!?]+$/, '');
    if (url.length < 12 || url.startsWith(BANNER_URL)) continue;
    found.push(url);
  }
  return found;
}

function emptyObservation(extra) {
  return {
    version: null,
    status: 'not_run',
    elapsedMs: 0,
    bytes: 0,
    errorCode: '',
    errorMessage: '',
    captures: 0,
    capturedCharacters: 0,
    requests: [],
    urls: [],
    steps: {used: 0, budget: 0},
    hotSites: [],
    guard: {instrumented: false, loops: 0, skipped: 0, reason: null, budget: 0},
    observationComplete: false,
    cutoffReason: '',
    diagnostics: null,
    trace: '',
    ...extra,
  };
}

function statusOf(diagnostics) {
  if (!diagnostics) return 'not_run';
  if (diagnostics.status === 'loop_budget') return 'bounded';
  if (diagnostics.status === 'runtime_error') return 'runtime_error';
  if (diagnostics.status === 'completed') return 'completed';
  return String(diagnostics.status || 'not_run');
}

async function logSource(source, options = {}) {
  const label = String(options.label || 'input.lua');
  const bytes = Buffer.byteLength(String(source || ''), 'utf8');
  const version = versionOf(source);
  const started = Date.now();
  let run = null;
  let failure = null;
  try {
    run = await dumpLuau(source, {
      timeoutMs: options.timeoutMs || DEFAULT_TIMEOUT_MS,
      loopBudget: options.loopBudget,
      trace: true,
      profile: options.profile,
    });
  } catch (error) {
    failure = error;
  }
  const elapsedMs = Date.now() - started;
  if (failure) {
    const errorCode = String(failure.code || '');
    const status = errorCode === 'ETIMEDOUT' ? 'timeout' : errorCode === 'SYNTAX_INVALID' ? 'syntax_invalid' : 'not_run';
    return {...emptyObservation({version, status, bytes, elapsedMs, errorCode}),
      errorMessage: String(failure.message || '').replace(/\s+/g, ' ').slice(0, 300), label};
  }
  const payload = JSON.parse(run.source);
  const diagnostics = payload.diagnostics || {};
  const events = (payload.trace && payload.trace.events) || [];
  const requests = [];
  const captured = [];
  for (const event of events) {
    if (typeof event.path === 'string' && NETWORK_CALL.test(event.path)) {
      requests.push({call: event.path, arguments: String(event.args || '')});
    }
    if (typeof event.text === 'string' && event.text.includes(CAPTURE_MARKER)) captured.push(event.text);
  }
  const urls = [...new Set([...captured.flatMap(urlsIn), ...urlsIn(payload.renderedTrace)])];
  const guard = diagnostics.loopGuard || {};
  return {
    label,
    version,
    status: statusOf(diagnostics),
    elapsedMs,
    bytes,
    errorCode: '',
    errorMessage: String(diagnostics.error || '').slice(0, 300),
    captures: Number(diagnostics.captures) || 0,
    capturedCharacters: captured.reduce((total, text) => total + text.length, 0),
    requests,
    urls,
    steps: {used: Number(diagnostics.loopUsed) || 0, budget: Number(diagnostics.loopBudget) || 0},
    hotSites: Array.isArray(diagnostics.loopSites) ? diagnostics.loopSites : [],
    guard: {
      instrumented: guard.instrumented === true,
      loops: Number(guard.loops) || 0,
      skipped: Number(guard.skipped) || 0,
      reason: guard.reason || null,
      budget: Number(guard.budget) || 0,
    },
    observationComplete: payload.observationComplete === true,
    cutoffReason: String(payload.cutoffReason || ''),
    diagnostics,
    trace: String(payload.renderedTrace || ''),
  };
}

async function logFile(file, options = {}) {
  const resolved = path.resolve(file);
  const source = await fs.promises.readFile(resolved, 'utf8');
  const label = options.label || path.basename(resolved);
  const result = await logSource(source, {...options, label});
  const base = options.linkBase ? options.linkBase.replace(/\/$/, '') : '';
  const mapped = options.links && options.links[label];
  if (mapped) result.link = mapped;
  else if (base) result.link = `${base}/${encodeURIComponent(label)}`;
  return result;
}

function renderMarkdown(results, meta = {}) {
  const lines = [];
  const generatedAt = meta.generatedAt || new Date().toISOString();
  lines.push('# Luraph 14.6 Env Logger');
  lines.push('');
  lines.push(`تم إنشاء هذا التقرير: ${generatedAt}`);
  lines.push('');
  lines.push('هذا سجل **سلوك وقت التشغيل** لملف محمي: ما استدعاه، وما مرّره إلى `loadstring`، وأي عنوان طلبه، داخل بيئة Roblox محاكاة. ليس فك تشفير، وليس السورس الأصلي، والتغطية لا تُعمَّم على بقية نسخ 14.6.');
  lines.push('');
  if (meta.timeoutMs || meta.loopBudget) {
    const budgetText = meta.loopBudget ? `${meta.loopBudget} خطوة` : 'تلقائية: 32 × حجم الملف بحد أدنى 2,000,000';
    const escalated = meta.escalate ? ` · وجولة موسّعة بميزانية ${meta.escalate} خطوة للملفات التي أوقفها الحارس` : '';
    lines.push(`معاملات الجولة: مهلة ${meta.timeoutMs || '—'} ms لكل ملف · ميزانية الحلقات ${budgetText}${escalated} · محاكاة Luau بلا شبكة حقيقية.`);
    lines.push('');
  }
  lines.push('الحالات: `completed` انتهى الهدف بنفسه · `bounded` أوقفه حارس الحلقات عند الميزانية · `timeout` لم ينتهِ داخل المهلة فلم يُحفظ أثر · `syntax_invalid` الملف لا يُترجم (غالبًا مقطوع) · `runtime_error` الهدف رمى خطأ · `not_run` تعذّر التشغيل.');
  lines.push('');
  lines.push('| الملف | الحجم | النسخة | الحالة | الخطوات | الالتقاطات | الطلبات | الروابط |');
  lines.push('|---|---|---|---|---|---|---|---|');
  for (const result of results) {
    const name = result.link ? `[\`${result.label}\`](${result.link})` : `\`${result.label}\``;
    const budget = result.guard.instrumented && result.steps.budget ? result.steps.budget : '—';
    const shown = result.escalated ? `${result.status} ↗ ${result.escalated.status}` : result.status;
    const captures = result.captures + (result.escalated ? result.escalated.captures : 0);
    const requests = result.requests.length + (result.escalated ? result.escalated.requests.length : 0);
    const urls = new Set([...result.urls, ...(result.escalated ? result.escalated.urls : [])]).size;
    lines.push(`| ${name} | ${result.bytes} | ${result.version || '—'} | ${shown} | ${result.steps.used}/${budget} | ${captures} | ${requests} | ${urls} |`);
  }
  lines.push('');
  for (const result of results) {
    lines.push(`## ${result.label}`);
    lines.push('');
    if (result.link) lines.push(`الملف: ${result.link}`);
    lines.push(`الحالة: **${result.status}** · الزمن: ${result.elapsedMs} ms · الحجم: ${result.bytes} بايت · النسخة: ${result.version || 'غير معروفة'}`);
    if (result.guard.instrumented) {
      lines.push(`حارس الحلقات: ${result.guard.loops} حلقة (تم تخطي ${result.guard.skipped}) · الميزانية ${result.guard.budget} · المستخدم ${result.steps.used}`);
    } else {
      lines.push(`حارس الحلقات: غير مطبَّق (${result.guard.reason || 'لا حلقات'})`);
    }
    lines.push(`اكتمال الملاحظة: ${result.observationComplete ? 'انتهى الهدف بنفسه' : 'قُطع'}${result.cutoffReason ? ` (${result.cutoffReason})` : ''}`);
    lines.push(`الالتقاطات: ${result.captures} · أحرف ملتقطة: ${result.capturedCharacters}`);
    for (const site of (result.hotSites || []).slice(0, 3)) {
      const where = site.line ? `السطر ${site.line} عمود ${site.column}` : `الموقع ${site.id}`;
      lines.push(`- أكثر حلقات استهلاكًا: ${site.calls} خطوة عند ${where} — \`${site.around}\``);
    }
    if (result.errorMessage) lines.push(`رسالة التشغيل: ${result.errorMessage}`);
    if (result.requests.length) {
      lines.push('');
      lines.push('الطلبات المرصودة:');
      for (const request of result.requests) lines.push(`- \`${request.call}(${request.arguments})\``);
    }
    if (result.urls.length) {
      lines.push('');
      lines.push('الروابط الظاهرة في النص المُلتقط:');
      for (const url of result.urls) lines.push(`- ${url}`);
    }
    if (result.escalated) {
      const escalated = result.escalated;
      lines.push('');
      lines.push(`جولة موسّعة بميزانية ${escalated.guard.budget}: **${escalated.status}** · الخطوات ${escalated.steps.used}/${escalated.guard.budget} · الالتقاطات ${escalated.captures} · ${escalated.elapsedMs} ms`);
      if (escalated.errorMessage) lines.push(`رسالة التشغيل: ${escalated.errorMessage}`);
      for (const request of escalated.requests) lines.push(`- طلب: \`${request.call}(${request.arguments})\``);
      for (const url of escalated.urls) lines.push(`- رابط: ${url}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

function parseArgs(argv) {
  const options = {targets: [], out: null, json: null, traceDir: null, links: null, linkBase: null, generatedAt: null, timeoutMs: DEFAULT_TIMEOUT_MS, loopBudget: null, escalate: 0};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out') options.out = argv[++i];
    else if (arg === '--json') options.json = argv[++i];
    else if (arg === '--trace-dir') options.traceDir = argv[++i];
    else if (arg === '--timeout') options.timeoutMs = Number(argv[++i]) || DEFAULT_TIMEOUT_MS;
    else if (arg === '--budget') options.loopBudget = Number(argv[++i]) || null;
    else if (arg === '--links') options.links = JSON.parse(fs.readFileSync(argv[++i], 'utf8'));
    else if (arg === '--link-base') options.linkBase = argv[++i];
    else if (arg === '--generated-at') options.generatedAt = argv[++i];
    else if (arg === '--escalate') options.escalate = Number(argv[++i]) || 0;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--escalate') options.escalate = Number(argv[++i]) || 0;
    else options.targets.push(arg);
  }
  return options;
}

function targetsIn(target) {
  const stat = fs.statSync(target);
  if (!stat.isDirectory()) return [target];
  return fs.readdirSync(target)
    .filter((name) => /\.(lua|luau|txt)$/i.test(name))
    .sort()
    .map((name) => path.join(target, name));
}

async function main(argv) {
  const options = parseArgs(argv);
  if (options.help || !options.targets.length) {
    process.stdout.write('الاستخدام: node Luraph/v146/logger.js <ملف أو مجلد> [--out report.md] [--json out.json] [--trace-dir dir] [--links links.json] [--link-base url] [--timeout ms] [--budget n] [--escalate n] [--generated-at iso]\n');
    return options.help ? 0 : 2;
  }
  const files = options.targets.flatMap(targetsIn);
  const results = [];
  for (const file of files) {
    const result = await logFile(file, {timeoutMs: options.timeoutMs, loopBudget: options.loopBudget,
      links: options.links, linkBase: options.linkBase});
    if (options.escalate > 0 && options.escalate > (options.loopBudget || 0) && result.status === 'bounded') {
      result.escalated = await logFile(file, {timeoutMs: options.timeoutMs, loopBudget: options.escalate});
    }
    results.push(result);
    process.stdout.write(`${result.label}\t${result.status}\tcaptures=${result.captures}\trequests=${result.requests.length}\turls=${result.urls.length}\t${result.elapsedMs}ms\n`);
  }
  const markdown = renderMarkdown(results, {timeoutMs: options.timeoutMs, loopBudget: options.loopBudget,
    escalate: options.escalate, generatedAt: options.generatedAt});
  if (options.out) await fs.promises.writeFile(options.out, markdown + '\n');
  else process.stdout.write(markdown + '\n');
  if (options.json) {
    const slim = results.map(({diagnostics, trace, ... rest}) => rest);
    await fs.promises.writeFile(options.json, JSON.stringify({generatedAt: new Date().toISOString(), results: slim}, null, 2) + '\n');
  }
  if (options.traceDir) {
    await fs.promises.mkdir(options.traceDir, {recursive: true});
    for (const result of results) {
      const name = path.basename(result.label, path.extname(result.label)) + '.trace.luau';
      await fs.promises.writeFile(path.join(options.traceDir, name), result.trace + '\n');
    }
  }
  process.stdout.write(`\nتم تسجيل ${results.length} ملفًا.\n`);
  return 0;
}

if (require.main === module) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }).catch((error) => {
    process.stderr.write(String(error && error.stack ? error.stack : error) + '\n');
    process.exitCode = 1;
  });
}

module.exports = {logSource, logFile, renderMarkdown, versionOf, main};
