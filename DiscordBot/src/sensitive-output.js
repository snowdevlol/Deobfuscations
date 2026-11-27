'use strict';
// Last-resort exact-match tripwire, not a substitute for OS isolation. Do not
// disclose the matched key/value in logs or errors. Refuse output rather than
// silently changing the observed program or returning malformed JSON.
function containsConfiguredSecret(text, env=process.env) {
  if (typeof text !== 'string') return false;
  for (const [name, value] of Object.entries(env)) {
    if (!/(?:^|_)(?:TOKEN|SECRET|PASSWORD|PASSWD|API_KEY|PRIVATE_KEY|CREDENTIALS)(?:$|_)/i.test(name)) continue;
    if (typeof value !== 'string' || value.length < 12 || value.length > 16384) continue;
    const bytes=Buffer.from(value,'utf8');
    const variants=[value,bytes.toString('base64'),bytes.toString('base64url'),bytes.toString('hex')];
    if (variants.some(candidate=>text.includes(candidate))) return true;
  }
  return false;
}
function rejectSensitiveOutput(text, env) {
  if (containsConfiguredSecret(text, env)) throw Object.assign(new Error('Output withheld by the configured-secret safety check.'), {code:'DUMPER_SENSITIVE_OUTPUT'});
}
module.exports={containsConfiguredSecret,rejectSensitiveOutput};
