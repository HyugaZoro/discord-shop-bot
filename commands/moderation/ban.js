const { PermissionFlagsBits } = require('discord.js');
const { successEmbed, errorEmbed, createEmbed, COLORS } = require('../../utils/embeds');
const { validateModTarget } = require('../../utils/modHelper');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'ban',
  category: 'Moderation',
  permission: 'staff',
  description: 'Permanently bans a member from the server.',
  usage: '?ban @user [reason]',
  async execute(message, args) {
    if (!message.guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)) {
      return message.channel.send({ embeds: [errorEmbed('Missing Permission', 'I need the **Ban Members** permission.')] });
    }

    const target = await validateModTarget(message, args[0]);
    if (!target) return;

    const reason = args.slice(1).join(' ').trim() || 'No reason provided';

    await target
      .send({
        embeds: [
          createEmbed({
            title: `🔨 You Were Banned from ${message.guild.name}`,
            description: `**Reason:** ${reason}`,
            color: COLORS.ERROR,
          }),
        ],
      })
      .catch(() => null);

    try {
      await target.ban({ reason: `${reason} — by ${message.author.tag}` });
    } catch (err) {
      return message.channel.send({ embeds: [errorEmbed('Ban Failed', err.message)] });
    }

    await message.channel.send({
      embeds: [successEmbed('Member Banned', `**${target.user.tag}** has been permanently banned.\n**Reason:** ${reason}`)],
    });

    await sendLog(message.guild, {
      title: '🔨 Member Banned',
      fields: [
        { name: 'User', value: `${target.user.tag} (${target.id})`, inline: true },
        { name: 'Moderator', value: `<@${message.author.id}>`, inline: true },
        { name: 'Reason', value: reason, inline: false },
      ],
      color: COLORS.ERROR,
    });
  },
};
