const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { parseDuration, formatDuration, MAX_DISCORD_TIMEOUT_MS } = require('../utils/duration');
const { Storage, findProduct, generateId } = require('../utils/storage');
const { isOwner, isOwnerOrAdmin, isStaff, isClient, hasPermissionLevel, canModerateTarget } = require('../utils/permissions');
const { escapeHtml, buildHtmlTranscript } = require('../utils/transcript');
const { pickWinners } = require('../utils/giveawayManager');
const { parseHexColor, createEmbed, COLORS } = require('../utils/embeds');
const { buildProductComponents } = require('../utils/productEmbed');
const { extractId } = require('../utils/parsers');

describe('Duration utilities', () => {
  it('parses single and compound durations', () => {
    assert.equal(parseDuration('30s'), 30_000);
    assert.equal(parseDuration('10m'), 600_000);
    assert.equal(parseDuration('2h'), 7_200_000);
    assert.equal(parseDuration('1d'), 86_400_000);
    assert.equal(parseDuration('1h30m'), 5_400_000);
    assert.equal(parseDuration('bad'), null);
    assert.equal(parseDuration('-5m'), null);
  });

  it('formats durations cleanly', () => {
    assert.equal(formatDuration(90_000), '1m 30s');
    assert.equal(formatDuration(MAX_DISCORD_TIMEOUT_MS), '28d');
  });
});

describe('Storage & Product helpers', () => {
  it('persists guild configs atomically and finds products', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meetshop-test-'));
    try {
      const store = new Storage(tmpDir);
      const id = generateId('PRD');
      assert.match(id, /^PRD-[A-F0-9]{6}$/);

      store.updateGuildConfig('12345', (cfg) => {
        cfg.setup.ownerId = '999';
        cfg.products[id] = { id, name: 'Discord Nitro', price: '$9.99', details: '1 Month', stock: 5 };
      });

      const reloaded = new Storage(tmpDir).getGuildConfig('12345');
      assert.equal(reloaded.setup.ownerId, '999');
      assert.equal(findProduct(reloaded, id)?.name, 'Discord Nitro');
      assert.equal(findProduct(reloaded, 'nitro')?.id, id);
      assert.equal(findProduct(reloaded, 'missing'), null);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('Permissions & Hierarchy', () => {
  const config = {
    setup: {
      ownerId: 'owner-1',
      adminRoleIds: ['role-admin'],
      staffRoleIds: ['role-staff'],
      clientRoleId: 'role-client',
    },
  };

  function makeMember({ id = 'u1', roles = [], adminPerm = false, highestPos = 1 } = {}) {
    const roleSet = new Set(roles);
    return {
      id,
      guild: { ownerId: 'guild-owner' },
      roles: {
        cache: { has: (r) => roleSet.has(r) },
        highest: { position: highestPos },
      },
      permissions: { has: () => adminPerm },
    };
  }

  it('resolves owner, admin, staff, and client tiers', () => {
    const owner = makeMember({ id: 'owner-1' });
    const staff = makeMember({ id: 'staff-1', roles: ['role-staff'] });
    const client = makeMember({ id: 'cli-1', roles: ['role-client'] });
    const regular = makeMember({ id: 'reg-1' });

    assert.equal(isOwner(owner, config), true);
    assert.equal(isOwnerOrAdmin(owner, config), true);
    assert.equal(isStaff(staff, config), true);
    assert.equal(isOwnerOrAdmin(staff, config), false);
    assert.equal(isClient(client, config), true);
    assert.equal(hasPermissionLevel('client', client, config), true);
    assert.equal(hasPermissionLevel('staff', regular, config), false);
    assert.equal(hasPermissionLevel('everyone', regular, config), true);
  });

  it('enforces role hierarchy on moderation targets', () => {
    const mod = makeMember({ id: 'mod-1', highestPos: 10 });
    const lowTarget = makeMember({ id: 'user-1', highestPos: 5 });
    const highTarget = makeMember({ id: 'user-2', highestPos: 15 });
    const bot = makeMember({ id: 'bot-1', highestPos: 12 });

    assert.equal(canModerateTarget(mod, lowTarget, bot).ok, true);
    assert.equal(canModerateTarget(mod, highTarget, bot).ok, false);
    assert.equal(canModerateTarget(mod, mod, bot).ok, false);
  });
});

describe('Transcript, Giveaway & Parsers', () => {
  it('escapes HTML safely in transcripts', () => {
    assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    const html = buildHtmlTranscript(
      { guildName: 'Shop', channelName: 'ticket-0001', ticketId: '0001', category: 'Nitro' },
      [{ author: { tag: 'User#0001' }, content: '<b>hi</b>', createdTimestamp: 1700000000000 }]
    );
    assert.ok(html.includes('&lt;b&gt;hi&lt;/b&gt;'));
    assert.ok(html.includes('ticket-0001'));
  });

  it('picks unique giveaway winners', () => {
    const winners = pickWinners(['u1', 'u1', 'u2', 'u3'], 2, ['u3']);
    assert.equal(winners.length, 2);
    assert.ok(!winners.includes('u3'));
    assert.equal(new Set(winners).size, 2);
  });

  it('parses hex colors and snowflake mentions', () => {
    assert.equal(parseHexColor('#ff00aa'), 0xff00aa);
    assert.equal(parseHexColor('invalid', COLORS.PRIMARY), COLORS.PRIMARY);
    assert.equal(extractId('<@!123456789012345678>'), '123456789012345678');
    assert.equal(extractId('<#987654321098765432>'), '987654321098765432');
    assert.equal(extractId('<@&555555555555555555>'), '555555555555555555');
  });

  it('creates clean embeds without timestamps or footers', () => {
    const embed = createEmbed({ title: 'Clean', description: 'No watermark', footer: 'Should be ignored' });
    assert.equal(embed.data.timestamp, undefined);
    assert.equal(embed.data.footer, undefined);
  });

  it('builds Buy product button and default ticket panel preset', () => {
    const rows = buildProductComponents({ id: 'PRD-123456', name: 'Nitro Boost' });
    const btn = rows[0].components[0].data;
    assert.equal(btn.custom_id, 'product_buy:PRD-123456');
    assert.equal(btn.label, 'Buy Nitro Boost');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meetshop-preset-'));
    try {
      const store = new Storage(tmpDir);
      const cfg = store.getGuildConfig('999');
      assert.equal(cfg.ticketPanel.activePresetId, 'default');
      assert.equal(cfg.ticketPanel.presets.default.buttons.length, 6);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
