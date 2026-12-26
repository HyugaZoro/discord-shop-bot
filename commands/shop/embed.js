const { ChannelType } = require('discord.js');
const { createEmbed, errorEmbed, successEmbed, parseHexColor, COLORS } = require('../../utils/embeds');
const { resolveChannel, askUserMessage } = require('../../utils/parsers');

module.exports = {
  name: 'embed',
  category: 'Shop',
  permission: 'staff',
  description: 'Builds and sends a custom embed with a title, text, color, and optional image.',
  usage: '?embed [#channel]',
  async execute(message, args) {
    const guild = message.guild;
    const channel = message.channel;
    const userId = message.author.id;

    let targetChannel = args[0]
      ? await resolveChannel(guild, args[0], [ChannelType.GuildText, ChannelType.GuildAnnouncement])
      : null;

    if (!targetChannel) {
      const chReply = await askUserMessage(
        channel,
        userId,
        '📝 **Custom Embed Builder (1/5)**: Mention the **target channel** (or type `here` for this channel):'
      );
      if (!chReply) return;
      targetChannel =
        chReply.content.trim().toLowerCase() === 'here'
          ? channel
          : await resolveChannel(guild, chReply.content, [ChannelType.GuildText, ChannelType.GuildAnnouncement]);
    }

    if (!targetChannel) {
      return channel.send({ embeds: [errorEmbed('Invalid Channel', 'Could not resolve that channel.')] });
    }

    const titleReply = await askUserMessage(channel, userId, '🏷️ **Custom Embed Builder (2/5)**: Enter the **Title** (or `skip`):');
    if (!titleReply) return;
    const title = titleReply.content.trim().toLowerCase() === 'skip' ? null : titleReply.content.trim();

    const textReply = await askUserMessage(channel, userId, '📄 **Custom Embed Builder (3/5)**: Enter the **Text / Description**:');
    if (!textReply) return;
    const description = textReply.content;

    const colorReply = await askUserMessage(
      channel,
      userId,
      '🎨 **Custom Embed Builder (4/5)**: Enter a **Hex Color** (e.g. `#5865F2`, `#FF5500`) or `skip`:'
    );
    if (!colorReply) return;
    const color =
      colorReply.content.trim().toLowerCase() === 'skip'
        ? COLORS.PRIMARY
        : parseHexColor(colorReply.content, COLORS.PRIMARY);

    const imgReply = await askUserMessage(
      channel,
      userId,
      '🖼️ **Custom Embed Builder (5/5)**: Paste an **Image URL**, attach an image, or type `skip`:'
    );
    if (!imgReply) return;

    let image = imgReply.attachments.first()?.url || null;
    if (!image && imgReply.content.trim().toLowerCase() !== 'skip') {
      const rawUrl = imgReply.content.trim();
      if (/^https?:\/\//i.test(rawUrl)) {
        image = rawUrl;
      }
    }

    const customEmbed = createEmbed({ title, description, color, image });
    await targetChannel.send({ embeds: [customEmbed] });

    if (targetChannel.id !== channel.id) {
      await channel.send({ embeds: [successEmbed('Embed Sent', `Custom embed posted in <#${targetChannel.id}>.`)] });
    }
  },
};
