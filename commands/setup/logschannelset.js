const { ChannelType } = require('discord.js');
const { storage } = require('../../utils/storage');
const { successEmbed, errorEmbed, COLORS } = require('../../utils/embeds');
const { resolveChannel, askUserMessage } = require('../../utils/parsers');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'logschannelset',
  category: 'Setup',
  permission: 'owner_admin',
  description: 'Selects the channel where moderation, ticket, and shop logs are saved.',
  usage: '?logschannelset <#channel>',
  async execute(message, args) {
    const guild = message.guild;
    const channel = message.channel;
    const userId = message.author.id;

    let logsChannel = args[0]
      ? await resolveChannel(guild, args[0], [ChannelType.GuildText, ChannelType.GuildAnnouncement])
      : null;

    if (!logsChannel) {
      const reply = await askUserMessage(
        channel,
        userId,
        '📜 **Logs Setup**: Mention the **logs channel** where audit events & ticket transcripts should be saved:'
      );
      if (!reply) return;
      logsChannel = await resolveChannel(guild, reply.content, [ChannelType.GuildText, ChannelType.GuildAnnouncement]);
    }

    if (!logsChannel) {
      return channel.send({ embeds: [errorEmbed('Invalid Channel', 'Please mention a valid text channel.')] });
    }

    storage.updateGuildConfig(guild.id, (cfg) => {
      cfg.setup.logsChannelId = logsChannel.id;
    });

    await channel.send({
      embeds: [successEmbed('Logs Channel Saved', `All audit logs and transcripts will be sent to <#${logsChannel.id}>.`)],
    });

    await sendLog(guild, {
      title: '📜 Audit Logging Enabled',
      description: `Logs channel set to <#${logsChannel.id}> by <@${userId}>.`,
      color: COLORS.SUCCESS,
    });
  },
};
