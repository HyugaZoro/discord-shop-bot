const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType } = require('discord.js');
const { storage } = require('../../utils/storage');
const { successEmbed, errorEmbed, createEmbed, COLORS } = require('../../utils/embeds');
const { resolveChannel, resolveRole, askUserMessage } = require('../../utils/parsers');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'verificationset',
  category: 'Setup',
  permission: 'owner_admin',
  description: 'Sets the verification channel & verified role, and posts a Verify button.',
  usage: '?verificationset [#channel] [@role]',
  async execute(message, args) {
    const guild = message.guild;
    const channel = message.channel;
    const userId = message.author.id;

    let verifyChannel = args[0]
      ? await resolveChannel(guild, args[0], [ChannelType.GuildText, ChannelType.GuildAnnouncement])
      : null;
    let verifiedRole = args[1] ? resolveRole(guild, args[1]) : null;

    if (!verifyChannel) {
      const chReply = await askUserMessage(
        channel,
        userId,
        '🔐 **Verification Setup (1/2)**: Mention the **verification channel**:'
      );
      if (!chReply) return;
      verifyChannel = await resolveChannel(guild, chReply.content, [ChannelType.GuildText, ChannelType.GuildAnnouncement]);
    }

    if (!verifyChannel) {
      return channel.send({ embeds: [errorEmbed('Invalid Channel', 'Please mention a valid text channel.')] });
    }

    if (!verifiedRole) {
      const roleReply = await askUserMessage(
        channel,
        userId,
        '🏷️ **Verification Setup (2/2)**: Mention the **role** members receive when verified:'
      );
      if (!roleReply) return;
      verifiedRole = resolveRole(guild, roleReply.content);
    }

    if (!verifiedRole) {
      return channel.send({ embeds: [errorEmbed('Invalid Role', 'Please mention or provide a valid role.')] });
    }

    const panelEmbed = createEmbed({
      title: `✅ Verify in ${guild.name}`,
      description: `Click the **Verify** button below to gain access to the server and receive <@&${verifiedRole.id}>.`,
      color: COLORS.SUCCESS,
      footer: 'Instant Verification',
    });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('verify_member')
        .setLabel('✅ Verify')
        .setStyle(ButtonStyle.Success)
    );

    const posted = await verifyChannel.send({ embeds: [panelEmbed], components: [row] });

    storage.updateGuildConfig(guild.id, (cfg) => {
      cfg.setup.verifiedRoleId = verifiedRole.id;
      cfg.verification.channelId = verifyChannel.id;
      cfg.verification.roleId = verifiedRole.id;
      cfg.verification.messageId = posted.id;
    });

    await channel.send({
      embeds: [
        successEmbed(
          'Verification Configured',
          `Verification panel posted in <#${verifyChannel.id}> and grants <@&${verifiedRole.id}>.`
        ),
      ],
    });

    await sendLog(guild, {
      title: '🔐 Verification Configured',
      description: `Updated by <@${userId}>.`,
      fields: [
        { name: 'Channel', value: `<#${verifyChannel.id}>`, inline: true },
        { name: 'Role', value: `<@&${verifiedRole.id}>`, inline: true },
      ],
      color: COLORS.INFO,
    });
  },
};
