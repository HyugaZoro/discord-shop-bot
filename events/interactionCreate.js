const {
  ActionRowBuilder,
  MessageFlags,
  ModalBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');
const { storage, generateId } = require('../utils/storage');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed, COLORS } = require('../utils/embeds');
const { createTicketChannel, claimTicket, closeTicket } = require('../utils/ticketManager');
const { buildGiveawayMessage } = require('../utils/giveawayManager');
const { syncProductChannelMessage } = require('../utils/productEmbed');
const { buildCatalogPayload } = require('../commands/shop/products');
const { sendLog } = require('../utils/logger');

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
  async execute(interaction) {
    if (!interaction.guild) return;

    const config = storage.getGuildConfig(interaction.guild.id);

    try {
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

      if (interaction.isStringSelectMenu()) {
        const [prefix, catalogMsgId] = interaction.customId.split(':');
        const productId = interaction.values[0];
        const product = config.products?.[productId];

        if (!product) {
          return interaction.reply({ embeds: [errorEmbed('Not Found', 'Product no longer exists.')], flags: MessageFlags.Ephemeral });
        }

        if (prefix === 'shop_select_edit') {
          return interaction.showModal(
            buildProductModal(`shop_modal_edit:${productId}:${catalogMsgId}`, `Edit: ${product.name.slice(0, 35)}`, product)
          );
        }

        if (prefix === 'shop_select_remove') {
          const nextConfig = storage.updateGuildConfig(interaction.guild.id, (cfg) => {
            delete cfg.products[productId];
          });
          const catalogMsg = await interaction.channel.messages.fetch(catalogMsgId).catch(() => null);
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

      if (interaction.isModalSubmit()) {
        const parts = interaction.customId.split(':');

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
