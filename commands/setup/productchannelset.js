const { ChannelType } = require('discord.js');
const { storage, findProduct } = require('../../utils/storage');
const { successEmbed, errorEmbed, COLORS } = require('../../utils/embeds');
const { resolveChannel, askUserMessage } = require('../../utils/parsers');
const { syncProductChannelMessage } = require('../../utils/productEmbed');
const { sendLog } = require('../../utils/logger');

module.exports = {
  name: 'productchannelset',
  category: 'Setup',
  permission: 'owner_admin',
  description: 'Assigns a dedicated channel to a product and posts/updates its embed there.',
  usage: '?productchannelset <productNameOrId> <#channel>',
  async execute(message, args, { config }) {
    const guild = message.guild;
    const channel = message.channel;
    const userId = message.author.id;

    const allProducts = Object.values(config.products || {});
    if (allProducts.length === 0) {
      return channel.send({
        embeds: [errorEmbed('No Products Found', 'Create a product first using `?products` before assigning channels.')],
      });
    }

    let productQuery = null;
    let targetChannel = null;

    if (args.length >= 2) {
      const maybeChannel = await resolveChannel(guild, args[args.length - 1], [
        ChannelType.GuildText,
        ChannelType.GuildAnnouncement,
      ]);
      if (maybeChannel) {
        targetChannel = maybeChannel;
        productQuery = args.slice(0, -1).join(' ');
      }
    }

    if (!productQuery) {
      const productList = allProducts.map((p) => `• **${p.name}** (\`${p.id}\`)`).join('\n');
      const prodReply = await askUserMessage(
        channel,
        userId,
        `🛍️ **Product Channel Setup (1/2)**: Reply with the **product name or ID**:\n${productList}`
      );
      if (!prodReply) return;
      productQuery = prodReply.content;
    }

    const product = findProduct(storage.getGuildConfig(guild.id), productQuery);
    if (!product) {
      return channel.send({
        embeds: [errorEmbed('Product Not Found', `Could not find a product matching \`${productQuery}\`.`)],
      });
    }

    if (!targetChannel) {
      const chReply = await askUserMessage(
        channel,
        userId,
        `📌 **Product Channel Setup (2/2)**: Mention the channel for **${product.name}**:`
      );
      if (!chReply) return;
      targetChannel = await resolveChannel(guild, chReply.content, [
        ChannelType.GuildText,
        ChannelType.GuildAnnouncement,
      ]);
    }

    if (!targetChannel) {
      return channel.send({ embeds: [errorEmbed('Invalid Channel', 'Please mention a valid text channel.')] });
    }

    let updatedProduct;
    storage.updateGuildConfig(guild.id, (cfg) => {
      cfg.products[product.id].channelId = targetChannel.id;
      cfg.products[product.id].messageId = null;
      updatedProduct = cfg.products[product.id];
    });

    await syncProductChannelMessage(guild, updatedProduct);

    await channel.send({
      embeds: [
        successEmbed(
          'Product Channel Assigned',
          `**${updatedProduct.name}** (\`${updatedProduct.id}\`) is now linked to <#${targetChannel.id}>.`
        ),
      ],
    });

    await sendLog(guild, {
      title: '🛍️ Product Channel Assigned',
      description: `**${updatedProduct.name}** linked to <#${targetChannel.id}> by <@${userId}>.`,
      color: COLORS.INFO,
    });
  },
};
