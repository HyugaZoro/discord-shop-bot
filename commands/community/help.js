const { ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
const { createEmbed, errorEmbed, COLORS } = require('../../utils/embeds');
const { hasPermissionLevel } = require('../../utils/permissions');

const CATEGORY_ORDER = ['Setup', 'Shop', 'Tickets', 'Moderation', 'Community'];

const CATEGORY_META = {
  Setup: { emoji: '⚙️', blurb: 'Server configuration, welcome/boost messages, verification, and logs.' },
  Shop: { emoji: '🛍️', blurb: 'Manage products, inventory stock, restocks, orders, clients, and embeds.' },
  Tickets: { emoji: '🎫', blurb: 'Customize ticket panels, open/claim tickets, manage members, and save transcripts.' },
  Moderation: { emoji: '🛡️', blurb: 'Warn, timeout, kick, ban, and bulk-delete messages with audit logging.' },
  Community: { emoji: '🎉', blurb: 'Client vouches, giveaways, rerolls, latency checks, and help.' },
};

/**
 * Returns commands visible to the member, optionally filtered to one category.
 */
function getVisibleCommands(commands, member, config) {
  return Array.from(commands.values()).filter((cmd) =>
    hasPermissionLevel(cmd.permission, member, config)
  );
}

/**
 * Builds the main ?help overview embed listing all accessible commands.
 */
function buildHelpOverviewEmbed(guild, commands, member, config, prefix) {
  const visible = getVisibleCommands(commands, member, config);
  const fields = [];

  for (const cat of CATEGORY_ORDER) {
    const cmds = visible.filter((c) => c.category === cat);
    if (cmds.length === 0) continue;
    const list = cmds.map((c) => `\`${prefix}${c.name}\` — ${c.description}`).join('\n');
    fields.push({
      name: `${CATEGORY_META[cat]?.emoji || '•'} ${cat}`,
      value: list.slice(0, 1024),
      inline: false,
    });
  }

  return createEmbed({
    title: `📚 ${guild.name} — Command Overview`,
    description:
      `Prefix: \`${prefix}\` • Showing **${visible.length}** command(s) available to you.\n` +
      `Select a category from the dropdown below for detailed usage & descriptions.`,
    color: COLORS.PRIMARY,
    fields,
  });
}

/**
 * Builds an expanded detail embed for a single command category.
 */
function buildHelpCategoryEmbed(guild, commands, member, config, prefix, category) {
  const visible = getVisibleCommands(commands, member, config).filter((c) => c.category === category);
  const meta = CATEGORY_META[category] || { emoji: '📖', blurb: '' };

  const fields = visible.map((cmd) => {
    const usageText = (cmd.usage || `${prefix}${cmd.name}`).replace(/\?/g, prefix);
    const aliases = Array.isArray(cmd.aliases) && cmd.aliases.length > 0
      ? `\n**Aliases:** ${cmd.aliases.map((a) => `\`${prefix}${a}\``).join(', ')}`
      : '';
    return {
      name: `${prefix}${cmd.name}`,
      value: `${cmd.description}\n**Usage:** \`${usageText}\`${aliases}`,
      inline: false,
    };
  });

  return createEmbed({
    title: `${meta.emoji} ${category} Commands — Detailed Guide`,
    description: meta.blurb || `All **${category}** commands you can use in ${guild.name}.`,
    color: COLORS.PRIMARY,
    fields: fields.slice(0, 25),
  });
}

/**
 * Builds the category selector dropdown for ?help.
 */
function buildHelpComponents(commands, member, config) {
  const visible = getVisibleCommands(commands, member, config);
  const availableCategories = CATEGORY_ORDER.filter((cat) => visible.some((c) => c.category === cat));

  if (availableCategories.length === 0) return [];

  const options = [
    {
      label: 'All Categories (Overview)',
      description: 'Return to the full command summary',
      value: '__overview__',
      emoji: '📋',
    },
    ...availableCategories.map((cat) => ({
      label: cat,
      description: `Detailed guide for ${cat} commands`,
      value: cat,
      emoji: CATEGORY_META[cat]?.emoji,
    })),
  ];

  const row = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('help_category_select')
      .setPlaceholder('Select a category for detailed command info...')
      .addOptions(options)
  );

  return [row];
}

module.exports = {
  name: 'help',
  aliases: ['cmds', 'commands'],
  category: 'Community',
  permission: 'everyone',
  description: 'Lists the commands you can use with a category selector for detailed descriptions.',
  usage: '?help [command]',
  buildHelpOverviewEmbed,
  buildHelpCategoryEmbed,
  buildHelpComponents,
  async execute(message, args, { client, config, prefix }) {
    const query = args[0]?.toLowerCase();

    if (query) {
      const cmd =
        client.commands.get(query) ||
        client.commands.find((c) => Array.isArray(c.aliases) && c.aliases.includes(query));

      if (!cmd || !hasPermissionLevel(cmd.permission, message.member, config)) {
        return message.channel.send({
          embeds: [errorEmbed('Command Not Found', `No accessible command matches \`${query}\`.`)],
        });
      }

      return message.channel.send({
        embeds: [
          createEmbed({
            title: `📖 Help: ${prefix}${cmd.name}`,
            description: cmd.description,
            color: COLORS.PRIMARY,
            fields: [
              { name: 'Category', value: cmd.category, inline: true },
              { name: 'Usage', value: `\`${cmd.usage.replace(/\?/g, prefix)}\``, inline: true },
            ],
          }),
        ],
      });
    }

    const embed = buildHelpOverviewEmbed(message.guild, client.commands, message.member, config, prefix);
    const components = buildHelpComponents(client.commands, message.member, config);

    return message.channel.send({ embeds: [embed], components });
  },
};
