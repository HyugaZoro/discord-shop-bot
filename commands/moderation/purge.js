const { PermissionFlagsBits } = require('discord.js');
const { successEmbed, errorEmbed, COLORS } = require('../../utils/embeds');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'purge',
  aliases: ['clear'],
  category: 'Moderation',
  permission: 'staff',
  description: 'Bulk deletes recent messages (1 to 100).',
  usage: '?purge <1-100>',
  async execute(message, args) {
    if (!message.guild.members.me?.permissions.has(PermissionFlagsBits.ManageMessages)) {
      return message.channel.send({
        embeds: [errorEmbed('Missing Permission', 'I need the **Manage Messages** permission.')],
      });
    }

    const amount = parseInt(args[0], 10);
    if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
      return message.channel.send({
        embeds: [errorEmbed('Invalid Number', 'Usage: `?purge <1-100>`')],
      });
    }

    await message.delete().catch(() => null);
    const deleted = await message.channel.bulkDelete(amount, true).catch(() => null);
    const count = deleted ? deleted.size : 0;

    const notice = await message.channel.send({
      embeds: [
        successEmbed(
          'Messages Purged',
          `Deleted **${count}** message(s). (Messages older than 14 days cannot be bulk deleted by Discord.)`
        ),
      ],
    });
    setTimeout(() => notice.delete().catch(() => null), 4000);

    await sendLog(message.guild, {
      title: '🧹 Messages Purged',
      description: `<@${message.author.id}> purged **${count}** message(s) in <#${message.channel.id}>.`,
      color: COLORS.INFO,
    });
  },
};
