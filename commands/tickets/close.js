const { errorEmbed } = require('../../utils/embeds');
const { isStaff } = require('../../utils/permissions');
const { closeTicket } = require('../../utils/ticketManager');

module.exports = {
  name: 'close',
  category: 'Tickets',
  permission: 'everyone',
  description: 'Closes the current ticket and saves an HTML transcript to logs.',
  usage: '?close [reason]',
  async execute(message, args, { config }) {
    const ticket = config.tickets.open?.[message.channel.id];
    if (!ticket) {
      return message.channel.send({
        embeds: [errorEmbed('Not a Ticket', 'This command can only be used inside an open ticket channel.')],
      });
    }

    if (message.author.id !== ticket.openerId && !isStaff(message.member, config)) {
      return message.channel.send({
        embeds: [errorEmbed('Permission Denied', 'Only staff or the ticket opener can close this ticket.')],
      });
    }

    const reason = args.join(' ') || 'Resolved';
    const res = await closeTicket(message.guild, message.channel, message.author, reason);
    if (!res.ok && res.embed) {
      return message.channel.send({ embeds: [res.embed] });
    }
  },
};
