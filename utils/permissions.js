const { PermissionFlagsBits } = require('discord.js');

/**
 * Checks if a member is the server owner or configured bot owner.
 * @param {import('discord.js').GuildMember} member
 * @param {object} config
 * @returns {boolean}
 */
function isOwner(member, config) {
  if (!member) return false;
  if (member.id === member.guild?.ownerId) return true;
  if (config?.setup?.ownerId && member.id === config.setup.ownerId) return true;
  return false;
}

/**
 * Checks if a member has Owner or Admin privileges.
 * @param {import('discord.js').GuildMember} member
 * @param {object} config
 * @returns {boolean}
 */
function isOwnerOrAdmin(member, config) {
  if (!member) return false;
  if (isOwner(member, config)) return true;
  if (member.permissions?.has(PermissionFlagsBits.Administrator)) return true;

  const adminRoles = config?.setup?.adminRoleIds || [];
  return adminRoles.some((roleId) => member.roles?.cache?.has(roleId));
}

/**
 * Checks if a member has Staff privileges (Owner, Admin, configured Staff role, or ManageGuild fallback).
 * @param {import('discord.js').GuildMember} member
 * @param {object} config
 * @returns {boolean}
 */
function isStaff(member, config) {
  if (!member) return false;
  if (isOwnerOrAdmin(member, config)) return true;

  const staffRoles = config?.setup?.staffRoleIds || [];
  if (staffRoles.length > 0) {
    return staffRoles.some((roleId) => member.roles?.cache?.has(roleId));
  }

  return member.permissions?.has(PermissionFlagsBits.ManageGuild) || false;
}

/**
 * Checks if a member holds the configured Client role.
 * @param {import('discord.js').GuildMember} member
 * @param {object} config
 * @returns {boolean}
 */
function isClient(member, config) {
  if (!member) return false;
  const clientRoleId = config?.setup?.clientRoleId;
  if (!clientRoleId) return false;
  return member.roles?.cache?.has(clientRoleId) || false;
}

/**
 * Evaluates whether a command's permission tier allows execution by the member.
 * @param {'owner_admin' | 'staff' | 'client' | 'everyone'} level
 * @param {import('discord.js').GuildMember} member
 * @param {object} config
 * @returns {boolean}
 */
function hasPermissionLevel(level, member, config) {
  switch (level) {
    case 'owner_admin':
      return isOwnerOrAdmin(member, config);
    case 'staff':
      return isStaff(member, config);
    case 'client':
      return isClient(member, config) || isStaff(member, config);
    case 'everyone':
    default:
      return true;
  }
}

/**
 * Validates role hierarchy before executing a moderation action against a target member.
 * @param {import('discord.js').GuildMember} moderator
 * @param {import('discord.js').GuildMember} target
 * @param {import('discord.js').GuildMember} botMember
 * @returns {{ ok: boolean, reason?: string }}
 */
function canModerateTarget(moderator, target, botMember) {
  if (!target) {
    return { ok: false, reason: 'Target member was not found in this server.' };
  }
  if (target.id === moderator.id) {
    return { ok: false, reason: 'You cannot moderate yourself.' };
  }
  if (target.id === moderator.guild.ownerId) {
    return { ok: false, reason: 'You cannot moderate the server owner.' };
  }
  if (
    moderator.id !== moderator.guild.ownerId &&
    moderator.roles.highest.position <= target.roles.highest.position
  ) {
    return { ok: false, reason: 'Your highest role must be above the target member.' };
  }
  if (botMember && botMember.roles.highest.position <= target.roles.highest.position) {
    return { ok: false, reason: 'My highest role must be above the target member.' };
  }
  return { ok: true };
}

module.exports = {
  isOwner,
  isOwnerOrAdmin,
  isStaff,
  isClient,
  hasPermissionLevel,
  canModerateTarget,
};
