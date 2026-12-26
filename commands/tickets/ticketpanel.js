const { ActionRowBuilder, ButtonBuilder, ChannelType } = require('discord.js');
const { createEmbed, errorEmbed, successEmbed, COLORS } = require('../../utils/embeds');
const { resolveChannel } = require('../../utils/parsers');
const { TICKET_CATEGORIES } = require('../../utils/ticketManager');

module.exports = {
  name: 'ticketpanel',
  category: 'Tickets',
  permission: 'staff',
  description: 'Posts a ticket panel with Nitro, Boosts, Decorations, Other, Support, and Giveaway Claim.',
  usage: '?ticketpanel [#channel]',
  async execute(message, args) {
    const guild = message.guild;
    const targetChannel = args[0]
      ? await resolveChannel(guild, args[0], [ChannelType.GuildText, ChannelType.GuildAnnouncement])
      : message.channel;

    if (!targetChannel) {
      return message.channel.send({ embeds: [errorEmbed('Invalid Channel', 'Please mention a valid text channel.')] });
    }

    const panelEmbed = createEmbed({
      title: `🎫 ${guild.name} — Support & Shop Tickets`,
      description: [
        'Need to buy an item, claim a giveaway, or get support? Click a category button below to open a private ticket!',
        '',
        '⚡ **Nitro** — Discord Nitro purchases',
        '🚀 **Boosts** — Server Boosts & upgrades',
        '✨ **Decorations** — Avatar decorations & profile effects',
        '🛒 **Other** — Any other shop items or inquiries',
        '🛠️ **Support** — Help with orders or issues',
        '🎁 **Giveaway Claim** — Claim a giveaway prize',
      ].join('\n'),
      color: COLORS.PRIMARY,
      footer: 'Please open only one ticket per request.',
    });

    const row1 = new ActionRowBuilder().addComponents(
      TICKET_CATEGORIES.slice(0, 3).map((cat) =>
        new ButtonBuilder()
          .setCustomId(`ticket_open:${cat.key}`)
          .setLabel(`${cat.emoji} ${cat.label}`)
          .setStyle(cat.style)
      )
    );

    const row2 = new ActionRowBuilder().addComponents(
      TICKET_CATEGORIES.slice(3, 6).map((cat) =>
        new ButtonBuilder()
          .setCustomId(`ticket_open:${cat.key}`)
          .setLabel(`${cat.emoji} ${cat.label}`)
          .setStyle(cat.style)
      )
    );

    await targetChannel.send({ embeds: [panelEmbed], components: [row1, row2] });

    if (targetChannel.id !== message.channel.id) {
      await message.channel.send({
        embeds: [successEmbed('Ticket Panel Posted', `Ticket panel sent to <#${targetChannel.id}>.`)],
      });
    }
  },
};
