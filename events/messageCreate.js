const { storage } = require('../utils/storage');
const { hasPermissionLevel } = require('../utils/permissions');
const { errorEmbed } = require('../utils/embeds');

module.exports = {
  name: 'messageCreate',
  async execute(message, client) {
    if (!message.guild || message.author.bot) return;

    const prefix = process.env.PREFIX || '?';
    if (!message.content.startsWith(prefix)) return;

    const rawArgs = message.content.slice(prefix.length).trim().split(/\s+/);
    const commandName = rawArgs.shift()?.toLowerCase();
    if (!commandName) return;

    const command =
      client.commands.get(commandName) ||
      client.commands.find((cmd) => Array.isArray(cmd.aliases) && cmd.aliases.includes(commandName));

    if (!command) return;

    const config = storage.getGuildConfig(message.guild.id);
    const member = message.member || (await message.guild.members.fetch(message.author.id).catch(() => null));
    if (!member) return;

    if (!hasPermissionLevel(command.permission, member, config)) {
      await message.channel
        .send({
          embeds: [
            errorEmbed('Permission Denied', `You do not have permission to use \`${prefix}${command.name}\`.`),
          ],
        })
        .catch(() => null);
      return;
    }

    try {
      await command.execute(message, rawArgs, { client, config, prefix });
    } catch (err) {
      console.error(`[Command:${command.name}] Error:`, err);
      await message.channel
        .send({
          embeds: [errorEmbed('Command Error', 'An unexpected error occurred while running that command.')],
        })
        .catch(() => null);
    }
  },
};
