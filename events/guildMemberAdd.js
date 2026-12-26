const { storage } = require('../utils/storage');
const { createEmbed, COLORS } = require('../utils/embeds');

module.exports = {
  name: 'guildMemberAdd',
  async execute(member) {
    const config = storage.getGuildConfig(member.guild.id);
    const channelId = config.welcome?.channelId;
    if (!channelId) return;

    const channel =
      member.guild.channels.cache.get(channelId) ||
      (await member.guild.channels.fetch(channelId).catch(() => null));
    if (!channel || !channel.isTextBased()) return;

    const template = config.welcome.message || 'Welcome {user} to **{server}**!';
    const description = template
      .replace(/\{user\}/gi, `<@${member.id}>`)
      .replace(/\{username\}/gi, member.user.username)
      .replace(/\{server\}/gi, member.guild.name)
      .replace(/\{memberCount\}/gi, String(member.guild.memberCount));

    const embed = createEmbed({
      title: `👋 Welcome to ${member.guild.name}!`,
      description,
      color: COLORS.PRIMARY,
      thumbnail: member.user.displayAvatarURL({ size: 256 }),
      image: config.welcome.bannerUrl || undefined,
      footer: `Member #${member.guild.memberCount}`,
    });

    await channel.send({ content: `<@${member.id}>`, embeds: [embed] }).catch(() => null);
  },
};
