const { createEmbed, errorEmbed, COLORS } = require('../../utils/embeds');
const { resolveMember } = require('../../utils/parsers');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'client',
  category: 'Shop',
  permission: 'staff',
  description: 'Gives a user the Client role and sends a "Roles Added: {role}" embed.',
  usage: '?client @user',
  async execute(message, args, { config }) {
    const guild = message.guild;
    const channel = message.channel;

    const clientRoleId = config.setup.clientRoleId;
    if (!clientRoleId) {
      return channel.send({
        embeds: [errorEmbed('Client Role Not Configured', 'Run `?setserver` first to configure your Client role.')],
      });
    }

    const clientRole = guild.roles.cache.get(clientRoleId);
    if (!clientRole) {
      return channel.send({
        embeds: [errorEmbed('Missing Role', 'The configured Client role no longer exists. Re-run `?setserver`.')],
      });
    }

    const target = args[0] ? await resolveMember(guild, args[0]) : null;
    if (!target) {
      return channel.send({ embeds: [errorEmbed('Missing User', 'Usage: `?client @user`')] });
    }

    try {
      await target.roles.add(clientRole, `Assigned Client role by ${message.author.tag}`);
    } catch (err) {
      return channel.send({
        embeds: [errorEmbed('Permission Error', `Could not assign <@&${clientRole.id}>: ${err.message}`)],
      });
    }

    const embed = createEmbed({
      title: `Roles Added: ${clientRole.name}`,
      description: `Successfully gave <@&${clientRole.id}> to <@${target.id}>.`,
      color: COLORS.SUCCESS,
      footer: `Assigned by ${message.author.tag}`,
    });

    await channel.send({ embeds: [embed] });

    await sendLog(guild, {
      title: '💎 Client Role Assigned',
      description: `<@${target.id}> was given <@&${clientRole.id}> by <@${message.author.id}>.`,
      color: COLORS.SUCCESS,
    });
  },
};
