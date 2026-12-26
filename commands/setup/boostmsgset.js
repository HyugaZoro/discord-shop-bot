const { ChannelType } = require('discord.js');
const { storage } = require('../../utils/storage');
const { successEmbed, errorEmbed, COLORS } = require('../../utils/embeds');
const { resolveChannel, askUserMessage } = require('../../utils/parsers');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'boostmsgset',
  category: 'Setup',
  permission: 'owner_admin',
  description: 'Sets the channel and thank-you message when someone boosts the server.',
  usage: '?boostmsgset [#channel | message]',
  async execute(message, args) {
    const guild = message.guild;
    const channel = message.channel;
    const userId = message.author.id;

    let targetChannel = null;
    let boostMsg = null;

    const rawJoined = args.join(' ');
    if (rawJoined.includes('|')) {
      const [chPart, msgPart] = rawJoined.split('|').map((s) => s.trim());
      targetChannel = await resolveChannel(guild, chPart, [ChannelType.GuildText, ChannelType.GuildAnnouncement]);
      boostMsg = msgPart || null;
    } else {
      if (args[0]) {
        targetChannel = await resolveChannel(guild, args[0], [ChannelType.GuildText, ChannelType.GuildAnnouncement]);
      }

      if (!targetChannel) {
        const chReply = await askUserMessage(
          channel,
          userId,
          '🚀 **Boost Setup (1/2)**: Mention the **boost thank-you channel**:'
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
        '💜 **Boost Setup (2/2)**: Enter the **boost thank-you message**.\nPlaceholders: `{user}`, `{server}`, `{boostCount}`'
      );
      if (!msgReply) return;
      boostMsg = msgReply.content;
    }

    if (!targetChannel || !boostMsg) {
      return channel.send({ embeds: [errorEmbed('Missing Details', 'Both boost channel and message are required.')] });
    }

    storage.updateGuildConfig(guild.id, (cfg) => {
      cfg.boost.channelId = targetChannel.id;
      cfg.boost.message = boostMsg;
    });

    await channel.send({
      embeds: [
        successEmbed('Boost Thank-You Saved', `Boost messages will be sent to <#${targetChannel.id}>.`, [
          { name: 'Message', value: boostMsg },
        ]),
      ],
    });

    await sendLog(guild, {
      title: '🚀 Boost Settings Updated',
      description: `Updated by <@${userId}>.`,
      fields: [{ name: 'Channel', value: `<#${targetChannel.id}>`, inline: true }],
      color: COLORS.INFO,
    });
  },
};
