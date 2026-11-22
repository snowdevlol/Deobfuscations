'use strict';

const UPDATE_TOPIC = 'deobf-bot:deployment-updates:v1';
function deploymentRevision(env = process.env) {
  const release = env.BOT_RELEASE_ID;
  if (release && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(release)) return release;
  for (const sha of [env.RAILWAY_GIT_COMMIT_SHA, env.RENDER_GIT_COMMIT]) {
    if (/^[a-f0-9]{40}$/i.test(sha || '')) return sha.toLowerCase();
  }
  return null;
}
// Announce a deployment, not invented release notes. History checking survives
// process restarts without relying on ephemeral container disks. If history
// cannot be checked, fail closed rather than publishing repeated messages.
async function announceDeployment(client, guildId, env = process.env) {
  const revision = deploymentRevision(env);
  if (!revision || !client.user?.id) return { status: 'no-revision' };
  const guild = await client.guilds.fetch(guildId);
  const channels = await guild.channels.fetch();
  const candidates = [...channels.values()].filter(c => c && c.topic === UPDATE_TOPIC && c.isTextBased?.() && c.messages?.fetch);
  if (candidates.length !== 1) return { status: 'no-unique-channel' };
  const channel = candidates[0], marker = `[deobf-deployment:${revision}]`;
  const history = await channel.messages.fetch({ limit: 100 });
  if ([...history.values()].some(m => m.author?.id === client.user.id && m.content?.includes(marker))) return { status: 'already-posted' };
  await channel.send({ content: `📢 تم نشر تحديث للبوت.\nالإصدار: \`${revision}\`\n${marker}`, allowedMentions: { parse: [] } });
  return { status: 'posted' };
}
// Transient Discord failures should not require a full bot restart. Retries
// still check history before sending; stop() cancels any scheduled attempt.
function startDeploymentAnnouncements(client, guildId, { announce = announceDeployment,
  retryDelayMs = 30000, maxAttempts = 4, onError = () => {} } = {}) {
  let stopped = false, timer, attempts = 0;
  async function run() {
    if (stopped) return;
    attempts++;
    try { await announce(client, guildId); }
    catch (error) {
      onError(error);
      if (!stopped && attempts < maxAttempts) {
        timer = setTimeout(run, retryDelayMs * (2 ** (attempts - 1)));
        timer.unref?.();
      }
    }
  }
  void run();
  return () => { stopped = true; if (timer) clearTimeout(timer); };
}
module.exports = { UPDATE_TOPIC, deploymentRevision, announceDeployment, startDeploymentAnnouncements };
