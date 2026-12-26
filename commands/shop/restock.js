const { storage, findProduct } = require('../../utils/storage');
const { successEmbed, errorEmbed, COLORS } = require('../../utils/embeds');
const { askUserMessage } = require('../../utils/parsers');
const { syncProductChannelMessage } = require('../../utils/productEmbed');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'restock',
  category: 'Shop',
  permission: 'staff',
  description: 'Adds stock quantity to a product and refreshes its assigned product embed.',
  usage: '?restock <productNameOrId> <amount>',
  async execute(message, args, { config }) {
    const guild = message.guild;
    const channel = message.channel;
    const userId = message.author.id;

    const allProducts = Object.values(config.products || {});
    if (allProducts.length === 0) {
      return channel.send({ embeds: [errorEmbed('No Products', 'Add products first with `?products`.')] });
    }

    let productQuery = null;
    let amount = null;

    if (args.length >= 2) {
      const parsedLast = parseInt(args[args.length - 1], 10);
      if (!Number.isNaN(parsedLast)) {
        amount = parsedLast;
        productQuery = args.slice(0, -1).join(' ');
      }
    }

    if (!productQuery) {
      const list = allProducts.map((p) => `• **${p.name}** (\`${p.id}\`) — Current: **${p.stock}**`).join('\n');
      const reply = await askUserMessage(
        channel,
        userId,
        `📦 **Restock (1/2)**: Which product do you want to restock?\n${list}`
      );
      if (!reply) return;
      productQuery = reply.content;
    }

    const product = findProduct(storage.getGuildConfig(guild.id), productQuery);
    if (!product) {
      return channel.send({ embeds: [errorEmbed('Product Not Found', `No product matches \`${productQuery}\`.`)] });
    }

    if (amount === null) {
      const amtReply = await askUserMessage(
        channel,
        userId,
        `🔢 **Restock (2/2)**: How many units to add to **${product.name}**?`
      );
      if (!amtReply) return;
      amount = parseInt(amtReply.content.trim(), 10);
    }

    if (!Number.isInteger(amount) || amount <= 0) {
      return channel.send({ embeds: [errorEmbed('Invalid Amount', 'Please enter a positive whole number.')] });
    }

    let updatedProduct;
    storage.updateGuildConfig(guild.id, (cfg) => {
      cfg.products[product.id].stock = Number(cfg.products[product.id].stock || 0) + amount;
      updatedProduct = cfg.products[product.id];
    });

    await syncProductChannelMessage(guild, updatedProduct);

    await channel.send({
      embeds: [
        successEmbed(
          'Product Restocked',
          `Added **+${amount}** to **${updatedProduct.name}**.\nNew Stock: **${updatedProduct.stock}**`
        ),
      ],
    });

    await sendLog(guild, {
      title: '📦 Product Restocked',
      description: `<@${userId}> added **+${amount}** to **${updatedProduct.name}** (\`${updatedProduct.id}\`).`,
      fields: [{ name: 'New Stock', value: String(updatedProduct.stock), inline: true }],
      color: COLORS.SUCCESS,
    });
  },
};
