const { createEmbed, COLORS } = require('../../utils/embeds');

module.exports = {
  name: 'ping',
  category: 'Community',
  permission: 'everyone',
  description: 'Checks if the bot is online and shows response latency.',
  usage: '?ping',
  async execute(message, _args, { client }) {
    const sent = await message.channel.send('🏓 Pinging...');
    const roundTrip = sent.createdTimestamp - message.createdTimestamp;
    const wsPing = Math.round(client.ws.ping);

    await sent.edit({
      content: '',
      embeds: [
        createEmbed({
          title: '🏓 Pong!',
          description: 'Bot is online and responding.',
          color: COLORS.SUCCESS,
          fields: [
            { name: 'Bot Latency', value: `\`${roundTrip}ms\``, inline: true },
            { name: 'Discord API Ping', value: `\`${wsPing}ms\``, inline: true },
          ],
        }),
      ],
    });
  },
};
