const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { createEmbed, COLORS } = require('../../utils/embeds');

/**
 * Builds the management embed and action buttons for ?ticketpanelset.
 * @param {object} config
 */
function buildTicketPanelManagerPayload(config) {
  const panelCfg = config.ticketPanel || { activePresetId: 'default', presets: {} };
  const presets = Object.values(panelCfg.presets || {});
  const active = panelCfg.presets?.[panelCfg.activePresetId] || presets[0];

  const presetLines = presets.map((p) => {
    const isActive = active && p.id === active.id;
    const btnList = (p.buttons || []).map((b) => `\`${b.label}\``).join(', ');
    return `${isActive ? '✅ **[ACTIVE]**' : '•'} **${p.name}** (\`${p.id}\`) — ${(p.buttons || []).length} button(s): ${btnList}`;
  });

  const embed = createEmbed({
    title: '🎫 Ticket Panel Preset Manager',
    description:
      `Active Preset: **${active ? active.name : 'Default'}**\n` +
      `Running \`?ticketpanel\` will post the active preset's message and buttons.\n\n` +
      (presetLines.length ? presetLines.join('\n') : 'No presets found.'),
    color: COLORS.PRIMARY,
  });

  const customPresets = presets.filter((p) => p.id !== 'default');

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('tpanel_select_btn')
      .setLabel('📌 Select Preset')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(presets.length === 0),
    new ButtonBuilder()
      .setCustomId('tpanel_add_btn')
      .setLabel('➕ Add New Preset')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('tpanel_delete_btn')
      .setLabel('🗑️ Delete Preset')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(customPresets.length === 0)
  );

  return { embeds: [embed], components: [row] };
}

module.exports = {
  name: 'ticketpanelset',
  category: 'Tickets',
  permission: 'owner_admin',
  description: 'Select, create, or delete presets for ?ticketpanel (custom message & buttons).',
  usage: '?ticketpanelset',
  buildTicketPanelManagerPayload,
  async execute(message, _args, { config }) {
    return message.channel.send(buildTicketPanelManagerPayload(config));
  },
};
