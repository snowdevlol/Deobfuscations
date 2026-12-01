'use strict';

/**
 * Credential shapes: finding them in a submission, and taking them out of what
 * the bot hands back.
 *
 * Two different jobs, one list of shapes, because a second list would drift.
 *
 * - `hostile-source.js` asks whether a submitted file *carries* one, and a file
 *   that does is hostile: it is quarantined, the operators are told, and the job
 *   stops before an engine can answer. A token grabber or a token checker is a
 *   script whose whole purpose is that credential, and running it to completion
 *   is handing back the thing it came for.
 * - The environment logger asks the opposite question on the way out: its trace
 *   records what the script printed and the source it passed to `loadstring`, so
 *   a token that fell out of a decoded payload would be delivered as text. Those
 *   are replaced before the file is written.
 *
 * The bot's own configured token is handled elsewhere and more strictly
 * (`sensitive-output.js` withholds the whole result instead of masking a match):
 * an exact match there means the host's environment reached the output, and
 * masking it would hide that. This module never sees a configured value, which
 * is why its patterns have to be shapes rather than literals.
 *
 * Nothing here reads, validates or uses a credential: a pattern match is a
 * string comparison, and the evidence handed to a report names a line number,
 * never the match.
 */

/**
 * Shape, then name. Ordered so a whole webhook URL wins over the token inside
 * it: the URL is the credential there, and it should be replaced as one piece.
 */
const CREDENTIAL_PATTERNS = [
  {
    name: 'discord webhook',
    re: /https?:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d{17,20}\/[\w-]{30,}/g,
  },
  { name: 'discord token', re: /\b[MNO][A-Za-z\d]{23,27}\.[\w-]{6,7}\.[\w-]{27,40}\b/g },
  { name: 'mfa token', re: /\bmfa\.[\w-]{80,90}\b/g },
  { name: 'bearer token', re: /\bBearer\s+[\w-]{20,}\.[\w-]{4,}\.[\w-]{10,}/g },
  { name: 'bot token', re: /\bBot\s+[\w-]{20,}\.[\w-]{4,}\.[\w-]{10,}/g },
];

/**
 * Shapes that only exist to harvest or to validate a token: the endpoint a
 * checker posts a candidate to, the header it travels in, the table a grabber
 * keeps its hits in, and the names such a script gives itself. These are found
 * in *code*, so they identify the script rather than the secret — which is why
 * they are separate from the credential shapes above.
 */
const GRABBER_NAME = /\btoken[\s_-]?(?:checker|check|validator|valid|grabber|stealer)\b/i;
const GRABBER_ENDPOINT = /discord(?:app)?\.com\/api\/(?:v\d+\/)?users\/@me/i;
const GRABBER_HEADER = /\bAuthorization\b\s*[=:]/i;
const GRABBER_STORE = /\b(?:tokens?|hits?)\s*=\s*\{[^}]*\b(?:token|mfa)\b/i;

/** The replacement used wherever a credential is not delivered. */
const REMOVED = '[credential removed]';

/** `text` with every credential shape replaced. Idempotent by construction. */
function scrubCredentials(text) {
  if (typeof text !== 'string' || !text) return text;
  let out = text;
  for (const { re } of CREDENTIAL_PATTERNS) out = out.replace(re, REMOVED);
  return out;
}

/** True when `text` carries a credential shape. */
function hasCredential(text) {
  if (typeof text !== 'string' || !text) return false;
  return CREDENTIAL_PATTERNS.some(({ re }) => new RegExp(re.source, re.flags.replace('g', '')).test(text));
}

/** True when `text` reads like a token grabber or checker rather than a script. */
function looksLikeGrabber(text) {
  if (typeof text !== 'string' || !text) return false;
  if (GRABBER_NAME.test(text)) return true;
  // An endpoint or a header on its own is ordinary HTTP code; the two together,
  // or an endpoint next to a table of hits, is a script that validates tokens.
  return GRABBER_ENDPOINT.test(text) && (GRABBER_HEADER.test(text) || GRABBER_STORE.test(text));
}

/**
 * `{ line, name }` for each credential in `text`, in source order — enough for a
 * report to point at the line without reproducing the match.
 */
function credentialLines(text) {
  if (typeof text !== 'string' || !text) return [];
  const found = [];
  for (const { name, re } of CREDENTIAL_PATTERNS) {
    for (const hit of text.matchAll(new RegExp(re.source, re.flags))) {
      const line = text.slice(0, hit.index).split('\n').length;
      found.push({ line, name });
    }
  }
  return found.sort((a, b) => a.line - b.line);
}

module.exports = {
  CREDENTIAL_PATTERNS,
  GRABBER_NAME,
  GRABBER_ENDPOINT,
  GRABBER_HEADER,
  GRABBER_STORE,
  REMOVED,
  scrubCredentials,
  hasCredential,
  looksLikeGrabber,
  credentialLines,
};
