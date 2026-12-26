const { storage } = require('../../utils/storage');
const { errorEmbed, successEmbed, COLORS } = require('../../utils/embeds');
const { pickWinners } = require('../../utils/giveawayManager');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'reroll',
  aliases: ['greroll'],
  category: 'Community',
  permission: 'staff',
  description: 'Picks a new winner for an ended giveaway.',
  usage: '?reroll [giveawayMessageId]',
  async execute(message, args, { config }) {
    const giveaways = Object.values(config.giveaways || {});
    if (giveaways.length === 0) {
      return message.channel.send({ embeds: [errorEmbed('No Giveaways', 'No giveaways have been recorded yet.')] });
    }

    let giveaway = args[0] ? config.giveaways[args[0].trim()] : null;
    if (!giveaway && !args[0]) {
      // Default to the most recently ended giveaway
      const endedList = giveaways.filter((g) => g.ended).sort((a, b) => b.endTime - a.endTime);
      giveaway = endedList[0] || null;
    }

    if (!giveaway) {
      return message.channel.send({
        embeds: [errorEmbed('Giveaway Not Found', 'Provide a valid giveaway message ID: `?reroll <messageId>`.')],
      });
    }

    if (!giveaway.ended) {
      return message.channel.send({
        embeds: [errorEmbed('Still Running', 'That giveaway has not ended yet.')],
      });
    }

    if (!giveaway.entrants || giveaway.entrants.length === 0) {
      return message.channel.send({
        embeds: [errorEmbed('No Entrants', 'There are no entrants to reroll from.')],
      });
    }

    let newWinners = pickWinners(giveaway.entrants, 1, giveaway.winners || []);
    if (newWinners.length === 0) {
      // Fallback if all entrants had already won once
      newWinners = pickWinners(giveaway.entrants, 1);
    }

    const winnerId = newWinners[0];
    storage.updateGuildConfig(message.guild.id, (cfg) => {
      const g = cfg.giveaways[giveaway.messageId];
      if (g) {
        g.winners = [...new Set([...(g.winners || []), winnerId])];
      }
    });

    await message.channel.send({
      content: `🎉 Congratulations <@${winnerId}>! You are the new rerolled winner for **${giveaway.prize}**!`,
      embeds: [successEmbed('Giveaway Rerolled', `New winner for **${giveaway.prize}**: <@${winnerId}>`)],
    });

    await sendLog(message.guild, {
      title: '🎲 Giveaway Rerolled',
      description: `New winner <@${winnerId}> picked by <@${message.author.id}> for **${giveaway.prize}**.`,
      color: COLORS.INFO,
    });
  },
};
