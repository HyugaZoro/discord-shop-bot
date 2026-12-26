const { errorEmbed, successEmbed, COLORS } = require('../../utils/embeds');
const { resolveMember } = require('../../utils/parsers');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'remove',
  category: 'Tickets',
  permission: 'staff',
  description: 'Removes a user from the current ticket channel.',
  usage: '?remove @user',
  async execute(message, args, { config }) {
    const ticket = config.tickets.open?.[message.channel.id];
    if (!ticket) {
      return message.channel.send({
        embeds: [errorEmbed('Not a Ticket', 'Use `?remove @user` inside an open ticket channel.')],
      });
    }

    const member = args[0] ? await resolveMember(message.guild, args[0]) : null;
    if (!member) {
      return message.channel.send({ embeds: [errorEmbed('Missing User', 'Usage: `?remove @user`')] });
    }

    if (member.id === ticket.openerId) {
      return message.channel.send({
        embeds: [errorEmbed('Cannot Remove Opener', 'You cannot remove the ticket opener. Use `?close` instead.')],
      });
    }

    await message.channel.permissionOverwrites.delete(member.id);

    await message.channel.send({
      embeds: [successEmbed('User Removed', `<@${member.id}> has been removed from this ticket.`)],
    });

    await sendLog(message.guild, {
      title: `➖ User Removed from Ticket (#${ticket.id})`,
      description: `<@${member.id}> was removed from <#${message.channel.id}> by <@${message.author.id}>.`,
      color: COLORS.WARNING,
    });
  },
};
