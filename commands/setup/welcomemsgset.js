const { ChannelType } = require('discord.js');
const { storage } = require('../../utils/storage');
const { successEmbed, errorEmbed, createEmbed, COLORS } = require('../../utils/embeds');
const { resolveChannel, askUserMessage } = require('../../utils/parsers');
const { sendLog } = require('../../utils/logger');

function isValidUrl(str) {
  try {
    const parsed = new URL(str);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

module.exports = {
  name: 'welcomemsgset',
  category: 'Setup',
  permission: 'owner_admin',
  description: 'Sets the welcome channel, welcome message, and optional banner image.',
  usage: '?welcomemsgset [#channel | message | bannerUrl]',
  async execute(message, args) {
    const guild = message.guild;
    const channel = message.channel;
    const userId = message.author.id;

    let targetChannel = null;
    let welcomeMsg = null;
    let bannerUrl = null;

    const rawJoined = args.join(' ');
    if (rawJoined.includes('|')) {
      const [chPart, msgPart, bannerPart] = rawJoined.split('|').map((s) => s.trim());
      targetChannel = await resolveChannel(guild, chPart, [ChannelType.GuildText, ChannelType.GuildAnnouncement]);
      welcomeMsg = msgPart || null;
      bannerUrl = bannerPart && bannerPart.toLowerCase() !== 'none' ? bannerPart : null;
    } else {
      if (args[0]) {
        targetChannel = await resolveChannel(guild, args[0], [ChannelType.GuildText, ChannelType.GuildAnnouncement]);
      }

      if (!targetChannel) {
        const chReply = await askUserMessage(
          channel,
          userId,
          '👋 **Welcome Setup (1/3)**: Mention the **welcome channel** (or type `cancel`):'
        );
        if (!chReply) return;
        targetChannel = await resolveChannel(guild, chReply.content, [ChannelType.GuildText, ChannelType.GuildAnnouncement]);
      }

      if (!targetChannel) {
        return channel.send({ embeds: [errorEmbed('Invalid Channel', 'Please mention a valid text channel.')] });
      }

      const msgReply = await askUserMessage(
        channel,
        userId,
        '💬 **Welcome Setup (2/3)**: Enter the **welcome message**.\nPlaceholders: `{user}`, `{username}`, `{server}`, `{memberCount}`'
      );
      if (!msgReply) return;
      welcomeMsg = msgReply.content;

      const bannerReply = await askUserMessage(
        channel,
        userId,
        '🖼️ **Welcome Setup (3/3)**: Paste a **banner image URL**, attach an image, or type `none` to skip:'
      );
      if (!bannerReply) return;

      const attachmentUrl = bannerReply.attachments.first()?.url;
      if (attachmentUrl) {
        bannerUrl = attachmentUrl;
      } else if (bannerReply.content.trim().toLowerCase() !== 'none') {
        if (!isValidUrl(bannerReply.content.trim())) {
          return channel.send({ embeds: [errorEmbed('Invalid Banner URL', 'Please provide a valid `http://` or `https://` image URL, or type `none`.')] });
        }
        bannerUrl = bannerReply.content.trim();
      }
    }

    if (!targetChannel || !welcomeMsg) {
      return channel.send({ embeds: [errorEmbed('Missing Details', 'Both welcome channel and message are required.')] });
    }

    if (bannerUrl && !isValidUrl(bannerUrl)) {
      return channel.send({ embeds: [errorEmbed('Invalid Banner URL', 'Please provide a valid `http://` or `https://` image URL.')] });
    }

    storage.updateGuildConfig(guild.id, (cfg) => {
      cfg.welcome.channelId = targetChannel.id;
      cfg.welcome.message = welcomeMsg;
      cfg.welcome.bannerUrl = bannerUrl;
    });

    const preview = createEmbed({
      title: `Welcome to ${guild.name}!`,
      description: welcomeMsg
        .replace(/\{user\}/gi, `<@${userId}>`)
        .replace(/\{username\}/gi, message.author.username)
        .replace(/\{server\}/gi, guild.name)
        .replace(/\{memberCount\}/gi, String(guild.memberCount)),
      color: COLORS.SUCCESS,
      image: bannerUrl || undefined,
      footer: 'Preview of your welcome message',
    });

    await channel.send({
      embeds: [
        successEmbed('Welcome Message Saved', `Welcome messages will be sent to <#${targetChannel.id}>.`),
        preview,
      ],
    });

    await sendLog(guild, {
      title: '👋 Welcome Settings Updated',
      description: `Updated by <@${userId}>.`,
      fields: [{ name: 'Channel', value: `<#${targetChannel.id}>`, inline: true }],
      color: COLORS.INFO,
    });
  },
};
