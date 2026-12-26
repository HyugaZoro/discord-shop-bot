const { PermissionFlagsBits } = require('discord.js');
const { successEmbed, errorEmbed, createEmbed, COLORS } = require('../../utils/embeds');
const { validateModTarget } = require('../../utils/modHelper');
const { parseDuration, formatDuration, MAX_DISCORD_TIMEOUT_MS } = require('../../utils/duration');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'mute',
  aliases: ['timeout'],
  category: 'Moderation',
  permission: 'staff',
  description: 'Times out a member for a specified duration (e.g. 10m, 2h, 1d).',
  usage: '?mute @user <time> [reason]',
  async execute(message, args) {
    if (!message.guild.members.me?.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      return message.channel.send({
        embeds: [errorEmbed('Missing Permission', 'I need the **Moderate Members** (Timeout) permission.')],
      });
    }

    const target = await validateModTarget(message, args[0]);
    if (!target) return;

    const durationMs = parseDuration(args[1]);
    if (!durationMs || durationMs > MAX_DISCORD_TIMEOUT_MS) {
      return message.channel.send({
        embeds: [errorEmbed('Invalid Duration', 'Provide a valid duration between `1s` and `28d` (e.g. `10m`, `2h`, `1d`).')],
      });
    }

    const reason = args.slice(2).join(' ').trim() || 'No reason provided';

    try {
      await target.timeout(durationMs, `${reason} — by ${message.author.tag}`);
    } catch (err) {
      return message.channel.send({ embeds: [errorEmbed('Timeout Failed', err.message)] });
    }

    const formatted = formatDuration(durationMs);

    await target
      .send({
        embeds: [
          createEmbed({
            title: `🔇 You Were Muted in ${message.guild.name}`,
            description: `**Duration:** ${formatted}\n**Reason:** ${reason}`,
            color: COLORS.WARNING,
          }),
        ],
      })
      .catch(() => null);

    await message.channel.send({
      embeds: [successEmbed('Member Muted', `<@${target.id}> has been timed out for **${formatted}**.\n**Reason:** ${reason}`)],
    });

    await sendLog(message.guild, {
      title: '🔇 Member Muted',
      fields: [
        { name: 'User', value: `<@${target.id}> (${target.user.tag})`, inline: true },
        { name: 'Moderator', value: `<@${message.author.id}>`, inline: true },
        { name: 'Duration', value: formatted, inline: true },
        { name: 'Reason', value: reason, inline: false },
      ],
      color: COLORS.WARNING,
    });
  },
};
