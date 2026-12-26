const { PermissionFlagsBits } = require('discord.js');
const { errorEmbed, successEmbed, COLORS } = require('../../utils/embeds');
const { resolveMember } = require('../../utils/parsers');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'add',
  category: 'Tickets',
  permission: 'staff',
  description: 'Adds a user to the current ticket channel.',
  usage: '?add @user',
  async execute(message, args, { config }) {
    const ticket = config.tickets.open?.[message.channel.id];
    if (!ticket) {
      return message.channel.send({
        embeds: [errorEmbed('Not a Ticket', 'Use `?add @user` inside an open ticket channel.')],
      });
    }

    const member = args[0] ? await resolveMember(message.guild, args[0]) : null;
    if (!member) {
      return message.channel.send({ embeds: [errorEmbed('Missing User', 'Usage: `?add @user`')] });
    }

    await message.channel.permissionOverwrites.edit(member.id, {
      ViewChannel: true,
      SendMessages: true,
      ReadMessageHistory: true,
      AttachFiles: true,
    });

    await message.channel.send({
      embeds: [successEmbed('User Added', `<@${member.id}> has been added to this ticket.`)],
    });

    await sendLog(message.guild, {
      title: `➕ User Added to Ticket (#${ticket.id})`,
      description: `<@${member.id}> was added to <#${message.channel.id}> by <@${message.author.id}>.`,
      color: COLORS.INFO,
    });
  },
};
