const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { storage, generateId, findProduct } = require('../../utils/storage');
const { errorEmbed, createEmbed, COLORS } = require('../../utils/embeds');
const { syncProductChannelMessage } = require('../../utils/productEmbed');
const { sendLog } = require('../../utils/logger');

const VALID_STATUSES = ['pending', 'paid', 'delivered'];

const STATUS_BADGE = {
  pending: { label: '🟡 Pending', color: COLORS.WARNING },
  paid: { label: '🔵 Paid', color: COLORS.INFO },
  delivered: { label: '🟢 Delivered', color: COLORS.SUCCESS },
};

/**
 * Builds an embed displaying an order's full details and current status.
 * @param {object} order
 * @returns {import('discord.js').EmbedBuilder}
 */
function buildOrderEmbed(order) {
  const badge = STATUS_BADGE[order.status] || STATUS_BADGE.pending;
  return createEmbed({
    title: `🧾 Order ${order.id}`,
    color: badge.color,
    fields: [
      { name: 'Customer', value: `<@${order.userId}>`, inline: true },
      { name: 'Product', value: order.productName || 'Custom Item', inline: true },
      { name: 'Status', value: badge.label, inline: true },
      { name: 'Handled By', value: `<@${order.staffId}>`, inline: true },
      { name: 'Details / Notes', value: order.notes || 'None', inline: false },
    ],
  });
}

/**
 * Updates an order's status and deducts product stock once when transitioning to paid/delivered.
 * @param {import('discord.js').Guild} guild
 * @param {string} staffId
 * @param {string} orderId
 * @param {'pending' | 'paid' | 'delivered'} status
 */
async function applyOrderStatus(guild, staffId, orderId, status) {
  let updatedOrder = null;
  let productToSync = null;

  storage.updateGuildConfig(guild.id, (cfg) => {
    const order = cfg.orders[orderId];
    if (!order) return;

    order.status = status;
    order.staffId = staffId;
    order.updatedAt = Date.now();

    if ((status === 'paid' || status === 'delivered') && !order.stockDeducted && order.productId) {
      const product = cfg.products[order.productId];
      if (product && Number(product.stock || 0) > 0) {
        product.stock = Math.max(0, Number(product.stock) - (order.quantity || 1));
        order.stockDeducted = true;
        productToSync = product;
      }
    }

    updatedOrder = order;
  });

  if (productToSync) {
    await syncProductChannelMessage(guild, productToSync);
  }

  return updatedOrder;
}

/**
 * Creates a new order, posts to the orders channel if configured, and writes an audit log.
 * @param {import('discord.js').Guild} guild
 * @param {object} params
 */
async function createNewOrder(guild, { customerId, productId, productName, notes = '', status = 'pending', staffId, originChannelId }) {
  const orderId = generateId('ORD');

  storage.updateGuildConfig(guild.id, (cfg) => {
    cfg.orders[orderId] = {
      id: orderId,
      userId: customerId,
      productId: productId || null,
      productName: productName || 'Custom Item',
      quantity: 1,
      status: 'pending',
      stockDeducted: false,
      notes,
      staffId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  });

  const created = await applyOrderStatus(guild, staffId, orderId, status);
  const embed = buildOrderEmbed(created);

  const cfg = storage.getGuildConfig(guild.id);
  if (cfg.setup.ordersChannelId && cfg.setup.ordersChannelId !== originChannelId) {
    const ordersCh = guild.channels.cache.get(cfg.setup.ordersChannelId);
    if (ordersCh?.isTextBased()) await ordersCh.send({ embeds: [embed] }).catch(() => null);
  }

  await sendLog(guild, {
    title: `🧾 Order ${orderId} (${status.toUpperCase()})`,
    description: `Customer: <@${customerId}> • Product: **${created.productName}** • Staff: <@${staffId}>`,
    color: STATUS_BADGE[status].color,
  });

  return created;
}

module.exports = {
  name: 'order',
  aliases: ['orders'],
  category: 'Shop',
  permission: 'staff',
  description: 'Creates a new order or updates an existing order (pending, paid, delivered).',
  usage: '?order  OR  ?order <ORD-ID> <pending|paid|delivered>',
  VALID_STATUSES,
  STATUS_BADGE,
  buildOrderEmbed,
  applyOrderStatus,
  createNewOrder,
  async execute(message, args, { config }) {
    const guild = message.guild;
    const channel = message.channel;
    const staffId = message.author.id;

    // Quick inline update: ?order ORD-XXXXXX paid
    if (args[0] && config.orders[args[0].toUpperCase()]) {
      const orderId = args[0].toUpperCase();
      const status = (args[1] || '').toLowerCase();
      if (!VALID_STATUSES.includes(status)) {
        return channel.send({
          embeds: [errorEmbed('Invalid Status', `Status must be one of: ${VALID_STATUSES.map((s) => `\`${s}\``).join(', ')}`)],
        });
      }

      const updated = await applyOrderStatus(guild, staffId, orderId, status);
      const embed = buildOrderEmbed(updated);
      await channel.send({ embeds: [embed] });

      if (config.setup.ordersChannelId && config.setup.ordersChannelId !== channel.id) {
        const ordersCh = guild.channels.cache.get(config.setup.ordersChannelId);
        if (ordersCh?.isTextBased()) await ordersCh.send({ embeds: [embed] }).catch(() => null);
      }

      await sendLog(guild, {
        title: `🧾 Order ${orderId} Updated`,
        description: `Status changed to **${status.toUpperCase()}** by <@${staffId}>.`,
        color: STATUS_BADGE[status].color,
      });
      return;
    }

    // Interactive Order Menu: Make New Order vs Change Existing Order
    const promptEmbed = createEmbed({
      title: '🧾 Order Manager',
      description: 'Choose whether you want to **create a new order** or **change an existing order**.',
      color: COLORS.SHOP,
    });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('order_flow_new')
        .setLabel('➕ Make New Order')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId('order_flow_edit')
        .setLabel('✏️ Change Existing Order')
        .setStyle(ButtonStyle.Primary)
        .setDisabled(Object.keys(config.orders || {}).length === 0)
    );

    return channel.send({ embeds: [promptEmbed], components: [row] });
  },
};
