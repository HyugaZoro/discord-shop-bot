const { storage, generateId, findProduct } = require('../../utils/storage');
const { successEmbed, errorEmbed, createEmbed, COLORS } = require('../../utils/embeds');
const { resolveMember, askUserMessage } = require('../../utils/parsers');
const { syncProductChannelMessage } = require('../../utils/productEmbed');
const { sendLog } = require('../../utils/logger');

const VALID_STATUSES = ['pending', 'paid', 'delivered'];

const STATUS_BADGE = {
  pending: { label: '🟡 Pending', color: COLORS.WARNING },
  paid: { label: '🔵 Paid', color: COLORS.INFO },
  delivered: { label: '🟢 Delivered', color: COLORS.SUCCESS },
};

function buildOrderEmbed(order, productName) {
  const badge = STATUS_BADGE[order.status] || STATUS_BADGE.pending;
  return createEmbed({
    title: `🧾 Order ${order.id}`,
    color: badge.color,
    fields: [
      { name: 'Customer', value: `<@${order.userId}>`, inline: true },
      { name: 'Product', value: productName || order.productName || 'Custom Item', inline: true },
      { name: 'Status', value: badge.label, inline: true },
      { name: 'Handled By', value: `<@${order.staffId}>`, inline: true },
      { name: 'Notes', value: order.notes || 'None', inline: false },
    ],
  });
}

async function applyOrderStatus(guild, staffId, orderId, status) {
  let updatedOrder = null;
  let productToSync = null;

  storage.updateGuildConfig(guild.id, (cfg) => {
    const order = cfg.orders[orderId];
    if (!order) return;

    order.status = status;
    order.staffId = staffId;
    order.updatedAt = Date.now();

    // Deduct stock once when order moves to paid or delivered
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

module.exports = {
  name: 'order',
  aliases: ['orders'],
  category: 'Shop',
  permission: 'staff',
  description: 'Creates an order or updates an order status (pending, paid, delivered).',
  usage: '?order <orderId> <pending|paid|delivered>  OR  ?order @user <pending|paid|delivered> <product>',
  async execute(message, args, { config }) {
    const guild = message.guild;
    const channel = message.channel;
    const staffId = message.author.id;

    // Case 1: Update existing order by ID: ?order ORD-123456 paid
    if (args[0] && config.orders[args[0].toUpperCase()]) {
      const orderId = args[0].toUpperCase();
      const status = (args[1] || '').toLowerCase();
      if (!VALID_STATUSES.includes(status)) {
        return channel.send({
          embeds: [errorEmbed('Invalid Status', `Status must be one of: ${VALID_STATUSES.map((s) => `\`${s}\``).join(', ')}`)],
        });
      }

      const updated = await applyOrderStatus(guild, staffId, orderId, status);
      const embed = buildOrderEmbed(updated, updated.productName);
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

    // Case 2: Inline create/mark: ?order @user <pending|paid|delivered> <product>
    let targetMember = args[0] ? await resolveMember(guild, args[0]) : null;
    let status = args[1] ? args[1].toLowerCase() : null;
    let productInput = args.slice(2).join(' ');

    if (targetMember && !VALID_STATUSES.includes(status)) {
      // Allow ?order @user <product> <status> as well
      const lastArg = args[args.length - 1]?.toLowerCase();
      if (args.length >= 3 && VALID_STATUSES.includes(lastArg)) {
        status = lastArg;
        productInput = args.slice(1, -1).join(' ');
      } else {
        productInput = args.slice(1).join(' ');
        status = null;
      }
    }

    // Case 3: Interactive wizard when missing fields
    if (!targetMember) {
      const custReply = await askUserMessage(
        channel,
        staffId,
        '🧾 **Order Manager (1/3)**: Mention the **customer** (or type an existing `ORD-...` ID to update):'
      );
      if (!custReply) return;

      const maybeId = custReply.content.trim().toUpperCase();
      if (storage.getGuildConfig(guild.id).orders[maybeId]) {
        const stReply = await askUserMessage(
          channel,
          staffId,
          `📌 Enter new status for \`${maybeId}\`: \`pending\`, \`paid\`, or \`delivered\``
        );
        if (!stReply) return;
        const nextStatus = stReply.content.trim().toLowerCase();
        if (!VALID_STATUSES.includes(nextStatus)) {
          return channel.send({ embeds: [errorEmbed('Invalid Status', 'Use `pending`, `paid`, or `delivered`.')] });
        }
        const updated = await applyOrderStatus(guild, staffId, maybeId, nextStatus);
        return channel.send({ embeds: [buildOrderEmbed(updated, updated.productName)] });
      }

      targetMember = await resolveMember(guild, custReply.content);
      if (!targetMember) {
        return channel.send({ embeds: [errorEmbed('Customer Not Found', 'Could not find that member in this server.')] });
      }
    }

    if (!productInput) {
      const prodReply = await askUserMessage(
        channel,
        staffId,
        '🛍️ **Order Manager (2/3)**: Enter the **product name or ID** (e.g. `Nitro Boost`):'
      );
      if (!prodReply) return;
      productInput = prodReply.content.trim();
    }

    if (!status || !VALID_STATUSES.includes(status)) {
      const stReply = await askUserMessage(
        channel,
        staffId,
        '📌 **Order Manager (3/3)**: Enter the order status: `pending`, `paid`, or `delivered`'
      );
      if (!stReply) return;
      status = stReply.content.trim().toLowerCase();
    }

    if (!VALID_STATUSES.includes(status)) {
      return channel.send({
        embeds: [errorEmbed('Invalid Status', `Status must be one of: ${VALID_STATUSES.map((s) => `\`${s}\``).join(', ')}`)],
      });
    }

    const latestConfig = storage.getGuildConfig(guild.id);
    const matchedProduct = findProduct(latestConfig, productInput);
    const orderId = generateId('ORD');

    storage.updateGuildConfig(guild.id, (cfg) => {
      cfg.orders[orderId] = {
        id: orderId,
        userId: targetMember.id,
        productId: matchedProduct ? matchedProduct.id : null,
        productName: matchedProduct ? matchedProduct.name : productInput,
        quantity: 1,
        status: 'pending',
        stockDeducted: false,
        notes: '',
        staffId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    });

    const createdOrder = await applyOrderStatus(guild, staffId, orderId, status);
    const embed = buildOrderEmbed(createdOrder, createdOrder.productName);

    await channel.send({
      embeds: [successEmbed(`Order ${orderId} Recorded`, `Marked as **${status.toUpperCase()}**.`), embed],
    });

    if (latestConfig.setup.ordersChannelId && latestConfig.setup.ordersChannelId !== channel.id) {
      const ordersCh = guild.channels.cache.get(latestConfig.setup.ordersChannelId);
      if (ordersCh?.isTextBased()) await ordersCh.send({ embeds: [embed] }).catch(() => null);
    }

    await sendLog(guild, {
      title: `🧾 Order ${orderId} (${status.toUpperCase()})`,
      description: `Customer: <@${targetMember.id}> • Product: **${createdOrder.productName}** • Staff: <@${staffId}>`,
      color: STATUS_BADGE[status].color,
    });
  },
};
