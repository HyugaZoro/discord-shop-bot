const { storage, generateId } = require('../../utils/storage');
const { successEmbed, errorEmbed, createEmbed, COLORS } = require('../../utils/embeds');
const { validateModTarget } = require('../../utils/modHelper');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'warn',
  category: 'Moderation',
  permission: 'staff',
  description: 'Records a warning against a member.',
  usage: '?warn @user <reason>',
  async execute(message, args) {
    const target = await validateModTarget(message, args[0]);
    if (!target) return;

    const reason = args.slice(1).join(' ').trim();
    if (!reason) {
      return message.channel.send({ embeds: [errorEmbed('Missing Reason', 'Usage: `?warn @user <reason>`')] });
    }

    const warningId = generateId('WRN');
    let totalWarnings = 0;

    storage.updateGuildConfig(message.guild.id, (cfg) => {
      if (!Array.isArray(cfg.warnings[target.id])) {
        cfg.warnings[target.id] = [];
      }
      cfg.warnings[target.id].push({
        id: warningId,
        reason,
        moderatorId: message.author.id,
        timestamp: Date.now(),
      });
      totalWarnings = cfg.warnings[target.id].length;
    });

    await target
      .send({
        embeds: [
          createEmbed({
            title: `⚠️ You Were Warned in ${message.guild.name}`,
            description: `**Reason:** ${reason}\n**Warning ID:** \`${warningId}\`\n**Total Warnings:** ${totalWarnings}`,
            color: COLORS.WARNING,
          }),
        ],
      })
      .catch(() => null);

    await message.channel.send({
      embeds: [
        successEmbed(
          'Member Warned',
          `<@${target.id}> has been warned.\n**Reason:** ${reason}\n**Total Warnings:** ${totalWarnings} (\`${warningId}\`)`
        ),
      ],
    });

    await sendLog(message.guild, {
      title: '⚠️ Member Warned',
      fields: [
        { name: 'User', value: `<@${target.id}> (${target.user.tag})`, inline: true },
        { name: 'Moderator', value: `<@${message.author.id}>`, inline: true },
        { name: 'Total Warnings', value: String(totalWarnings), inline: true },
        { name: 'Reason', value: reason, inline: false },
      ],
      color: COLORS.WARNING,
    });
  },
};
