const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_DATA_DIR = path.join(__dirname, '..', 'data', 'guilds');

/**
 * Returns a fresh default configuration object for a Discord guild.
 * @returns {object}
 */
function createDefaultGuildConfig() {
  return {
    setup: {
      ownerId: null,
      adminRoleIds: [],
      staffRoleIds: [],
      clientRoleId: null,
      verifiedRoleId: null,
      ticketCategoryId: null,
      logsChannelId: null,
      transcriptsChannelId: null,
      vouchChannelId: null,
      ordersChannelId: null,
    },
    welcome: {
      channelId: null,
      message: 'Welcome {user} to **{server}**! You are member #{memberCount}.',
      bannerUrl: null,
    },
    boost: {
      channelId: null,
      message: 'Thank you {user} for boosting **{server}**! We now have **{boostCount}** boosts!',
    },
    verification: {
      channelId: null,
      roleId: null,
      messageId: null,
    },
    products: {},
    orders: {},
    tickets: {
      counter: 0,
      open: {},
    },
    ticketPanel: {
      activePresetId: 'default',
      presets: {
        default: {
          id: 'default',
          name: 'Default',
          title: '🎫 Support & Shop Tickets',
          description: [
            'Need to buy an item, claim a giveaway, or get support? Click a category button below to open a private ticket!',
            '',
            '⚡ **Nitro** — Discord Nitro purchases',
            '🚀 **Boosts** — Server Boosts & upgrades',
            '✨ **Decorations** — Avatar decorations & profile effects',
            '🛒 **Other** — Any other shop items or inquiries',
            '🛠️ **Support** — Help with orders or issues',
            '🎁 **Giveaway Claim** — Claim a giveaway prize',
          ].join('\n'),
          buttons: [
            { key: 'nitro', label: 'Nitro', emoji: '⚡' },
            { key: 'boosts', label: 'Boosts', emoji: '🚀' },
            { key: 'decorations', label: 'Decorations', emoji: '✨' },
            { key: 'other', label: 'Other', emoji: '🛒' },
            { key: 'support', label: 'Support', emoji: '🛠️' },
            { key: 'giveaway_claim', label: 'Giveaway Claim', emoji: '🎁' },
          ],
        },
      },
    },
    warnings: {},
    vouches: [],
    giveaways: {},
  };
}

/**
 * Deep-merges missing keys from defaults into a loaded guild config.
 * @param {object} target
 * @param {object} defaults
 * @returns {object}
 */
function mergeDefaults(target, defaults) {
  const result = { ...defaults, ...target };
  for (const key of Object.keys(defaults)) {
    const defVal = defaults[key];
    const tgtVal = target ? target[key] : undefined;
    if (
      defVal &&
      typeof defVal === 'object' &&
      !Array.isArray(defVal) &&
      tgtVal &&
      typeof tgtVal === 'object' &&
      !Array.isArray(tgtVal)
    ) {
      result[key] = mergeDefaults(tgtVal, defVal);
    }
  }
  return result;
}

class Storage {
  /**
   * @param {string} [dataDir] Directory for guild JSON files.
   */
  constructor(dataDir = DEFAULT_DATA_DIR) {
    this.dataDir = dataDir;
    this.cache = new Map();
    fs.mkdirSync(this.dataDir, { recursive: true });
  }

  /**
   * @param {string} guildId
   * @returns {string}
   */
  getFilePath(guildId) {
    const safeId = String(guildId).replace(/[^a-zA-Z0-9_-]/g, '');
    return path.join(this.dataDir, `${safeId}.json`);
  }

  /**
   * Reads and caches the guild configuration, creating defaults if absent.
   * @param {string} guildId
   * @returns {object}
   */
  getGuildConfig(guildId) {
    if (this.cache.has(guildId)) {
      return this.cache.get(guildId);
    }

    const filePath = this.getFilePath(guildId);
    const defaults = createDefaultGuildConfig();

    if (!fs.existsSync(filePath)) {
      this.cache.set(guildId, defaults);
      return defaults;
    }

    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      const merged = mergeDefaults(parsed, defaults);
      this.cache.set(guildId, merged);
      return merged;
    } catch (err) {
      console.error(`[Storage] Failed to read config for guild ${guildId}:`, err);
      this.cache.set(guildId, defaults);
      return defaults;
    }
  }

  /**
   * Persists a guild configuration atomically via write-temp-and-rename.
   * @param {string} guildId
   * @param {object} config
   */
  saveGuildConfig(guildId, config) {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const filePath = this.getFilePath(guildId);
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(config, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
    this.cache.set(guildId, config);
  }

  /**
   * Updates a guild config via callback and immediately persists it.
   * @param {string} guildId
   * @param {(config: object) => object | void} updater
   * @returns {object}
   */
  updateGuildConfig(guildId, updater) {
    const config = this.getGuildConfig(guildId);
    const returned = updater(config);
    const nextConfig = returned || config;
    this.saveGuildConfig(guildId, nextConfig);
    return nextConfig;
  }

  /**
   * Lists all guild IDs that currently have stored JSON files.
   * @returns {string[]}
   */
  listGuildIds() {
    if (!fs.existsSync(this.dataDir)) return [];
    return fs
      .readdirSync(this.dataDir)
      .filter((name) => name.endsWith('.json'))
      .map((name) => name.replace(/\.json$/, ''));
  }
}

/**
 * Generates a short, readable unique ID (e.g., PRD-A1B2C3).
 * @param {string} [prefix]
 * @returns {string}
 */
function generateId(prefix = 'ID') {
  const random = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${random}`;
}

/**
 * Finds a product by exact ID or case-insensitive name match.
 * @param {object} config
 * @param {string} query
 * @returns {object | null}
 */
function findProduct(config, query) {
  if (!query || !config?.products) return null;
  const trimmed = query.trim().toLowerCase();
  const products = Object.values(config.products);

  return (
    products.find((p) => p.id.toLowerCase() === trimmed) ||
    products.find((p) => p.name.toLowerCase() === trimmed) ||
    products.find((p) => p.name.toLowerCase().includes(trimmed)) ||
    null
  );
}

const storage = new Storage();

module.exports = {
  Storage,
  storage,
  createDefaultGuildConfig,
  generateId,
  findProduct,
};
