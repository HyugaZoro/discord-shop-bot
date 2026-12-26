const { ActivityType } = require('discord.js');
const { resumeGiveaways } = require('../utils/giveawayManager');

module.exports = {
  name: 'ready',
  once: true,
  execute(client) {
    console.log(`[Bot] Logged in as ${client.user.tag} (${client.user.id})`);
    const prefix = process.env.PREFIX || '?';
    client.user.setActivity(`${prefix}help | Shop Bot`, { type: ActivityType.Watching });
    resumeGiveaways(client);
  },
};
