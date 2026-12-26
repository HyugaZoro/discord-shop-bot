const { storage } = require('../utils/storage');
const { createEmbed } = require('../utils/embeds');

module.exports = {
  name: 'guildMemberUpdate',
  async execute(oldMember, newMember) {
    // Triggered when a member starts boosting the server
    if (oldMember.premiumSince || !newMember.premiumSince) return;

    const config = storage.getGuildConfig(newMember.guild.id);
    const channelId = config.boost?.channelId;
    if (!channelId) return;

    const channel =
      newMember.guild.channels.cache.get(channelId) ||
      (await newMember.guild.channels.fetch(channelId).catch(() => null));
    if (!channel || !channel.isTextBased()) return;

    const boostCount = newMember.guild.premiumSubscriptionCount || 0;
    const template = config.boost.message || 'Thank you {user} for boosting **{server}**!';
    const description = template
      .replace(/\{user\}/gi, `<@${newMember.id}>`)
      .replace(/\{server\}/gi, newMember.guild.name)
      .replace(/\{boostCount\}/gi, String(boostCount));

    const embed = createEmbed({
      title: '🚀 New Server Boost!',
      description,
      color: 0xf47fff,
      thumbnail: newMember.user.displayAvatarURL({ size: 256 }),
      footer: `Total Server Boosts: ${boostCount}`,
    });

    await channel.send({ content: `<@${newMember.id}>`, embeds: [embed] }).catch(() => null);
  },
};
