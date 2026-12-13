'use strict';

// Detection is advisory and never substitutes the chosen engine for evidence.
const { escapeMarkdown } = require('discord.js');
const safe = value => escapeMarkdown(String(value || '').replace(/[\r\n\u0000-\u001f]/g, ' ').slice(0, 80));
function detectionText(report) {
  if (report?.status === 'luau-bytecode') return 'Not applicable (Luau bytecode input).';
  if (report?.status === 'not-applicable') return 'Not applicable (Lua bytecode input).';
  if (report?.status === 'unavailable') return 'Unavailable; no identification was made.';
  if (report?.status === 'unknown') return 'Unknown; insufficient evidence.';
  const candidates = Array.isArray(report?.candidates) ? report.candidates : [];
  const list = candidates.slice(0, 3).filter(c => typeof c.family === 'string' && c.family.trim())
    .map(c => `${safe(c.family)} (${['low', 'medium', 'high'].includes(c.confidence) ? c.confidence : 'unknown'} confidence)`);
  if (report?.status === 'identified' && candidates.length === 1 && list.length === 1) return `Possible ${list[0]}; heuristic only.`;
  if (report?.status === 'conflict' && list.length) return `Conflicting evidence: ${list.join(', ')}${candidates.length > 3 ? ', …' : ''}; no single family selected.`;
  return 'Unavailable; no identification was made.';
}
function assessment({ toolKey, result, toolResult, autoLuac }) {
  if (autoLuac === 'retained') return 'Original bytecode retained; decompilation failed.';
  if (toolKey === 'dump' && toolResult?.recoveredFrom === 'static-vm-candidate') return 'Conditional static VM candidate after runtime timeout; not an observed trace or verified source.';
  if (toolKey === 'dump') return 'Runtime-derived output; not verified original source, completeness unknown.';
  if (toolKey === 'goofyenv') return 'Partial simulated environment trace; not recovered source or a decompiled program.';
  if (result.inspectionOnly) return 'Inspection output only; not recovered source.';
  if (result.partialAnalysis) return 'Partial analysis or candidate; not a complete recovery.';
  if (toolKey === 'decomplier' && ['input-unprocessed', 'source-unprocessed', 'formatted-fallback', 'candidate-fallback'].includes(toolResult?.mode)) return 'Earlier output retained; processing was incomplete or unavailable.';
  if (toolKey === 'format') return 'Formatted source; deobfuscation was not attempted.';
  if (toolKey === 'rename') return 'Renamed/formatted source; recovery is not established.';
  return 'Output produced; completeness is unknown.';
}
function buildResultReport({ detection, toolLabel, toolKey, result, toolResult, autoLuac, inputBytes, outputBytes }) {
  const engine = safe(toolLabel || toolKey || 'Unknown');
  return [
    '## Result report',
    `**Detection:** ${detectionText(detection)}`,
    `**Tool:** ${engine}${autoLuac === 'decompiled' ? ' → unluac' : ''}`,
    `**Result:** ${assessment({toolKey, result, toolResult, autoLuac})}`,
    // Names the payload builds at run time are decoded from its byte arrays.
    // They are listed only when the decode succeeded for every lookup, so a
    // partial guess never reaches the card.
    ...(toolKey === 'dump' && Number.isSafeInteger(toolResult?.globalLookups?.count) && toolResult.globalLookups.count > 0
      ? [`**Global names:** ${toolResult.globalLookups.count} recovered from the payload's byte arrays${Array.isArray(toolResult.globalLookups.names) && toolResult.globalLookups.names.length
        ? ` (${toolResult.globalLookups.names.slice(0, 12).map(safe).join(', ')}${toolResult.globalLookups.count > 12 ? ', …' : ''})` : ''}.`]
      : []),
    // The anti-tamper layer is part of the dump, so it is reported with it. The
    // wording distinguishes "called and returned" from "found but not completed",
    // because both happen and they mean different things.
    ...(toolKey === 'dump' && toolResult?.antiTamper?.found === true
      ? [`**Anti-tamper:** ${safe(toolResult.antiTamper.name)} guard ${toolResult.antiTamper.completed === true
        ? `was called in the sandbox and returned (${Number.isSafeInteger(toolResult.antiTamper.observed) ? toolResult.antiTamper.observed : 0} observations)`
        : 'was extracted, but the sandbox could not complete the call'}.`]
      : []),
    ...(Number.isSafeInteger(inputBytes) && inputBytes > 0 && Number.isSafeInteger(outputBytes) && outputBytes >= 0
      ? [`**Size:** ${inputBytes} bytes input → ${outputBytes} bytes primary attachment (${((outputBytes - inputBytes) * 100 / inputBytes).toFixed(1)}% change). Size does not indicate recovery success.`] : []),
    '**Warning:** Output and behavior are unverified; syntax checks do not prove equivalence. Do not run untrusted output.',
  ].join('\n');
}
module.exports = { detectionText, assessment, buildResultReport };
