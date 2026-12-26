const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  ModalBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
} = require('discord.js');
const { storage, generateId } = require('../utils/storage');
const { isStaff, isOwnerOrAdmin } = require('../utils/permissions');
const { errorEmbed, successEmbed, createEmbed, COLORS } = require('../utils/embeds');
const { createTicketChannel, claimTicket, closeTicket } = require('../utils/ticketManager');
const { buildGiveawayMessage } = require('../utils/giveawayManager');
const { syncProductChannelMessage } = require('../utils/productEmbed');
const { buildCatalogPayload } = require('../commands/shop/products');
const {
  STATUS_BADGE,
  buildOrderEmbed,
  applyOrderStatus,
  createNewOrder,
} = require('../commands/shop/order');
const {
  buildHelpOverviewEmbed,
  buildHelpCategoryEmbed,
  buildHelpComponents,
} = require('../commands/community/help');
const { buildTicketPanelManagerPayload } = require('../commands/tickets/ticketpanelset');
const { sendLog } = require('../utils/logger');

// Stores in-progress interactive ?order creation drafts per (guildId:staffId)
const orderDrafts = new Map();

function buildProductModal(customId, title, defaults = {}) {
  const modal = new ModalBuilder().setCustomId(customId).setTitle(title);

  const nameInput = new TextInputBuilder()
    .setCustomId('prod_name')
    .setLabel('Product Name')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(100);
  if (defaults.name) nameInput.setValue(defaults.name);

  const priceInput = new TextInputBuilder()
    .setCustomId('prod_price')
    .setLabel('Price (e.g. $4.99)')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(40);
  if (defaults.price) priceInput.setValue(defaults.price);

  const stockInput = new TextInputBuilder()
    .setCustomId('prod_stock')
    .setLabel('Stock Quantity (whole number)')
    .setStyle(TextInputStyle.Short)
    .setRequired(false)
    .setValue(String(defaults.stock ?? 0))
    .setMaxLength(10);

  const detailsInput = new TextInputBuilder()
    .setCustomId('prod_details')
    .setLabel('Details / Description')
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(false)
    .setMaxLength(1000);
  if (defaults.details) detailsInput.setValue(defaults.details);

  modal.addComponents(
    new ActionRowBuilder().addComponents(nameInput),
    new ActionRowBuilder().addComponents(priceInput),
    new ActionRowBuilder().addComponents(stockInput),
    new ActionRowBuilder().addComponents(detailsInput)
  );

  return modal;
}

function buildStatusButtons(prefix) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`${prefix}:pending`).setLabel('🟡 Pending').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`${prefix}:paid`).setLabel('🔵 Paid').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`${prefix}:delivered`).setLabel('🟢 Delivered').setStyle(ButtonStyle.Success)
  );
}

async function handleVerifyButton(interaction, config) {
  const roleId = config.verification?.roleId || config.setup?.verifiedRoleId;
  const role = roleId ? interaction.guild.roles.cache.get(roleId) : null;

  if (!role) {
    return interaction.reply({
      embeds: [errorEmbed('Verification Unavailable', 'Verified role is not configured. Contact staff.')],
      flags: MessageFlags.Ephemeral,
    });
  }

  if (interaction.member.roles.cache.has(role.id)) {
    return interaction.reply({
      embeds: [successEmbed('Already Verified', `You already have <@&${role.id}>.`)],
      flags: MessageFlags.Ephemeral,
    });
  }

  try {
    await interaction.member.roles.add(role, 'Completed verification button');
    await interaction.reply({
      embeds: [successEmbed('Verified!', `You have been verified and received <@&${role.id}>.`)],
      flags: MessageFlags.Ephemeral,
    });

    await sendLog(interaction.guild, {
      title: '✅ Member Verified',
      description: `<@${interaction.user.id}> verified and received <@&${role.id}>.`,
      color: COLORS.SUCCESS,
    });
  } catch (err) {
    await interaction.reply({
      embeds: [errorEmbed('Role Error', `Could not assign role: ${err.message}`)],
      flags: MessageFlags.Ephemeral,
    });
  }
}

async function handleGiveawayEnter(interaction, messageId) {
  const config = storage.getGuildConfig(interaction.guild.id);
  const giveaway = config.giveaways?.[messageId];

  if (!giveaway) {
    return interaction.reply({
      embeds: [errorEmbed('Giveaway Not Found', 'This giveaway is no longer active or stored.')],
      flags: MessageFlags.Ephemeral,
    });
  }
  if (giveaway.ended) {
    return interaction.reply({
      embeds: [errorEmbed('Giveaway Ended', 'This giveaway has already ended.')],
      flags: MessageFlags.Ephemeral,
    });
  }

  const already = giveaway.entrants.includes(interaction.user.id);
  let updatedGiveaway;

  storage.updateGuildConfig(interaction.guild.id, (cfg) => {
    const g = cfg.giveaways[messageId];
    if (!g) return;
    if (already) {
      g.entrants = g.entrants.filter((id) => id !== interaction.user.id);
    } else {
      g.entrants.push(interaction.user.id);
    }
    updatedGiveaway = g;
  });

  if (updatedGiveaway && interaction.message) {
    const { embed, components } = buildGiveawayMessage(updatedGiveaway);
    await interaction.message.edit({ embeds: [embed], components }).catch(() => null);
  }

  return interaction.reply({
    embeds: [
      successEmbed(
        already ? 'Entry Removed' : 'Entered Giveaway!',
        already
          ? `You left the giveaway for **${giveaway.prize}**.`
          : `You are entered to win **${giveaway.prize}**! Good luck!`
      ),
    ],
    flags: MessageFlags.Ephemeral,
  });
}

module.exports = {
  name: 'interactionCreate',
  async execute(interaction, client) {
    if (!interaction.guild) return;

    const config = storage.getGuildConfig(interaction.guild.id);

    try {
      // ==================== BUTTONS ====================
      if (interaction.isButton()) {
        const id = interaction.customId;

        if (id === 'verify_member') {
          return handleVerifyButton(interaction, config);
        }

        if (id.startsWith('ticket_open:')) {
          const categoryKey = id.split(':')[1];
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          const res = await createTicketChannel(interaction.guild, interaction.user, categoryKey);
          if (!res.ok) {
            return interaction.editReply({ embeds: [errorEmbed('Ticket Not Created', res.message)] });
          }
          return interaction.editReply({
            embeds: [successEmbed('Ticket Created', `Your ticket is ready: <#${res.channel.id}>`)],
          });
        }

        if (id.startsWith('product_buy:')) {
          const productId = id.split(':')[1];
          const product = config.products?.[productId];
          if (!product) {
            return interaction.reply({
              embeds: [errorEmbed('Product Unavailable', 'This product is no longer listed.')],
              flags: MessageFlags.Ephemeral,
            });
          }
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          const res = await createTicketChannel(interaction.guild, interaction.user, `buy_${product.id}`, {
            label: `Buy ${product.name}`,
            emoji: '🛒',
            product,
          });
          if (!res.ok) {
            return interaction.editReply({ embeds: [errorEmbed('Ticket Not Created', res.message)] });
          }
          return interaction.editReply({
            embeds: [successEmbed('Purchase Ticket Created', `Open your ticket here: <#${res.channel.id}>`)],
          });
        }

        if (id === 'ticket_claim') {
          if (!isStaff(interaction.member, config)) {
            return interaction.reply({
              embeds: [errorEmbed('Staff Only', 'Only staff members can claim tickets.')],
              flags: MessageFlags.Ephemeral,
            });
          }
          const res = await claimTicket(interaction.guild, interaction.channel, interaction.member);
          return interaction.reply({ embeds: [res.embed] });
        }

        if (id === 'ticket_close') {
          const ticket = config.tickets.open?.[interaction.channel.id];
          if (!ticket) {
            return interaction.reply({
              embeds: [errorEmbed('Not a Ticket', 'This channel is not an active ticket.')],
              flags: MessageFlags.Ephemeral,
            });
          }
          if (interaction.user.id !== ticket.openerId && !isStaff(interaction.member, config)) {
            return interaction.reply({
              embeds: [errorEmbed('Permission Denied', 'Only staff or the ticket opener can close this ticket.')],
              flags: MessageFlags.Ephemeral,
            });
          }
          await interaction.reply({ content: 'Closing ticket...', flags: MessageFlags.Ephemeral });
          return closeTicket(interaction.guild, interaction.channel, interaction.user, 'Closed via button');
        }

        if (id.startsWith('giveaway_enter:')) {
          const msgId = id.split(':')[1];
          return handleGiveawayEnter(interaction, msgId);
        }

        // ---- Order Flow Buttons ----
        if (id === 'order_flow_new') {
          if (!isStaff(interaction.member, config)) {
            return interaction.reply({ embeds: [errorEmbed('Staff Only', 'Only staff can manage orders.')], flags: MessageFlags.Ephemeral });
          }
          orderDrafts.set(`${interaction.guild.id}:${interaction.user.id}`, {});
          const userMenu = new ActionRowBuilder().addComponents(
            new UserSelectMenuBuilder().setCustomId('order_new_user').setPlaceholder('Select the customer')
          );
          return interaction.reply({
            embeds: [createEmbed({ title: '➕ New Order (1/3)', description: 'Select the **customer** for this order:', color: COLORS.SHOP })],
            components: [userMenu],
            flags: MessageFlags.Ephemeral,
          });
        }

        if (id === 'order_flow_edit') {
          if (!isStaff(interaction.member, config)) {
            return interaction.reply({ embeds: [errorEmbed('Staff Only', 'Only staff can manage orders.')], flags: MessageFlags.Ephemeral });
          }
          const orders = Object.values(config.orders || {}).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          if (orders.length === 0) {
            return interaction.reply({ embeds: [errorEmbed('No Orders', 'There are no existing orders yet.')], flags: MessageFlags.Ephemeral });
          }
          const menu = new StringSelectMenuBuilder()
            .setCustomId('order_edit_select')
            .setPlaceholder('Select an existing order to update')
            .addOptions(
              orders.slice(0, 25).map((o) => {
                const member = interaction.guild.members.cache.get(o.userId);
                const clientName = member ? member.user.username : o.userId;
                return {
                  label: `${o.id} • ${o.productName}`.slice(0, 100),
                  description: `Client: ${clientName} • Status: ${String(o.status).toUpperCase()}`.slice(0, 100),
                  value: o.id,
                };
              })
            );

          return interaction.reply({
            embeds: [createEmbed({ title: '✏️ Change Existing Order', description: 'Pick an order from the list below:', color: COLORS.SHOP })],
            components: [new ActionRowBuilder().addComponents(menu)],
            flags: MessageFlags.Ephemeral,
          });
        }

        if (id.startsWith('order_new_status:')) {
          const status = id.split(':')[1];
          const key = `${interaction.guild.id}:${interaction.user.id}`;
          const draft = orderDrafts.get(key);
          if (!draft || !draft.customerId) {
            return interaction.reply({
              embeds: [errorEmbed('Draft Expired', 'Please run `?order` again.')],
              flags: MessageFlags.Ephemeral,
            });
          }

          const created = await createNewOrder(interaction.guild, {
            customerId: draft.customerId,
            productId: draft.productId,
            productName: draft.productName,
            notes: draft.notes || '',
            status,
            staffId: interaction.user.id,
            originChannelId: interaction.channel.id,
          });
          orderDrafts.delete(key);

          await interaction.update({
            embeds: [successEmbed(`Order ${created.id} Created`, `Saved as **${status.toUpperCase()}**.`), buildOrderEmbed(created)],
            components: [],
          });
          return;
        }

        if (id.startsWith('order_edit_status:')) {
          if (!isStaff(interaction.member, config)) {
            return interaction.reply({ embeds: [errorEmbed('Staff Only', 'Only staff can update orders.')], flags: MessageFlags.Ephemeral });
          }
          const [, orderId, status] = id.split(':');
          const updated = await applyOrderStatus(interaction.guild, interaction.user.id, orderId, status);
          if (!updated) {
            return interaction.reply({ embeds: [errorEmbed('Order Not Found', `Order \`${orderId}\` no longer exists.`)], flags: MessageFlags.Ephemeral });
          }

          const embed = buildOrderEmbed(updated);
          if (config.setup.ordersChannelId && config.setup.ordersChannelId !== interaction.channel.id) {
            const ordersCh = interaction.guild.channels.cache.get(config.setup.ordersChannelId);
            if (ordersCh?.isTextBased()) await ordersCh.send({ embeds: [embed] }).catch(() => null);
          }

          await sendLog(interaction.guild, {
            title: `🧾 Order ${orderId} Updated`,
            description: `Status changed to **${status.toUpperCase()}** by <@${interaction.user.id}>.`,
            color: STATUS_BADGE[status].color,
          });

          return interaction.update({
            embeds: [successEmbed(`Order ${orderId} Updated`, `New status: **${status.toUpperCase()}**`), embed],
            components: [buildStatusButtons(`order_edit_status:${orderId}`)],
          });
        }

        // ---- Ticket Panel Preset Buttons ----
        if (id === 'tpanel_select_btn') {
          if (!isOwnerOrAdmin(interaction.member, config)) {
            return interaction.reply({ embeds: [errorEmbed('Admin Only', 'Only admins can manage ticket presets.')], flags: MessageFlags.Ephemeral });
          }
          const presets = Object.values(config.ticketPanel?.presets || {});
          const menu = new StringSelectMenuBuilder()
            .setCustomId(`tpanel_select_menu:${interaction.message.id}`)
            .setPlaceholder('Choose the active preset for ?ticketpanel')
            .addOptions(
              presets.slice(0, 25).map((p) => ({
                label: p.name.slice(0, 100),
                description: `${(p.buttons || []).length} button(s) • ${p.title}`.slice(0, 100),
                value: p.id,
              }))
            );
          return interaction.reply({
            content: 'Select which preset `?ticketpanel` should use:',
            components: [new ActionRowBuilder().addComponents(menu)],
            flags: MessageFlags.Ephemeral,
          });
        }

        if (id === 'tpanel_add_btn') {
          if (!isOwnerOrAdmin(interaction.member, config)) {
            return interaction.reply({ embeds: [errorEmbed('Admin Only', 'Only admins can manage ticket presets.')], flags: MessageFlags.Ephemeral });
          }
          const modal = new ModalBuilder()
            .setCustomId(`tpanel_add_modal:${interaction.message.id}`)
            .setTitle('Create Ticket Panel Preset');

          modal.addComponents(
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId('preset_name')
                .setLabel('Preset Name (e.g. Shop V2)')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
                .setMaxLength(50)
            ),
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId('preset_title')
                .setLabel('Embed Title')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
                .setMaxLength(150)
            ),
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId('preset_desc')
                .setLabel('Embed Message (shown in ticket panel)')
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(true)
                .setMaxLength(2000)
            ),
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId('preset_btn_count')
                .setLabel('Number of Buttons (1 to 10)')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
                .setValue('4')
                .setMaxLength(2)
            ),
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId('preset_btn_names')
                .setLabel('Button Names (comma-separated)')
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(true)
                .setPlaceholder('Nitro, Boosts, Accounts, Support')
                .setMaxLength(500)
            )
          );

          return interaction.showModal(modal);
        }

        if (id === 'tpanel_delete_btn') {
          if (!isOwnerOrAdmin(interaction.member, config)) {
            return interaction.reply({ embeds: [errorEmbed('Admin Only', 'Only admins can manage ticket presets.')], flags: MessageFlags.Ephemeral });
          }
          const customPresets = Object.values(config.ticketPanel?.presets || {}).filter((p) => p.id !== 'default');
          if (customPresets.length === 0) {
            return interaction.reply({ embeds: [errorEmbed('No Custom Presets', 'Only the Default preset exists.')], flags: MessageFlags.Ephemeral });
          }
          const menu = new StringSelectMenuBuilder()
            .setCustomId(`tpanel_delete_menu:${interaction.message.id}`)
            .setPlaceholder('Choose a preset to delete')
            .addOptions(
              customPresets.slice(0, 25).map((p) => ({
                label: p.name.slice(0, 100),
                description: `${(p.buttons || []).length} button(s)`.slice(0, 100),
                value: p.id,
              }))
            );
          return interaction.reply({
            content: 'Select a custom preset to **delete**:',
            components: [new ActionRowBuilder().addComponents(menu)],
            flags: MessageFlags.Ephemeral,
          });
        }

        // ---- Product Manager Buttons ----
        if (id === 'shop_prod_add') {
          if (!isStaff(interaction.member, config)) {
            return interaction.reply({ embeds: [errorEmbed('Staff Only', 'Only staff can manage products.')], flags: MessageFlags.Ephemeral });
          }
          return interaction.showModal(buildProductModal(`shop_modal_add:${interaction.message.id}`, 'Add Shop Product'));
        }

        if (id === 'shop_prod_edit' || id === 'shop_prod_remove') {
          if (!isStaff(interaction.member, config)) {
            return interaction.reply({ embeds: [errorEmbed('Staff Only', 'Only staff can manage products.')], flags: MessageFlags.Ephemeral });
          }
          const products = Object.values(config.products || {});
          if (products.length === 0) {
            return interaction.reply({ embeds: [errorEmbed('No Products', 'No products configured yet.')], flags: MessageFlags.Ephemeral });
          }
          const action = id === 'shop_prod_edit' ? 'edit' : 'remove';
          const menu = new StringSelectMenuBuilder()
            .setCustomId(`shop_select_${action}:${interaction.message.id}`)
            .setPlaceholder(`Select a product to ${action}`)
            .addOptions(
              products.slice(0, 25).map((p) => ({
                label: p.name.slice(0, 100),
                description: `${p.price} • Stock: ${p.stock}`.slice(0, 100),
                value: p.id,
              }))
            );

          return interaction.reply({
            content: `Choose a product to **${action}**:`,
            components: [new ActionRowBuilder().addComponents(menu)],
            flags: MessageFlags.Ephemeral,
          });
        }
      }

      // ==================== USER SELECT MENUS ====================
      if (interaction.isUserSelectMenu()) {
        if (interaction.customId === 'order_new_user') {
          const customerId = interaction.values[0];
          const key = `${interaction.guild.id}:${interaction.user.id}`;
          orderDrafts.set(key, { customerId });

          const products = Object.values(config.products || {});
          const options = [
            ...products.slice(0, 24).map((p) => ({
              label: p.name.slice(0, 100),
              description: `${p.price} • Stock: ${p.stock}`.slice(0, 100),
              value: p.id,
              emoji: '🛍️',
            })),
            {
              label: 'Custom / Unlisted Product',
              description: 'Type a product name that is not listed in the catalog',
              value: '__custom__',
              emoji: '📝',
            },
          ];

          const prodMenu = new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
              .setCustomId('order_new_product')
              .setPlaceholder('Select a product or Custom / Unlisted')
              .addOptions(options)
          );

          return interaction.update({
            embeds: [
              createEmbed({
                title: '➕ New Order (2/3)',
                description: `Customer: <@${customerId}>\nNow choose a **product** or pick **Custom / Unlisted Product**:`,
                color: COLORS.SHOP,
              }),
            ],
            components: [prodMenu],
          });
        }
      }

      // ==================== STRING SELECT MENUS ====================
      if (interaction.isStringSelectMenu()) {
        if (interaction.customId === 'help_category_select') {
          const selected = interaction.values[0];
          const prefix = process.env.PREFIX || '?';
          const embed =
            selected === '__overview__'
              ? buildHelpOverviewEmbed(interaction.guild, client.commands, interaction.member, config, prefix)
              : buildHelpCategoryEmbed(interaction.guild, client.commands, interaction.member, config, prefix, selected);
          const components = buildHelpComponents(client.commands, interaction.member, config);
          return interaction.update({ embeds: [embed], components });
        }

        if (interaction.customId === 'order_new_product') {
          const chosen = interaction.values[0];
          const key = `${interaction.guild.id}:${interaction.user.id}`;
          const draft = orderDrafts.get(key) || {};

          if (chosen === '__custom__') {
            const modal = new ModalBuilder()
              .setCustomId('order_custom_modal')
              .setTitle('Custom / Unlisted Product');

            modal.addComponents(
              new ActionRowBuilder().addComponents(
                new TextInputBuilder()
                  .setCustomId('custom_prod_name')
                  .setLabel('Product Name')
                  .setStyle(TextInputStyle.Short)
                  .setRequired(true)
                  .setMaxLength(100)
              ),
              new ActionRowBuilder().addComponents(
                new TextInputBuilder()
                  .setCustomId('custom_prod_notes')
                  .setLabel('Details / Price / Notes (optional)')
                  .setStyle(TextInputStyle.Paragraph)
                  .setRequired(false)
                  .setMaxLength(500)
              )
            );
            return interaction.showModal(modal);
          }

          const product = config.products?.[chosen];
          if (!product) {
            return interaction.reply({ embeds: [errorEmbed('Not Found', 'Selected product no longer exists.')], flags: MessageFlags.Ephemeral });
          }

          orderDrafts.set(key, {
            ...draft,
            productId: product.id,
            productName: product.name,
            notes: '',
          });

          return interaction.update({
            embeds: [
              createEmbed({
                title: '➕ New Order (3/3)',
                description: `Customer: <@${draft.customerId}>\nProduct: **${product.name}** (\`${product.id}\`)\nSelect the **initial order status**:`,
                color: COLORS.SHOP,
              }),
            ],
            components: [buildStatusButtons('order_new_status')],
          });
        }

        if (interaction.customId === 'order_edit_select') {
          const orderId = interaction.values[0];
          const order = config.orders?.[orderId];
          if (!order) {
            return interaction.reply({ embeds: [errorEmbed('Order Not Found', 'That order no longer exists.')], flags: MessageFlags.Ephemeral });
          }

          return interaction.update({
            embeds: [buildOrderEmbed(order)],
            components: [buildStatusButtons(`order_edit_status:${order.id}`)],
          });
        }

        const [prefix, targetMsgId] = interaction.customId.split(':');

        if (prefix === 'tpanel_select_menu') {
          const presetId = interaction.values[0];
          if (!config.ticketPanel?.presets?.[presetId]) {
            return interaction.reply({ embeds: [errorEmbed('Not Found', 'Preset no longer exists.')], flags: MessageFlags.Ephemeral });
          }
          const nextConfig = storage.updateGuildConfig(interaction.guild.id, (cfg) => {
            cfg.ticketPanel.activePresetId = presetId;
          });
          const mgrMsg = await interaction.channel.messages.fetch(targetMsgId).catch(() => null);
          if (mgrMsg) {
            await mgrMsg.edit(buildTicketPanelManagerPayload(nextConfig)).catch(() => null);
          }
          return interaction.update({
            content: '',
            embeds: [successEmbed('Active Preset Changed', `\`?ticketpanel\` will now use **${nextConfig.ticketPanel.presets[presetId].name}**.`)],
            components: [],
          });
        }

        if (prefix === 'tpanel_delete_menu') {
          const presetId = interaction.values[0];
          const deletedName = config.ticketPanel?.presets?.[presetId]?.name || presetId;
          const nextConfig = storage.updateGuildConfig(interaction.guild.id, (cfg) => {
            delete cfg.ticketPanel.presets[presetId];
            if (cfg.ticketPanel.activePresetId === presetId) {
              cfg.ticketPanel.activePresetId = 'default';
            }
          });
          const mgrMsg = await interaction.channel.messages.fetch(targetMsgId).catch(() => null);
          if (mgrMsg) {
            await mgrMsg.edit(buildTicketPanelManagerPayload(nextConfig)).catch(() => null);
          }
          return interaction.update({
            content: '',
            embeds: [successEmbed('Preset Deleted', `Removed preset **${deletedName}**.`)],
            components: [],
          });
        }

        const productId = interaction.values[0];
        const product = config.products?.[productId];

        if (!product) {
          return interaction.reply({ embeds: [errorEmbed('Not Found', 'Product no longer exists.')], flags: MessageFlags.Ephemeral });
        }

        if (prefix === 'shop_select_edit') {
          return interaction.showModal(
            buildProductModal(`shop_modal_edit:${productId}:${targetMsgId}`, `Edit: ${product.name.slice(0, 35)}`, product)
          );
        }

        if (prefix === 'shop_select_remove') {
          const nextConfig = storage.updateGuildConfig(interaction.guild.id, (cfg) => {
            delete cfg.products[productId];
          });
          const catalogMsg = await interaction.channel.messages.fetch(targetMsgId).catch(() => null);
          if (catalogMsg) {
            await catalogMsg.edit(buildCatalogPayload(interaction.guild, nextConfig)).catch(() => null);
          }
          return interaction.update({
            content: '',
            embeds: [successEmbed('Product Removed', `Deleted **${product.name}** (\`${productId}\`).`)],
            components: [],
          });
        }
      }

      // ==================== MODALS ====================
      if (interaction.isModalSubmit()) {
        if (interaction.customId === 'order_custom_modal') {
          const key = `${interaction.guild.id}:${interaction.user.id}`;
          const draft = orderDrafts.get(key) || {};
          const productName = interaction.fields.getTextInputValue('custom_prod_name').trim();
          const notes = interaction.fields.getTextInputValue('custom_prod_notes').trim();

          orderDrafts.set(key, {
            ...draft,
            productId: null,
            productName,
            notes,
          });

          return interaction.reply({
            embeds: [
              createEmbed({
                title: '➕ New Order (3/3)',
                description: `Customer: <@${draft.customerId}>\nCustom Product: **${productName}**\nSelect the **initial order status**:`,
                color: COLORS.SHOP,
              }),
            ],
            components: [buildStatusButtons('order_new_status')],
            flags: MessageFlags.Ephemeral,
          });
        }

        const parts = interaction.customId.split(':');

        if (parts[0] === 'tpanel_add_modal') {
          const mgrMsgId = parts[1];
          const name = interaction.fields.getTextInputValue('preset_name').trim();
          const title = interaction.fields.getTextInputValue('preset_title').trim();
          const description = interaction.fields.getTextInputValue('preset_desc').trim();
          const countRaw = parseInt(interaction.fields.getTextInputValue('preset_btn_count').trim(), 10);
          const namesRaw = interaction.fields
            .getTextInputValue('preset_btn_names')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

          const count = Number.isInteger(countRaw) ? Math.min(10, Math.max(1, countRaw)) : Math.min(10, Math.max(1, namesRaw.length || 1));
          const buttons = [];
          for (let i = 0; i < count; i++) {
            const label = (namesRaw[i] || `Ticket ${i + 1}`).slice(0, 80);
            const slug = label
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '_')
              .replace(/^_|_$/g, '')
              .slice(0, 30) || `btn_${i + 1}`;
            buttons.push({ key: `${slug}_${i + 1}`, label });
          }

          const presetId = generateId('PST');
          const nextConfig = storage.updateGuildConfig(interaction.guild.id, (cfg) => {
            cfg.ticketPanel.presets[presetId] = {
              id: presetId,
              name,
              title,
              description,
              buttons,
            };
            cfg.ticketPanel.activePresetId = presetId;
          });

          const mgrMsg = await interaction.channel.messages.fetch(mgrMsgId).catch(() => null);
          if (mgrMsg) {
            await mgrMsg.edit(buildTicketPanelManagerPayload(nextConfig)).catch(() => null);
          }

          return interaction.reply({
            embeds: [
              successEmbed(
                'Preset Created & Selected',
                `Saved **${name}** (\`${presetId}\`) with **${buttons.length}** button(s) and set it as active.`
              ),
            ],
            flags: MessageFlags.Ephemeral,
          });
        }

        if (parts[0] === 'shop_modal_add') {
          const catalogMsgId = parts[1];
          const name = interaction.fields.getTextInputValue('prod_name').trim();
          const price = interaction.fields.getTextInputValue('prod_price').trim();
          const stockRaw = interaction.fields.getTextInputValue('prod_stock').trim();
          const details = interaction.fields.getTextInputValue('prod_details').trim() || 'No additional details.';
          const stock = Math.max(0, parseInt(stockRaw, 10) || 0);
          const id = generateId('PRD');

          const nextConfig = storage.updateGuildConfig(interaction.guild.id, (cfg) => {
            cfg.products[id] = { id, name, price, details, stock, channelId: null, messageId: null };
          });

          const catalogMsg = await interaction.channel.messages.fetch(catalogMsgId).catch(() => null);
          if (catalogMsg) {
            await catalogMsg.edit(buildCatalogPayload(interaction.guild, nextConfig)).catch(() => null);
          }

          return interaction.reply({
            embeds: [successEmbed('Product Added', `Created **${name}** (\`${id}\`) — **${price}** (Stock: **${stock}**).`)],
            flags: MessageFlags.Ephemeral,
          });
        }

        if (parts[0] === 'shop_modal_edit') {
          const [, productId, catalogMsgId] = parts;
          const name = interaction.fields.getTextInputValue('prod_name').trim();
          const price = interaction.fields.getTextInputValue('prod_price').trim();
          const stockRaw = interaction.fields.getTextInputValue('prod_stock').trim();
          const details = interaction.fields.getTextInputValue('prod_details').trim() || 'No additional details.';
          const stock = Math.max(0, parseInt(stockRaw, 10) || 0);

          let updatedProduct = null;
          const nextConfig = storage.updateGuildConfig(interaction.guild.id, (cfg) => {
            if (!cfg.products[productId]) return;
            cfg.products[productId] = {
              ...cfg.products[productId],
              name,
              price,
              stock,
              details,
            };
            updatedProduct = cfg.products[productId];
          });

          if (!updatedProduct) {
            return interaction.reply({ embeds: [errorEmbed('Not Found', 'Product no longer exists.')], flags: MessageFlags.Ephemeral });
          }

          await syncProductChannelMessage(interaction.guild, updatedProduct);

          const catalogMsg = await interaction.channel.messages.fetch(catalogMsgId).catch(() => null);
          if (catalogMsg) {
            await catalogMsg.edit(buildCatalogPayload(interaction.guild, nextConfig)).catch(() => null);
          }

          return interaction.reply({
            embeds: [successEmbed('Product Updated', `Updated **${name}** (\`${productId}\`).`)],
            flags: MessageFlags.Ephemeral,
          });
        }
      }
    } catch (err) {
      console.error('[InteractionCreate] Error:', err);
      if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
        await interaction
          .reply({
            embeds: [errorEmbed('Interaction Failed', 'Something went wrong handling this action.')],
            flags: MessageFlags.Ephemeral,
          })
          .catch(() => null);
      }
    }
  },
};
