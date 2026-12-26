const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
} = require('discord.js');
const { storage } = require('./storage');
const { createEmbed, errorEmbed, successEmbed, COLORS } = require('./embeds');
const { fetchAllMessages, buildHtmlTranscript } = require('./transcript');
const { sendLog } = require('./logger');

const TICKET_CATEGORIES = [
  { key: 'nitro', label: 'Nitro', emoji: '⚡', style: ButtonStyle.Primary },
  { key: 'boosts', label: 'Boosts', emoji: '🚀', style: ButtonStyle.Primary },
  { key: 'decorations', label: 'Decorations', emoji: '✨', style: ButtonStyle.Primary },
  { key: 'other', label: 'Other', emoji: '🛒', style: ButtonStyle.Secondary },
  { key: 'support', label: 'Support', emoji: '🛠️', style: ButtonStyle.Secondary },
  { key: 'giveaway_claim', label: 'Giveaway Claim', emoji: '🎁', style: ButtonStyle.Success },
];

/**
 * Creates a private ticket channel for the user under the configured ticket category.
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').User} user
 * @param {string} categoryKey
 * @returns {Promise<{ ok: boolean, channel?: import('discord.js').TextChannel, message?: string }>}
 */
async function createTicketChannel(guild, user, categoryKey) {
  const categoryMeta = TICKET_CATEGORIES.find((c) => c.key === categoryKey) || TICKET_CATEGORIES[3];
  const config = storage.getGuildConfig(guild.id);

  // Prevent spam: max 1 open ticket per category per user
  const existing = Object.entries(config.tickets.open || {}).find(
    ([, info]) => info.openerId === user.id && info.categoryKey === categoryMeta.key
  );
  if (existing && guild.channels.cache.has(existing[0])) {
    return {
      ok: false,
      message: `You already have an open **${categoryMeta.label}** ticket: <#${existing[0]}>.`,
    };
  }

  let ticketNumber = 1;
  storage.updateGuildConfig(guild.id, (cfg) => {
    cfg.tickets.counter = (cfg.tickets.counter || 0) + 1;
    ticketNumber = cfg.tickets.counter;
  });

  const padded = String(ticketNumber).padStart(4, '0');
  const cleanUser = user.username.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'user';
  const channelName = `ticket-${padded}-${cleanUser}`;

  const permissionOverwrites = [
    {
      id: guild.id,
      deny: [PermissionFlagsBits.ViewChannel],
    },
    {
      id: user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.EmbedLinks,
      ],
    },
    {
      id: guild.client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    },
  ];

  const staffAndAdminRoles = new Set([
    ...(config.setup.staffRoleIds || []),
    ...(config.setup.adminRoleIds || []),
  ]);
  for (const roleId of staffAndAdminRoles) {
    if (guild.roles.cache.has(roleId)) {
      permissionOverwrites.push({
        id: roleId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AttachFiles,
        ],
      });
    }
  }

  const parentId =
    config.setup.ticketCategoryId && guild.channels.cache.has(config.setup.ticketCategoryId)
      ? config.setup.ticketCategoryId
      : undefined;

  const ticketChannel = await guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    parent: parentId,
    topic: `Ticket #${padded} | Category: ${categoryMeta.label} | Opener: ${user.tag} (${user.id})`,
    permissionOverwrites,
  });

  storage.updateGuildConfig(guild.id, (cfg) => {
    cfg.tickets.open[ticketChannel.id] = {
      id: padded,
      openerId: user.id,
      openerTag: user.tag,
      categoryKey: categoryMeta.key,
      categoryLabel: categoryMeta.label,
      claimedBy: null,
      createdAt: Date.now(),
    };
  });

  const welcomeEmbed = createEmbed({
    title: `${categoryMeta.emoji} ${categoryMeta.label} Ticket (#${padded})`,
    description:
      `Hello <@${user.id}>, thank you for opening a ticket!\n` +
      `Please describe what you need and a staff member will assist you shortly.`,
    color: COLORS.PRIMARY,
    fields: [
      { name: 'Category', value: categoryMeta.label, inline: true },
      { name: 'Claimed By', value: 'Unclaimed', inline: true },
    ],
    footer: 'Use the buttons below or ?claim / ?close',
  });

  const actionRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket_claim').setLabel('🙋 Claim Ticket').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('ticket_close').setLabel('🔒 Close Ticket').setStyle(ButtonStyle.Danger)
  );

  const staffMentions = [...staffAndAdminRoles].map((id) => `<@&${id}>`).join(' ');
  await ticketChannel.send({
    content: `<@${user.id}> ${staffMentions}`.trim(),
    embeds: [welcomeEmbed],
    components: [actionRow],
  });

  await sendLog(guild, {
    title: `🎫 Ticket Opened (#${padded})`,
    description: `<@${user.id}> opened <#${ticketChannel.id}> (**${categoryMeta.label}**).`,
    color: COLORS.INFO,
  });

  return { ok: true, channel: ticketChannel };
}

/**
 * Claims an open ticket for a staff member.
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').TextChannel} channel
 * @param {import('discord.js').GuildMember} staffMember
 */
async function claimTicket(guild, channel, staffMember) {
  const config = storage.getGuildConfig(guild.id);
  const ticket = config.tickets.open?.[channel.id];
  if (!ticket) {
    return { ok: false, embed: errorEmbed('Not a Ticket', 'This command can only be used inside an open ticket channel.') };
  }

  if (ticket.claimedBy && ticket.claimedBy !== staffMember.id) {
    return {
      ok: false,
      embed: errorEmbed('Already Claimed', `This ticket is already claimed by <@${ticket.claimedBy}>.`),
    };
  }

  storage.updateGuildConfig(guild.id, (cfg) => {
    if (cfg.tickets.open[channel.id]) {
      cfg.tickets.open[channel.id].claimedBy = staffMember.id;
    }
  });

  await channel
    .setTopic(`Ticket #${ticket.id} | Category: ${ticket.categoryLabel} | Claimed by: ${staffMember.user.tag}`)
    .catch(() => null);

  await sendLog(guild, {
    title: `🙋 Ticket Claimed (#${ticket.id})`,
    description: `<@${staffMember.id}> claimed <#${channel.id}>.`,
    color: COLORS.PRIMARY,
  });

  return {
    ok: true,
    embed: successEmbed('Ticket Claimed', `<@${staffMember.id}> is now handling this ticket.`),
  };
}

/**
 * Closes an open ticket, saves an HTML transcript to logs, and deletes the channel.
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').TextChannel} channel
 * @param {import('discord.js').User} closedBy
 * @param {string} [reason]
 */
async function closeTicket(guild, channel, closedBy, reason = 'Resolved') {
  const config = storage.getGuildConfig(guild.id);
  const ticket = config.tickets.open?.[channel.id];
  if (!ticket) {
    return { ok: false, embed: errorEmbed('Not a Ticket', 'This command can only be used inside an open ticket channel.') };
  }

  await channel.send({
    embeds: [
      createEmbed({
        title: '🔒 Closing Ticket',
        description: `Saving transcript and closing this ticket in **5 seconds**...\n**Reason:** ${reason}`,
        color: COLORS.WARNING,
      }),
    ],
  });

  const messages = await fetchAllMessages(channel);
  const html = buildHtmlTranscript(
    {
      guildName: guild.name,
      channelName: channel.name,
      ticketId: ticket.id,
      category: ticket.categoryLabel,
      openerTag: ticket.openerTag || ticket.openerId,
      closedByTag: closedBy.tag,
      reason,
    },
    messages
  );

  const fileName = `transcript-${channel.name}.html`;
  const attachment = new AttachmentBuilder(Buffer.from(html, 'utf8'), { name: fileName });

  await sendLog(guild, {
    title: `🔒 Ticket Closed (#${ticket.id})`,
    description: `Ticket **#${channel.name}** closed by <@${closedBy.id}>.`,
    fields: [
      { name: 'Opened By', value: `<@${ticket.openerId}>`, inline: true },
      { name: 'Category', value: ticket.categoryLabel, inline: true },
      { name: 'Claimed By', value: ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Unclaimed', inline: true },
      { name: 'Reason', value: reason, inline: false },
    ],
    color: COLORS.ERROR,
    files: [attachment],
    channelIdOverride: config.setup.transcriptsChannelId || config.setup.logsChannelId,
  });

  // Attempt to DM opener with transcript
  const openerUser = await guild.client.users.fetch(ticket.openerId).catch(() => null);
  if (openerUser) {
    const dmAttachment = new AttachmentBuilder(Buffer.from(html, 'utf8'), { name: fileName });
    await openerUser
      .send({
        embeds: [
          createEmbed({
            title: `🔒 Your Ticket in ${guild.name} Was Closed`,
            description: `Ticket **#${ticket.id}** (${ticket.categoryLabel}) was closed by **${closedBy.tag}**.\n**Reason:** ${reason}`,
            color: COLORS.INFO,
          }),
        ],
        files: [dmAttachment],
      })
      .catch(() => null);
  }

  storage.updateGuildConfig(guild.id, (cfg) => {
    delete cfg.tickets.open[channel.id];
  });

  setTimeout(() => {
    channel.delete(`Ticket #${ticket.id} closed by ${closedBy.tag}`).catch(() => null);
  }, 5000);

  return { ok: true };
}

module.exports = {
  TICKET_CATEGORIES,
  createTicketChannel,
  claimTicket,
  closeTicket,
};
