const { storage } = require('../../utils/storage');
const { errorEmbed, successEmbed, COLORS } = require('../../utils/embeds');
const { parseDuration } = require('../../utils/duration');
const { askUserMessage } = require('../../utils/parsers');
const { buildGiveawayMessage, scheduleGiveaway } = require('../../utils/giveawayManager');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'giveaway',
  aliases: ['gstart'],
  category: 'Community',
  permission: 'staff',
  description: 'Starts a giveaway with a prize, duration, and winner count.',
  usage: '?giveaway [duration] [winners] [prize]',
  async execute(message, args) {
    const guild = message.guild;
    const channel = message.channel;
    const userId = message.author.id;

    let durationMs = args[0] ? parseDuration(args[0]) : null;
    let winnerCount = args[1] ? parseInt(args[1], 10) : null;
    let prize = args.slice(2).join(' ').trim();

    if (!durationMs) {
      const durReply = await askUserMessage(
        channel,
        userId,
        '🎉 **Giveaway Setup (1/3)**: Enter the **duration** (e.g. `10m`, `2h`, `3d`):'
      );
      if (!durReply) return;
      durationMs = parseDuration(durReply.content);
      if (!durationMs) {
        return channel.send({ embeds: [errorEmbed('Invalid Duration', 'Try formats like `10m`, `2h`, or `3d`.')] });
      }
    }

    if (!Number.isInteger(winnerCount) || winnerCount < 1) {
      const winReply = await askUserMessage(
        channel,
        userId,
        '🏆 **Giveaway Setup (2/3)**: How many **winners**?'
      );
      if (!winReply) return;
      winnerCount = parseInt(winReply.content.trim(), 10);
      if (!Number.isInteger(winnerCount) || winnerCount < 1 || winnerCount > 25) {
        return channel.send({ embeds: [errorEmbed('Invalid Winner Count', 'Enter a whole number between 1 and 25.')] });
      }
    }

    if (!prize) {
      const prizeReply = await askUserMessage(
        channel,
        userId,
        '🎁 **Giveaway Setup (3/3)**: What is the **prize**?'
      );
      if (!prizeReply) return;
      prize = prizeReply.content.trim();
    }

    const endTime = Date.now() + durationMs;
    const draft = {
      messageId: 'pending',
      channelId: channel.id,
      prize,
      winnerCount,
      endTime,
      entrants: [],
      winners: [],
      ended: false,
      hostId: userId,
    };

    const { embed, components } = buildGiveawayMessage(draft);
    const posted = await channel.send({ embeds: [embed], components });

    const saved = { ...draft, messageId: posted.id };
    const finalMsg = buildGiveawayMessage(saved);
    await posted.edit({ embeds: [finalMsg.embed], components: finalMsg.components });

    storage.updateGuildConfig(guild.id, (cfg) => {
      cfg.giveaways[posted.id] = saved;
    });

    scheduleGiveaway(message.client, guild.id, saved);

    await sendLog(guild, {
      title: '🎉 Giveaway Started',
      description: `**${prize}** (${winnerCount} winner(s)) started by <@${userId}> in <#${channel.id}>.`,
      fields: [{ name: 'Message ID', value: `\`${posted.id}\``, inline: true }],
      color: COLORS.PRIMARY,
    });
  },
};
