/**
 * Extracts a Discord snowflake ID from a mention (<@123>, <#123>, <@&123>) or raw ID.
 * @param {string} raw
 * @returns {string | null}
 */
function extractId(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.trim().match(/^(?:<[@#][!&]?)?(\d{17,21})>?$/);
  return match ? match[1] : null;
}

/**
 * Resolves a GuildMember from an argument (mention, ID, or username).
 * @param {import('discord.js').Guild} guild
 * @param {string} input
 * @returns {Promise<import('discord.js').GuildMember | null>}
 */
async function resolveMember(guild, input) {
  if (!guild || !input) return null;
  const id = extractId(input);
  if (id) {
    return guild.members.cache.get(id) || (await guild.members.fetch(id).catch(() => null));
  }
  const lower = input.trim().toLowerCase();
  const cached = guild.members.cache.find(
    (m) => m.user.username.toLowerCase() === lower || m.displayName.toLowerCase() === lower
  );
  if (cached) return cached;

  const searched = await guild.members.search({ query: input.trim(), limit: 1 }).catch(() => null);
  return searched?.first() || null;
}

/**
 * Resolves a GuildChannel from a mention, ID, or exact/partial name.
 * @param {import('discord.js').Guild} guild
 * @param {string} input
 * @param {number[]} [allowedTypes]
 * @returns {Promise<import('discord.js').GuildBasedChannel | null>}
 */
async function resolveChannel(guild, input, allowedTypes) {
  if (!guild || !input) return null;
  const id = extractId(input);
  let channel = null;

  if (id) {
    channel = guild.channels.cache.get(id) || (await guild.channels.fetch(id).catch(() => null));
  } else {
    const clean = input.trim().replace(/^#/, '').toLowerCase();
    channel = guild.channels.cache.find((c) => c.name.toLowerCase() === clean) || null;
  }

  if (!channel) return null;
  if (Array.isArray(allowedTypes) && !allowedTypes.includes(channel.type)) return null;
  return channel;
}

/**
 * Resolves a Role from a mention, ID, or exact name.
 * @param {import('discord.js').Guild} guild
 * @param {string} input
 * @returns {import('discord.js').Role | null}
 */
function resolveRole(guild, input) {
  if (!guild || !input) return null;
  const id = extractId(input);
  if (id) {
    return guild.roles.cache.get(id) || null;
  }
  const clean = input.trim().replace(/^@/, '').toLowerCase();
  return guild.roles.cache.find((r) => r.name.toLowerCase() === clean) || null;
}

/**
 * Prompts a user in-channel for a single reply with a timeout.
 * Returns null if cancelled or timed out.
 * @param {import('discord.js').TextChannel} channel
 * @param {string} userId
 * @param {string} promptText
 * @param {number} [timeoutMs=60000]
 * @returns {Promise<import('discord.js').Message | null>}
 */
async function askUserMessage(channel, userId, promptText, timeoutMs = 60000) {
  await channel.send(promptText);
  const collected = await channel
    .awaitMessages({
      filter: (m) => m.author.id === userId,
      max: 1,
      time: timeoutMs,
      errors: ['time'],
    })
    .catch(() => null);

  if (!collected || collected.size === 0) return null;
  const reply = collected.first();
  if (reply.content.trim().toLowerCase() === 'cancel') {
    await channel.send('Setup cancelled.');
    return null;
  }
  return reply;
}

module.exports = {
  extractId,
  resolveMember,
  resolveChannel,
  resolveRole,
  askUserMessage,
};
