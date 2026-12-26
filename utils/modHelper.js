const { errorEmbed } = require('./embeds');
const { resolveMember } = require('./parsers');
const { canModerateTarget } = require('./permissions');

/**
 * Resolves a moderation target member and checks role hierarchy permissions.
 * Replies with an error embed automatically if validation fails.
 * @param {import('discord.js').Message} message
 * @param {string} targetArg
 * @returns {Promise<import('discord.js').GuildMember | null>}
 */
async function validateModTarget(message, targetArg) {
  if (!targetArg) {
    await message.channel.send({ embeds: [errorEmbed('Missing User', 'Please mention a user or provide their ID.')] });
    return null;
  }

  const target = await resolveMember(message.guild, targetArg);
  if (!target) {
    await message.channel.send({ embeds: [errorEmbed('User Not Found', 'Could not find that member in this server.')] });
    return null;
  }

  const botMember = message.guild.members.me || (await message.guild.members.fetchMe().catch(() => null));
  const check = canModerateTarget(message.member, target, botMember);
  if (!check.ok) {
    await message.channel.send({ embeds: [errorEmbed('Cannot Moderate User', check.reason)] });
    return null;
  }

  return target;
}

module.exports = {
  validateModTarget,
};
