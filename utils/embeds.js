const { EmbedBuilder } = require('discord.js');

const COLORS = {
  PRIMARY: 0x5865f2,
  SUCCESS: 0x57f287,
  WARNING: 0xfee75c,
  ERROR: 0xed4245,
  SHOP: 0x9b59b6,
  INFO: 0x3498db,
};

/**
 * Parses a hex color string like "#ff5500" or "ff5500" into an integer, or returns fallback.
 * @param {string} input
 * @param {number} [fallback]
 * @returns {number}
 */
function parseHexColor(input, fallback = COLORS.PRIMARY) {
  if (!input || typeof input !== 'string') return fallback;
  const normalized = input.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return fallback;
  return parseInt(normalized, 16);
}

/**
 * Creates a styled EmbedBuilder with optional fields and timestamp.
 * @param {object} options
 * @returns {EmbedBuilder}
 */
function createEmbed({ title, description, color = COLORS.PRIMARY, fields, footer, image, thumbnail } = {}) {
  const embed = new EmbedBuilder().setColor(color).setTimestamp();
  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (Array.isArray(fields) && fields.length > 0) embed.addFields(fields);
  if (footer) embed.setFooter(typeof footer === 'string' ? { text: footer } : footer);
  if (image) embed.setImage(image);
  if (thumbnail) embed.setThumbnail(thumbnail);
  return embed;
}

function successEmbed(title, description, fields) {
  return createEmbed({ title: `✅ ${title}`, description, color: COLORS.SUCCESS, fields });
}

function errorEmbed(title, description) {
  return createEmbed({ title: `❌ ${title}`, description, color: COLORS.ERROR });
}

function infoEmbed(title, description, fields) {
  return createEmbed({ title, description, color: COLORS.INFO, fields });
}

module.exports = {
  COLORS,
  parseHexColor,
  createEmbed,
  successEmbed,
  errorEmbed,
  infoEmbed,
};
