'use strict';

// The workflow is dependency-injected so the eventual command must supply the
// existing bounded downloader, engine runner and Env logger; it never executes
// source or makes network calls itself.
const {extractPlacesBounded, extractPlaceIdsBounded, extractObservedUrlBounded} = require('./loader-analysis');
const MAX_SOURCE = 2 * 1024 * 1024;

function usableText(value) {
  return typeof value === 'string' && value.length > 0 && !value.includes('\0') && Buffer.byteLength(value) <= MAX_SOURCE;
}

// Only a single recognized family is eligible. A conflicting or weakly guessed
// detection is not evidence for trying arbitrary engines in sequence.
function supportedFamily(report) {
  if (report?.status !== 'identified' || !Array.isArray(report.candidates) || report.candidates.length !== 1) return null;
  const family = report.candidates[0]?.family;
  return ({'Luraph v14.7':'luraph', 'MoonSec V2':'moonsecv2', 'MoonSec V3':'moonsec'})[family] || null;
}

async function discoverLoader(source, deps) {
  if (!usableText(source)) throw new Error('Invalid loader source.');
  const analyze = deps.extract || extractPlacesBounded;
  let report;
  try { report = await deps.detect(source); } catch { report = null; }
  const engine = supportedFamily(report);
  let deobfuscated = false, observedSource = source;
  if (engine && deps.deobfuscate) {
    try {
      const result = await deps.deobfuscate(engine, source);
      // Partial/trace/wrapper output is not equivalent to recovered source.
      if (result?.kind === 'candidate' && usableText(result.source)) {
        deobfuscated = true;
        observedSource = result.source;
        const places = await analyze(result.source);
        if (places.length) return {places, stage:'deobfuscated', engine};
      }
    } catch { /* preserve the original and try the observation path */ }
  }
  // Plain source may already expose mappings; this is evidence, not proof that
  // a branch is reachable or the remote payload will be returned.
  try {
    const places = await analyze(source);
    if (places.length) return {places, stage:'static', engine};
  } catch { /* continue to a bounded observation when permitted */ }
  if (deps.observe) {
    try {
      const observed = await deps.observe(source);
      if (usableText(observed?.source)) {
        const places = await analyze(observed.source);
        if (places.length) return {places, stage:'observation', engine};
      }
    } catch { /* no observation: continue with bounded candidate IDs */ }
    // A comparison can supply an ID for a separate simulated run, but not a
    // URL. Only an observed HttpGet-to-loadstring flow can supply a candidate.
    try {
      const ids = await (deps.extractIds || extractPlaceIdsBounded)(observedSource);
      const places = [];
      for (const id of ids.slice(0,4)) {
        try {
          const observed = await deps.observe(observedSource, id);
          if (!usableText(observed?.source)) continue;
          const url = await (deps.observedUrl || extractObservedUrlBounded)(observed.source);
          if (url) places.push({placeId:id,url});
        } catch { /* a timed-out or unsupported place does not imply a URL */ }
      }
      if (places.length) return {places, stage:'simulated observation', engine};
    } catch { /* no usable IDs */ }
  }
  return {places:[], stage:'unavailable', engine, deobfuscated};
}

async function fetchSelected(place, deps) {
  if (!place || !/^[1-9]\d{0,15}$/.test(String(place.placeId)) || typeof place.url !== 'string')
    throw new Error('Invalid selection.');
  // The injected fetcher must apply HTTPS/SSRF/redirect/size limits at every
  // hop. No headers, tokens, HWIDs or spoofed Roblox identity are invented.
  const fetched = await deps.fetch(place.url);
  if (!Buffer.isBuffer(fetched?.buffer) || !fetched.buffer.length || fetched.buffer.length > MAX_SOURCE || fetched.buffer.includes(0))
    throw new Error('Selected URL did not return supported text.');
  const raw = fetched.buffer;
  let source;
  try { source = new TextDecoder('utf-8', {fatal:true}).decode(raw); } catch { throw new Error('Selected URL did not return UTF-8 text.'); }
  let report;
  try { report = await deps.detect(source); } catch { report = null; }
  const engine = supportedFamily(report);
  if (engine && deps.deobfuscate) {
    try {
      const result = await deps.deobfuscate(engine, source);
      if (result?.kind === 'candidate' && usableText(result.source))
        return {buffer:Buffer.from(result.source, 'utf8'), mode:'candidate', engine};
    } catch { /* raw bytes remain the only honest result */ }
  }
  return {buffer:raw, mode:'raw', engine};
}

module.exports = {discoverLoader, fetchSelected, supportedFamily};
