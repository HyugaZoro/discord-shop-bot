const { PermissionFlagsBits } = require('discord.js');
const { successEmbed, errorEmbed, createEmbed, COLORS } = require('../../utils/embeds');
const { validateModTarget } = require('../../utils/modHelper');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'kick',
  category: 'Moderation',
  permission: 'staff',
  description: 'Kicks a member from the server (they can rejoin with an invite).',
  usage: '?kick @user [reason]',
  async execute(message, args) {
    if (!message.guild.members.me?.permissions.has(PermissionFlagsBits.KickMembers)) {
      return message.channel.send({ embeds: [errorEmbed('Missing Permission', 'I need the **Kick Members** permission.')] });
    }

    const target = await validateModTarget(message, args[0]);
    if (!target) return;

    const reason = args.slice(1).join(' ').trim() || 'No reason provided';

    await target
      .send({
        embeds: [
          createEmbed({
            title: `👢 You Were Kicked from ${message.guild.name}`,
            description: `**Reason:** ${reason}`,
            color: COLORS.ERROR,
          }),
        ],
      })
      .catch(() => null);

    try {
      await target.kick(`${reason} — by ${message.author.tag}`);
    } catch (err) {
      return message.channel.send({ embeds: [errorEmbed('Kick Failed', err.message)] });
    }

    await message.channel.send({
      embeds: [successEmbed('Member Kicked', `**${target.user.tag}** has been kicked.\n**Reason:** ${reason}`)],
    });

    await sendLog(message.guild, {
      title: '👢 Member Kicked',
      fields: [
        { name: 'User', value: `${target.user.tag} (${target.id})`, inline: true },
        { name: 'Moderator', value: `<@${message.author.id}>`, inline: true },
        { name: 'Reason', value: reason, inline: false },
      ],
      color: COLORS.ERROR,
    });
  },
};
