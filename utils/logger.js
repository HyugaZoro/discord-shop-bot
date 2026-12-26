const { storage } = require('./storage');
const { createEmbed, COLORS } = require('./embeds');

/**
 * Sends a structured audit log embed (and optional attachments) to the configured logs channel.
 * Silently no-ops if no logs channel is configured or reachable.
 * @param {import('discord.js').Guild} guild
 * @param {object} options
 */
async function sendLog(guild, { title, description, fields, color = COLORS.INFO, files, channelIdOverride } = {}) {
  if (!guild) return;
  const config = storage.getGuildConfig(guild.id);
  const targetChannelId = channelIdOverride || config.setup.logsChannelId;
  if (!targetChannelId) return;

  try {
    const channel = guild.channels.cache.get(targetChannelId) || (await guild.channels.fetch(targetChannelId).catch(() => null));
    if (!channel || !channel.isTextBased()) return;

    const embed = createEmbed({
      title,
      description,
      color,
      fields,
      footer: `${guild.name} • Audit Log`,
    });

    const payload = { embeds: [embed] };
    if (Array.isArray(files) && files.length > 0) {
      payload.files = files;
    }

    await channel.send(payload);
  } catch (err) {
    console.error(`[Logger] Failed to write log in guild ${guild.id}:`, err.message);
  }
}

module.exports = {
  sendLog,
};
