const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { storage, generateId, findProduct } = require('../../utils/storage');
const { createEmbed, successEmbed, errorEmbed, COLORS } = require('../../utils/embeds');
const { syncProductChannelMessage, formatStockStatus } = require('../../utils/productEmbed');
const { sendLog } = require('../../utils/logger');

function buildCatalogPayload(guild, config) {
  const products = Object.values(config.products || {});
  const description =
    products.length === 0
      ? 'No products yet. Click **Add Product** below or run `?products add Name | Price | Stock | Details`.'
      : products
          .map(
            (p) =>
              `### ${p.name} (\`${p.id}\`)\n` +
              `**Price:** ${p.price} • **Stock:** ${formatStockStatus(Number(p.stock || 0))}` +
              `${p.channelId ? ` • **Channel:** <#${p.channelId}>` : ''}\n` +
              `${p.details || '_No details_'}`
          )
          .join('\n\n');

  const embed = createEmbed({
    title: `🛍️ ${guild.name} — Shop Products`,
    description: description.slice(0, 4000),
    color: COLORS.SHOP,
    footer: `${products.length} product(s) configured`,
  });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('shop_prod_add').setLabel('➕ Add Product').setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('shop_prod_edit')
      .setLabel('✏️ Edit Product')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(products.length === 0),
    new ButtonBuilder()
      .setCustomId('shop_prod_remove')
      .setLabel('🗑️ Remove Product')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(products.length === 0)
  );

  return { embeds: [embed], components: [row] };
}

module.exports = {
  name: 'products',
  aliases: ['product', 'shop'],
  category: 'Shop',
  permission: 'staff',
  description: 'Manages and displays shop products (name, price, details, stock) in an embed.',
  usage: '?products [add Name | Price | Stock | Details | remove <nameOrId>]',
  buildCatalogPayload,
  async execute(message, args, { config }) {
    const guild = message.guild;
    const channel = message.channel;
    const sub = (args[0] || '').toLowerCase();

    if (sub === 'add' && args.length > 1) {
      const raw = args.slice(1).join(' ');
      const [name, price, stockRaw, ...detailParts] = raw.split('|').map((s) => s.trim());
      if (!name || !price) {
        return channel.send({
          embeds: [errorEmbed('Invalid Format', 'Use `?products add Name | Price | Stock | Details`')],
        });
      }

      const stock = stockRaw !== undefined && stockRaw !== '' ? Math.max(0, parseInt(stockRaw, 10) || 0) : 0;
      const details = detailParts.join(' | ') || 'No additional details.';
      const id = generateId('PRD');
      const product = { id, name, price, details, stock, channelId: null, messageId: null };

      storage.updateGuildConfig(guild.id, (cfg) => {
        cfg.products[id] = product;
      });

      await channel.send({
        embeds: [successEmbed('Product Created', `Added **${name}** (\`${id}\`) for **${price}** (Stock: **${stock}**).`)],
      });

      await sendLog(guild, {
        title: '🛍️ Product Added',
        description: `<@${message.author.id}> created **${name}** (\`${id}\`).`,
        color: COLORS.SHOP,
      });
      return;
    }

    if ((sub === 'remove' || sub === 'delete') && args.length > 1) {
      const query = args.slice(1).join(' ');
      const product = findProduct(config, query);
      if (!product) {
        return channel.send({ embeds: [errorEmbed('Not Found', `No product matches \`${query}\`.`)] });
      }

      storage.updateGuildConfig(guild.id, (cfg) => {
        delete cfg.products[product.id];
      });

      await channel.send({
        embeds: [successEmbed('Product Removed', `Removed **${product.name}** (\`${product.id}\`).`)],
      });
      return;
    }

    if (sub === 'edit' && args.length > 1) {
      const raw = args.slice(1).join(' ');
      const [query, name, price, ...detailParts] = raw.split('|').map((s) => s.trim());
      const product = findProduct(config, query);
      if (!product) {
        return channel.send({ embeds: [errorEmbed('Not Found', `No product matches \`${query}\`.`)] });
      }

      let updated;
      storage.updateGuildConfig(guild.id, (cfg) => {
        const p = cfg.products[product.id];
        if (name) p.name = name;
        if (price) p.price = price;
        if (detailParts.length > 0 && detailParts.join(' | ')) p.details = detailParts.join(' | ');
        updated = p;
      });

      await syncProductChannelMessage(guild, updated);
      return channel.send({
        embeds: [successEmbed('Product Updated', `Updated **${updated.name}** (\`${updated.id}\`).`)],
      });
    }

    return channel.send(buildCatalogPayload(guild, storage.getGuildConfig(guild.id)));
  },
};
