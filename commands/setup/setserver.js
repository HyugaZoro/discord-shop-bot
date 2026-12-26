const { ChannelType } = require('discord.js');
const { storage } = require('../../utils/storage');
const { successEmbed, errorEmbed, COLORS } = require('../../utils/embeds');
const { extractId, resolveChannel, resolveRole, askUserMessage } = require('../../utils/parsers');
const { sendLog } = require('../../utils/logger');

function isSkip(text) {
  return text.trim().toLowerCase() === 'skip';
}

module.exports = {
  name: 'setserver',
  category: 'Setup',
  permission: 'owner_admin',
  description: 'Sets the owner ID and walks through configuring roles, channels, and categories.',
  usage: '?setserver <ownerUserId>',
  async execute(message, args) {
    const guild = message.guild;
    const channel = message.channel;
    const userId = message.author.id;

    let ownerId = extractId(args[0]);
    if (!ownerId) {
      const reply = await askUserMessage(
        channel,
        userId,
        '👑 **Step 1/8 — Owner ID**: Mention the server/shop owner or paste their User ID (or type `cancel`):'
      );
      if (!reply) return;
      ownerId = extractId(reply.content);
      if (!ownerId) {
        return channel.send({ embeds: [errorEmbed('Invalid Owner ID', 'Please provide a valid user mention or Discord User ID.')] });
      }
    }

    const adminReply = await askUserMessage(
      channel,
      userId,
      '🛡️ **Step 2/8 — Admin Role**: Mention the **Admin role** (or type `skip`):'
    );
    if (!adminReply) return;
    const adminRole = isSkip(adminReply.content) ? null : resolveRole(guild, adminReply.content);

    const staffReply = await askUserMessage(
      channel,
      userId,
      '🧰 **Step 3/8 — Staff Role**: Mention the **Staff role** (or type `skip`):'
    );
    if (!staffReply) return;
    const staffRole = isSkip(staffReply.content) ? null : resolveRole(guild, staffReply.content);

    const clientReply = await askUserMessage(
      channel,
      userId,
      '💎 **Step 4/8 — Client Role**: Mention the **Client role** for `?client` and `?vouch` (or type `skip`):'
    );
    if (!clientReply) return;
    const clientRole = isSkip(clientReply.content) ? null : resolveRole(guild, clientReply.content);

    const categoryReply = await askUserMessage(
      channel,
      userId,
      '🎫 **Step 5/8 — Ticket Category**: Paste the **Category ID** (or exact Category name) where new tickets should open (or type `skip`):'
    );
    if (!categoryReply) return;
    const ticketCategory = isSkip(categoryReply.content)
      ? null
      : await resolveChannel(guild, categoryReply.content, [ChannelType.GuildCategory]);

    const logsReply = await askUserMessage(
      channel,
      userId,
      '📜 **Step 6/8 — Logs Channel**: Mention the **Logs channel** (or type `skip`):'
    );
    if (!logsReply) return;
    const logsChannel = isSkip(logsReply.content)
      ? null
      : await resolveChannel(guild, logsReply.content, [ChannelType.GuildText, ChannelType.GuildAnnouncement]);

    const vouchReply = await askUserMessage(
      channel,
      userId,
      '⭐ **Step 7/8 — Vouch Channel**: Mention the **Vouches/Reviews channel** (or type `skip`):'
    );
    if (!vouchReply) return;
    const vouchChannel = isSkip(vouchReply.content)
      ? null
      : await resolveChannel(guild, vouchReply.content, [ChannelType.GuildText, ChannelType.GuildAnnouncement]);

    const ordersReply = await askUserMessage(
      channel,
      userId,
      '📦 **Step 8/8 — Orders Channel**: Mention the **Orders tracking channel** (or type `skip`):'
    );
    if (!ordersReply) return;
    const ordersChannel = isSkip(ordersReply.content)
      ? null
      : await resolveChannel(guild, ordersReply.content, [ChannelType.GuildText, ChannelType.GuildAnnouncement]);

    const updated = storage.updateGuildConfig(guild.id, (cfg) => {
      cfg.setup.ownerId = ownerId;
      if (adminRole && !cfg.setup.adminRoleIds.includes(adminRole.id)) {
        cfg.setup.adminRoleIds.push(adminRole.id);
      }
      if (staffRole && !cfg.setup.staffRoleIds.includes(staffRole.id)) {
        cfg.setup.staffRoleIds.push(staffRole.id);
      }
      if (clientRole) cfg.setup.clientRoleId = clientRole.id;
      if (ticketCategory) cfg.setup.ticketCategoryId = ticketCategory.id;
      if (logsChannel) cfg.setup.logsChannelId = logsChannel.id;
      if (vouchChannel) cfg.setup.vouchChannelId = vouchChannel.id;
      if (ordersChannel) cfg.setup.ordersChannelId = ordersChannel.id;
    });

    const summaryFields = [
      { name: 'Owner', value: `<@${updated.setup.ownerId}>`, inline: true },
      {
        name: 'Admin Roles',
        value: updated.setup.adminRoleIds.length ? updated.setup.adminRoleIds.map((r) => `<@&${r}>`).join(', ') : 'Not set',
        inline: true,
      },
      {
        name: 'Staff Roles',
        value: updated.setup.staffRoleIds.length ? updated.setup.staffRoleIds.map((r) => `<@&${r}>`).join(', ') : 'Not set',
        inline: true,
      },
      { name: 'Client Role', value: updated.setup.clientRoleId ? `<@&${updated.setup.clientRoleId}>` : 'Not set', inline: true },
      { name: 'Ticket Category', value: updated.setup.ticketCategoryId ? `<#${updated.setup.ticketCategoryId}>` : 'Not set', inline: true },
      { name: 'Logs Channel', value: updated.setup.logsChannelId ? `<#${updated.setup.logsChannelId}>` : 'Not set', inline: true },
      { name: 'Vouch Channel', value: updated.setup.vouchChannelId ? `<#${updated.setup.vouchChannelId}>` : 'Not set', inline: true },
      { name: 'Orders Channel', value: updated.setup.ordersChannelId ? `<#${updated.setup.ordersChannelId}>` : 'Not set', inline: true },
    ];

    await channel.send({
      embeds: [successEmbed('Server Setup Saved', 'Your shop bot configuration has been updated.', summaryFields)],
    });

    await sendLog(guild, {
      title: '⚙️ Server Configuration Updated',
      description: `Configured by <@${userId}> via \`?setserver\`.`,
      fields: summaryFields,
      color: COLORS.INFO,
    });
  },
};
