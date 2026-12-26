const { storage, generateId } = require('../../utils/storage');
const { createEmbed, errorEmbed, successEmbed, COLORS } = require('../../utils/embeds');
const { isClient } = require('../../utils/permissions');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'vouch',
  category: 'Community',
  permission: 'client',
  description: 'Lets Clients leave a 1-5 star review and comment.',
  usage: '?vouch <1-5> <comment>',
  async execute(message, args, { config }) {
    if (!config.setup.clientRoleId) {
      return message.channel.send({
        embeds: [errorEmbed('Client Role Not Set', 'An admin must configure the Client role via `?setserver` first.')],
      });
    }

    if (!isClient(message.member, config)) {
      return message.channel.send({
        embeds: [errorEmbed('Clients Only', `You must have the <@&${config.setup.clientRoleId}> role to submit a vouch.`)],
      });
    }

    const rating = parseInt(args[0], 10);
    const comment = args.slice(1).join(' ').trim();

    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !comment) {
      return message.channel.send({
        embeds: [errorEmbed('Invalid Usage', 'Usage: `?vouch <1-5> <comment>`\nExample: `?vouch 5 Super fast delivery!`')],
      });
    }

    const vouchId = generateId('VCH');
    const stars = '⭐'.repeat(rating) + '☆'.repeat(5 - rating);

    let totalVouches = 0;
    storage.updateGuildConfig(message.guild.id, (cfg) => {
      cfg.vouches.push({
        id: vouchId,
        userId: message.author.id,
        rating,
        comment,
        timestamp: Date.now(),
      });
      totalVouches = cfg.vouches.length;
    });

    const vouchEmbed = createEmbed({
      title: `⭐ New Shop Vouch #${totalVouches}`,
      description: `**Rating:** ${stars} (${rating}/5)\n**Review:** ${comment}`,
      color: COLORS.SUCCESS,
      thumbnail: message.author.displayAvatarURL({ size: 128 }),
      fields: [{ name: 'Client', value: `<@${message.author.id}>`, inline: true }],
      footer: `Vouch ID: ${vouchId}`,
    });

    const targetChannel =
      (config.setup.vouchChannelId && message.guild.channels.cache.get(config.setup.vouchChannelId)) ||
      message.channel;

    await targetChannel.send({ embeds: [vouchEmbed] });

    if (targetChannel.id !== message.channel.id) {
      await message.channel.send({
        embeds: [successEmbed('Vouch Posted', `Thank you! Your review was posted in <#${targetChannel.id}>.`)],
      });
    }

    await sendLog(message.guild, {
      title: '⭐ Vouch Submitted',
      description: `<@${message.author.id}> left a **${rating}/5** vouch (\`${vouchId}\`).`,
      color: COLORS.SUCCESS,
    });
  },
};
