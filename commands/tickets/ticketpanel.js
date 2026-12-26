const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType } = require('discord.js');
const { createEmbed, errorEmbed, successEmbed, COLORS } = require('../../utils/embeds');
const { resolveChannel } = require('../../utils/parsers');

module.exports = {
  name: 'ticketpanel',
  category: 'Tickets',
  permission: 'staff',
  description: 'Posts the active ticket panel preset (default or custom preset from ?ticketpanelset).',
  usage: '?ticketpanel [#channel]',
  async execute(message, args, { config }) {
    const guild = message.guild;
    const targetChannel = args[0]
      ? await resolveChannel(guild, args[0], [ChannelType.GuildText, ChannelType.GuildAnnouncement])
      : message.channel;

    if (!targetChannel) {
      return message.channel.send({ embeds: [errorEmbed('Invalid Channel', 'Please mention a valid text channel.')] });
    }

    const panelCfg = config.ticketPanel || {};
    const activeId = panelCfg.activePresetId || 'default';
    const preset = panelCfg.presets?.[activeId] || panelCfg.presets?.default;

    if (!preset) {
      return message.channel.send({
        embeds: [errorEmbed('Missing Preset', 'No ticket panel preset found. Use `?ticketpanelset` to create one.')],
      });
    }

    const panelEmbed = createEmbed({
      title: preset.title || `🎫 ${guild.name} — Support & Shop Tickets`,
      description: preset.description || 'Click a button below to open a ticket.',
      color: COLORS.PRIMARY,
    });

    const buttons = (preset.buttons || []).slice(0, 10);
    const rows = [];
    for (let i = 0; i < buttons.length; i += 5) {
      const slice = buttons.slice(i, i + 5);
      const row = new ActionRowBuilder().addComponents(
        slice.map((btn, idx) => {
          const builder = new ButtonBuilder()
            .setCustomId(`ticket_open:${btn.key}`)
            .setLabel(btn.label.slice(0, 80))
            .setStyle(
              btn.key === 'giveaway_claim'
                ? ButtonStyle.Success
                : i + idx < 3
                ? ButtonStyle.Primary
                : ButtonStyle.Secondary
            );
          if (btn.emoji) builder.setEmoji(btn.emoji);
          return builder;
        })
      );
      rows.push(row);
    }

    await targetChannel.send({ embeds: [panelEmbed], components: rows });

    if (targetChannel.id !== message.channel.id) {
      await message.channel.send({
        embeds: [successEmbed('Ticket Panel Posted', `Posted **${preset.name}** preset in <#${targetChannel.id}>.`)],
      });
    }
  },
};
