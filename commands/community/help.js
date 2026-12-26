const { createEmbed, errorEmbed, COLORS } = require('../../utils/embeds');
const { hasPermissionLevel } = require('../../utils/permissions');

const CATEGORY_ORDER = ['Setup', 'Shop', 'Tickets', 'Moderation', 'Community'];

const CATEGORY_EMOJI = {
  Setup: '⚙️',
  Shop: '🛍️',
  Tickets: '🎫',
  Moderation: '🛡️',
  Community: '🎉',
};

module.exports = {
  name: 'help',
  aliases: ['cmds', 'commands'],
  category: 'Community',
  permission: 'everyone',
  description: 'Lists the commands you are allowed to use.',
  usage: '?help [command]',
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

    const visibleCommands = Array.from(client.commands.values()).filter((cmd) =>
      hasPermissionLevel(cmd.permission, message.member, config)
    );

    const fields = [];
    for (const cat of CATEGORY_ORDER) {
      const cmds = visibleCommands.filter((c) => c.category === cat);
      if (cmds.length === 0) continue;
      const list = cmds
        .map((c) => `\`${prefix}${c.name}\` — ${c.description}`)
        .join('\n');
      fields.push({
        name: `${CATEGORY_EMOJI[cat] || '•'} ${cat}`,
        value: list.slice(0, 1024),
        inline: false,
      });
    }

    return message.channel.send({
      embeds: [
        createEmbed({
          title: `📚 ${message.guild.name} — Available Commands`,
          description: `Prefix: \`${prefix}\` • Showing commands available to your role(s).\nUse \`${prefix}help <command>\` for usage details.`,
          color: COLORS.PRIMARY,
          fields,
          footer: `${visibleCommands.length} command(s) available`,
        }),
      ],
    });
  },
};
