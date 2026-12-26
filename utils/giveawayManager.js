const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { storage } = require('./storage');
const { createEmbed, COLORS } = require('./embeds');
const { sendLog } = require('./logger');

const MAX_TIMEOUT_MS = 2_000_000_000; // ~23 days (safely under 32-bit signed int limit)
const activeTimers = new Map();

/**
 * Picks up to `winnerCount` unique winners from an array of user IDs.
 * @param {string[]} entrants
 * @param {number} winnerCount
 * @param {string[]} [excludeIds]
 * @returns {string[]}
 */
function pickWinners(entrants, winnerCount, excludeIds = []) {
  const pool = [...new Set(entrants)].filter((id) => !excludeIds.includes(id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.max(1, winnerCount));
}

/**
 * Builds the live giveaway embed and entry button row.
 * @param {object} giveaway
 * @returns {{ embed: import('discord.js').EmbedBuilder, components: ActionRowBuilder[] }}
 */
function buildGiveawayMessage(giveaway) {
  const endUnix = Math.floor(giveaway.endTime / 1000);
  const entrantCount = giveaway.entrants?.length || 0;

  if (giveaway.ended) {
    const winnerText =
      giveaway.winners && giveaway.winners.length > 0
        ? giveaway.winners.map((id) => `<@${id}>`).join(', ')
        : 'No valid entries.';

    const embed = createEmbed({
      title: `🎉 GIVEAWAY ENDED: ${giveaway.prize}`,
      description: [
        `**Winners:** ${winnerText}`,
        `**Hosted by:** <@${giveaway.hostId}>`,
        `**Total Entries:** ${entrantCount}`,
        `**Ended:** <t:${endUnix}:R>`,
      ].join('\n'),
      color: COLORS.SUCCESS,
      footer: `Giveaway ID: ${giveaway.messageId}`,
    });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`giveaway_enter:${giveaway.messageId}`)
        .setLabel(`Ended (${entrantCount} entries)`)
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(true)
    );

    return { embed, components: [row] };
  }

  const embed = createEmbed({
    title: `🎉 GIVEAWAY: ${giveaway.prize}`,
    description: [
      `Click **Enter Giveaway** below to join!`,
      `**Winners:** ${giveaway.winnerCount}`,
      `**Ends:** <t:${endUnix}:R> (<t:${endUnix}:f>)`,
      `**Hosted by:** <@${giveaway.hostId}>`,
      `**Entries:** ${entrantCount}`,
    ].join('\n'),
    color: COLORS.PRIMARY,
    footer: `Giveaway ID: ${giveaway.messageId || 'Pending'}`,
  });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`giveaway_enter:${giveaway.messageId || 'pending'}`)
      .setLabel(`🎉 Enter Giveaway (${entrantCount})`)
      .setStyle(ButtonStyle.Success)
  );

  return { embed, components: [row] };
}

/**
 * Finalizes a giveaway, announces winners, and updates its message.
 * @param {import('discord.js').Client} client
 * @param {string} guildId
 * @param {string} messageId
 */
async function finishGiveaway(client, guildId, messageId) {
  if (activeTimers.has(messageId)) {
    clearTimeout(activeTimers.get(messageId));
    activeTimers.delete(messageId);
  }

  const config = storage.getGuildConfig(guildId);
  const giveaway = config.giveaways[messageId];
  if (!giveaway || giveaway.ended) return;

  const winners = pickWinners(giveaway.entrants || [], giveaway.winnerCount);
  let updatedGiveaway;

  storage.updateGuildConfig(guildId, (cfg) => {
    const g = cfg.giveaways[messageId];
    if (!g) return;
    g.ended = true;
    g.winners = winners;
    updatedGiveaway = g;
  });

  const guild = client.guilds.cache.get(guildId) || (await client.guilds.fetch(guildId).catch(() => null));
  if (!guild) return;

  const channel =
    guild.channels.cache.get(giveaway.channelId) ||
    (await guild.channels.fetch(giveaway.channelId).catch(() => null));

  if (channel && channel.isTextBased()) {
    const msg = await channel.messages.fetch(messageId).catch(() => null);
    if (msg && updatedGiveaway) {
      const { embed, components } = buildGiveawayMessage(updatedGiveaway);
      await msg.edit({ embeds: [embed], components }).catch(() => null);
    }

    if (winners.length > 0) {
      await channel.send(
        `🎉 Congratulations ${winners.map((id) => `<@${id}>`).join(', ')}! You won **${giveaway.prize}**!\n` +
          `Open a **Giveaway Claim** ticket to claim your prize.`
      );
    } else {
      await channel.send(`😔 Giveaway for **${giveaway.prize}** ended with no valid entries.`);
    }
  }

  await sendLog(guild, {
    title: '🎉 Giveaway Ended',
    description: `Prize: **${giveaway.prize}**`,
    fields: [
      { name: 'Winners', value: winners.length ? winners.map((id) => `<@${id}>`).join(', ') : 'None', inline: false },
      { name: 'Message ID', value: `\`${messageId}\``, inline: true },
    ],
    color: COLORS.SUCCESS,
  });
}

/**
 * Schedules a giveaway timer safely (handling >24-day durations via chunking).
 * @param {import('discord.js').Client} client
 * @param {string} guildId
 * @param {object} giveaway
 */
function scheduleGiveaway(client, guildId, giveaway) {
  if (!giveaway || giveaway.ended) return;
  if (activeTimers.has(giveaway.messageId)) {
    clearTimeout(activeTimers.get(giveaway.messageId));
  }

  const remaining = giveaway.endTime - Date.now();
  if (remaining <= 0) {
    finishGiveaway(client, guildId, giveaway.messageId).catch((err) =>
      console.error('[Giveaway] Error finishing giveaway:', err)
    );
    return;
  }

  const delay = Math.min(remaining, MAX_TIMEOUT_MS);
  const timer = setTimeout(() => {
    if (remaining > MAX_TIMEOUT_MS) {
      scheduleGiveaway(client, guildId, giveaway);
    } else {
      finishGiveaway(client, guildId, giveaway.messageId).catch((err) =>
        console.error('[Giveaway] Error finishing giveaway:', err)
      );
    }
  }, delay);

  if (timer.unref) timer.unref();
  activeTimers.set(giveaway.messageId, timer);
}

/**
 * Resumes all active giveaways across all guilds after a bot restart.
 * @param {import('discord.js').Client} client
 */
function resumeGiveaways(client) {
  for (const guildId of storage.listGuildIds()) {
    const config = storage.getGuildConfig(guildId);
    for (const giveaway of Object.values(config.giveaways || {})) {
      if (!giveaway.ended) {
        scheduleGiveaway(client, guildId, giveaway);
      }
    }
  }
}

module.exports = {
  pickWinners,
  buildGiveawayMessage,
  finishGiveaway,
  scheduleGiveaway,
  resumeGiveaways,
};
