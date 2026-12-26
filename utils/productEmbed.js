const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { createEmbed, COLORS } = require('./embeds');
const { storage } = require('./storage');

/**
 * Formats a stock badge string for product embeds.
 * @param {number} stock
 * @returns {string}
 */
function formatStockStatus(stock) {
  if (stock <= 0) return '🔴 Out of Stock (0)';
  if (stock <= 3) return `🟡 Low Stock (${stock})`;
  return `🟢 In Stock (${stock})`;
}

/**
 * Builds the display embed for a single shop product.
 * @param {object} product
 * @returns {import('discord.js').EmbedBuilder}
 */
function buildProductEmbed(product) {
  return createEmbed({
    title: `🛍️ ${product.name}`,
    description: product.details || 'No additional details provided.',
    color: COLORS.SHOP,
    fields: [
      { name: 'Price', value: `**${product.price}**`, inline: true },
      { name: 'Availability', value: formatStockStatus(Number(product.stock || 0)), inline: true },
      { name: 'Product ID', value: `\`${product.id}\``, inline: true },
    ],
  });
}

/**
 * Builds the "Buy <Product Name>" button row for product channel embeds.
 * @param {object} product
 * @returns {ActionRowBuilder[]}
 */
function buildProductComponents(product) {
  const label = `Buy ${product.name}`.slice(0, 80);
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`product_buy:${product.id}`)
      .setLabel(label)
      .setEmoji('🛒')
      .setStyle(ButtonStyle.Success)
  );
  return [row];
}

/**
 * Posts or updates a product's embed and Buy button in its assigned Discord channel (if configured).
 * @param {import('discord.js').Guild} guild
 * @param {object} product
 */
async function syncProductChannelMessage(guild, product) {
  if (!guild || !product?.channelId) return;

  try {
    const channel =
      guild.channels.cache.get(product.channelId) ||
      (await guild.channels.fetch(product.channelId).catch(() => null));
    if (!channel || !channel.isTextBased()) return;

    const embed = buildProductEmbed(product);
    const components = buildProductComponents(product);

    if (product.messageId) {
      const existing = await channel.messages.fetch(product.messageId).catch(() => null);
      if (existing) {
        await existing.edit({ embeds: [embed], components });
        return;
      }
    }

    const sent = await channel.send({ embeds: [embed], components });
    storage.updateGuildConfig(guild.id, (cfg) => {
      if (cfg.products[product.id]) {
        cfg.products[product.id].messageId = sent.id;
      }
    });
  } catch (err) {
    console.error(`[ProductEmbed] Failed to sync product ${product.id}:`, err.message);
  }
}

module.exports = {
  formatStockStatus,
  buildProductEmbed,
  buildProductComponents,
  syncProductChannelMessage,
};
