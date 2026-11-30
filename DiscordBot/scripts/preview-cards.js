'use strict';

// Render every card the bot sends into one static page, from the real builders.
//
// The point is to look at the *set*: a result, an error, a detection report, a
// help page and a moderation notice should read as one family. Nothing here
// contacts Discord; the HTML is a plain reading of the payloads the bot would
// send.
//
//   node scripts/preview-cards.js            # writes docs/cards.html
//   node scripts/preview-cards.js --check    # exits 1 if a card breaks the shell

const fs = require('node:fs');
const path = require('node:path');

const { t } = require('../src/i18n');
const {
  buildProcessingContainer,
  buildResultContainer,
  buildErrorContainer,
  buildDetectionContainer,
  buildHelpContainer,
  buildSupportContainer,
  buildPingContainer,
  buildStatusContainer,
  buildEmojiContainer,
  buildObfuscatorSelectionContainer,
  buildMethodContainer,
  buildDumperContainer,
} = require('../src/components');
const { buildCaseCard } = require('../src/case-card');
const { setCardBrand } = require('../src/card');

setCardBrand('Lunaris');

const AT = Date.UTC(2026, 10, 29, 1, 45);

const entries = [
  {
    label: '.ping',
    container: buildPingContainer({
      gateway: 37, roundTrip: 41, uptimeMs: 2 * 3600 * 1000,
      queue: { running: false, waiting: 0, maxWaiting: 4 }, cooldownMs: 120000,
    }, 'en', t, (ms) => `${Math.round(ms / 60000)}m`)[0],
  },
  {
    label: '.status',
    container: buildStatusContainer({
      counts: { working: 14, partial: 6, development: 3 },
      sections: [{ title: 'Bytecode', entries: [{ command: '.luac', state: 'working' }, { command: '.lph', missing: 'luraph-dumper' }] }],
    }, 'en', t)[0],
  },
  {
    label: 'a result',
    container: buildResultContainer({
      success: true, engine: 'clyde', originalFilename: 'script.lua', outputFilename: 'script.deobfuscated.lua',
      durationMs: 842, syntax: 'luau', note: 'Cleaned output; control flow is not proven equivalent.',
    }, 'en', t)[0],
  },
  {
    label: 'a failure',
    container: buildErrorContainer('Clyde VM variant is not supported: maxcore alias discovery incomplete.', 'en', t)[0],
  },
  {
    label: '.detect',
    container: buildDetectionContainer({
      status: 'identified',
      candidates: [{ family: 'Hercules', confidence: 'medium', evidence: ['banner', 'shape'] }],
    }, 'en', t, { token: 'demo' })[0],
  },
  {
    label: 'engine picker (.deobf)',
    container: buildObfuscatorSelectionContainer({
      status: 'identified',
      candidates: [{ family: 'MoonVeil', confidence: 'high', evidence: ['banner'] }],
    }, 'en', t, 'demo', 'mnv')[0],
  },
  {
    label: 'step 2 — Select Method',
    container: buildMethodContainer({ lang: 'en', t, token: 'demo', engineKey: 'mnv', family: 'MoonVeil' })[0],
  },
  {
    label: 'step 3 — Select Dumper',
    container: buildDumperContainer({ lang: 'en', t, token: 'demo', engineKey: 'mnv' })[0],
  },
  {
    label: '.help (page 1)',
    container: buildHelpContainer('en', t, 0)[0],
  },
  {
    label: '.support',
    container: buildSupportContainer('en', t)[0],
  },
  {
    label: '.emojis list',
    container: buildEmojiContainer({ action: 'list', scope: 'server', emojis: [{ name: 'check' }, { name: 'cross' }] }, 'en', t)[0],
  },
  {
    label: 'processing',
    container: buildProcessingContainer('Clyde', 'script.lua', 'en', t)[0],
  },
  {
    label: 'guard: staff log',
    container: buildCaseCard({
      title: 'User Banned', tone: 'fail',
      user: { name: 'bozinga.', id: '1193246278507839592' },
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      caseId: 'B-4cd0acfb2b7f', moderator: 'Lunaris', date: AT,
      reason: { title: 'Reason', body: 'command flooding' },
      note: { title: 'Note', body: 'Strike 3 of 3.\nCommand access blocked permanently until `.guard reset`.' },
      id: '1193246278507839592',
    })[0],
  },
];

// ---------- shell check ----------
/** Every text display in reading order, including ones inside a section. */
function allTexts(json) {
  const out = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 10) out.push(node);
    for (const child of node.components || []) walk(child);
  };
  for (const component of json.components) walk(component);
  return out;
}

function shellProblems(container) {
  const json = container.toJSON();
  const problems = [];
  const texts = allTexts(json);
  if (json.type !== 17) problems.push('not a container');
  if (!texts.length || !texts[0].content.startsWith('## ')) problems.push('no heading');
  const last = json.components.at(-1);
  if (!last || last.type !== 10 || !String(last.content).startsWith('-# ')) problems.push('no brand line');
  if (!json.components.some((component) => component.type === 14 && component.divider)) problems.push('no divider');
  return problems;
}

// ---------- markdown → HTML ----------
const escapeHtml = (value) => String(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

function inline(text) {
  // Order matters: code first so its content is not re-read as bold or a link.
  return text
    .replace(/`([^`]+)`/g, (_, code) => `<code>${code}</code>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<u>$1</u>')
    .replace(/&lt;t:(\d+):F&gt;/g, '<span class="time">in the future</span>');
}

function renderText(content) {
  const lines = String(content).split('\n');
  const out = [];
  let quoting = false;
  const closeQuote = () => { if (quoting) { out.push('</blockquote>'); quoting = false; } };
  for (const line of lines) {
    if (line.startsWith('## ')) { closeQuote(); out.push(`<h2>${inline(escapeHtml(line.slice(3)))}</h2>`); continue; }
    if (line.startsWith('### ')) { closeQuote(); out.push(`<h3>${inline(escapeHtml(line.slice(4)))}</h3>`); continue; }
    if (line.startsWith('-# ')) { closeQuote(); out.push(`<p class="small">${inline(escapeHtml(line.slice(3)))}</p>`); continue; }
    if (line.startsWith('> ')) {
      if (!quoting) { out.push('<blockquote>'); quoting = true; }
      out.push(inline(escapeHtml(line.slice(2))) || '&nbsp;');
      continue;
    }
    closeQuote();
    if (!line.trim()) { out.push('<div class="gap"></div>'); continue; }
    if (/^\*\*[^*]+\*\*$/.test(line.trim())) { out.push(`<p class="block-title">${inline(escapeHtml(line.trim()))}</p>`); continue; }
    out.push(`<p>${inline(escapeHtml(line))}</p>`);
  }
  closeQuote();
  return out.join('\n');
}

function renderCard(container) {
  const json = container.toJSON();
  const parts = [];
  for (const component of json.components) {
    if (component.type === 10) parts.push(renderText(component.content));
    else if (component.type === 9) {
      const url = component.accessory?.media?.url;
      const body = (component.components || []).map((child) => renderText(child.content || '')).join('');
      parts.push(`<div class="row">${url ? `<div class="avatar"><img src="${escapeHtml(url)}" alt=""></div>` : ''}<div class="body">${body}</div></div>`);
    } else if (component.type === 14) parts.push('<hr>');
    else if (component.type === 1) {
      parts.push(`<div class="buttons">${component.components.map((button) => {
        const kind = button.style === 1 ? ' primary' : button.style === 4 ? ' danger' : '';
        const off = button.disabled ? ' disabled' : '';
        return `<span class="button${kind}${off}">${escapeHtml(button.label)}</span>`;
      }).join('')}</div>`);
    } else if (component.type === 13) parts.push('<div class="file">attachment</div>');
  }
  return `<div class="card">${parts.join('\n')}</div>`;
}

const problems = entries.flatMap(({ label, container }) => shellProblems(container).map((problem) => `${label}: ${problem}`));
if (process.argv.includes('--check')) {
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log(`shell ok: ${entries.length} cards`);
  process.exit(0);
}

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cards — layout preview</title>
<style>
  :root { --bg:#313338; --container:#2b2d31; --border:#1f2124; --text:#dbdee1; --muted:#949ba4; --heading:#f2f3f5; --quote:#4e5058; --code:#1e1f22; }
  * { box-sizing: border-box; }
  body { margin:0; padding:32px 20px 64px; background:var(--bg); color:var(--text);
    font-family:"gg sans","Noto Sans","Helvetica Neue",Helvetica,Arial,sans-serif; font-size:16px; line-height:1.375; }
  header.page, .stack, footer.page { max-width:760px; margin:0 auto; }
  header.page h1 { font-size:22px; color:var(--heading); margin:0 0 6px; }
  header.page p { color:var(--muted); margin:0 0 26px; font-size:14px; }
  .group { margin-bottom:26px; }
  .label { font-size:12px; letter-spacing:.08em; text-transform:uppercase; color:var(--muted); font-weight:600; margin-bottom:6px; }
  .card { background:var(--container); border:1px solid var(--border); border-radius:8px; padding:14px 16px 12px; }
  h2 { margin:0 0 6px; font-size:20px; font-weight:700; color:var(--heading); }
  h3 { margin:12px 0 6px; font-size:16px; color:var(--heading); }
  p { margin:0 0 4px; }
  p.block-title { font-weight:700; color:var(--heading); margin-top:10px; }
  p.small { font-size:12px; color:var(--muted); }
  blockquote { margin:0 0 6px; padding:2px 0 2px 12px; border-left:4px solid var(--quote); white-space:pre-line; }
  hr { border:0; border-top:1px solid var(--border); margin:10px 0 8px; }
  code { background:var(--code); padding:1px 4px; border-radius:4px; font-family:Consolas,monospace; font-size:14px; }
  .row { display:flex; gap:16px; align-items:flex-start; }
  .row .body { flex:1; min-width:0; }
  .avatar img { width:76px; height:76px; border-radius:50%; display:block; }
  .buttons { display:flex; gap:8px; flex-wrap:wrap; margin:10px 0 4px; }
  .button { background:#4e5058; border-radius:4px; padding:6px 14px; font-size:14px; color:#fff; }
  .button.primary { background:#5865f2; }
  .button.danger { background:#da373c; }
  .button.disabled { opacity:.45; }
  .file { margin:8px 0; padding:8px; border:1px dashed var(--border); border-radius:6px; color:var(--muted); font-size:13px; }
  .gap { height:8px; }
  footer.page { color:var(--muted); font-size:13px; margin-top:30px; }
</style>
</head>
<body>
<header class="page">
  <h1>Every card, one layout</h1>
  <p>Generated by <code>scripts/preview-cards.js</code> from the real builders. Order is fixed: heading → facts → blocks → buttons/attachments → divider → bot name.</p>
</header>
<div class="stack">
${entries.map(({ label, container }) => `  <div class="group">\n    <div class="label">${escapeHtml(label)}</div>\n    ${renderCard(container)}\n  </div>`).join('\n')}
</div>
<footer class="page">
  Components V2 only: no embeds, no accent colours. ${problems.length ? `Shell problems: ${escapeHtml(problems.join('; '))}` : 'Every card passes the shell check.'}
</footer>
</body>
</html>
`;

const out = path.join(__dirname, '..', 'docs', 'cards.html');
fs.writeFileSync(out, html);
console.log(`wrote ${out}`);
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
}
