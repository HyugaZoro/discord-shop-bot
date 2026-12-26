const { claimTicket } = require('../../utils/ticketManager');

module.exports = {
  name: 'claim',
  category: 'Tickets',
  permission: 'staff',
  description: 'Assigns the current ticket to you.',
  usage: '?claim',
  async execute(message) {
    const result = await claimTicket(message.guild, message.channel, message.member);
    return message.channel.send({ embeds: [result.embed] });
  },
};
