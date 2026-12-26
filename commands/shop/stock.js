const { createEmbed, COLORS } = require('../../utils/embeds');
const { formatStockStatus } = require('../../utils/productEmbed');

module.exports = {
  name: 'stock',
  category: 'Shop',
  permission: 'staff',
  description: 'Displays current stock quantities for all shop products.',
  usage: '?stock',
  async execute(message, _args, { config }) {
    const products = Object.values(config.products || {});

    if (products.length === 0) {
      return message.channel.send({
        embeds: [createEmbed({ title: '📦 Current Stock', description: 'No products configured yet. Use `?products` to add items.', color: COLORS.SHOP })],
      });
    }

    const lines = products.map(
      (p) => `• **${p.name}** (\`${p.id}\`) — **${p.price}** — ${formatStockStatus(Number(p.stock || 0))}`
    );

    const totalUnits = products.reduce((sum, p) => sum + Number(p.stock || 0), 0);

    return message.channel.send({
      embeds: [
        createEmbed({
          title: `📦 ${message.guild.name} — Inventory Stock`,
          description: lines.join('\n'),
          color: COLORS.SHOP,
          footer: `${products.length} product(s) • ${totalUnits} total unit(s) in stock`,
        }),
      ],
    });
  },
};
