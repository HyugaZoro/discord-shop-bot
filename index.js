require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Client, Collection, GatewayIntentBits, Partials } = require('discord.js');

const token = process.env.DISCORD_TOKEN;
if (!token || token === 'YOUR_BOT_TOKEN_HERE') {
  console.error('[Startup Error] DISCORD_TOKEN is missing in .env (or host environment variables).');
  console.error('Open .env and set DISCORD_TOKEN=your_bot_token_here before starting the bot.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
  ],
  partials: [Partials.Channel, Partials.Message, Partials.GuildMember],
});

client.commands = new Collection();

/**
 * Recursively loads command files from commands/<category>/*.js
 * @param {string} dir
 */
function loadCommands(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      loadCommands(fullPath);
    } else if (entry.name.endsWith('.js')) {
      const cmd = require(fullPath);
      if (cmd?.name && typeof cmd.execute === 'function') {
        client.commands.set(cmd.name, cmd);
      }
    }
  }
}

/**
 * Loads Discord event handlers from events/*.js
 * @param {string} dir
 */
function loadEvents(dir) {
  if (!fs.existsSync(dir)) return;
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    const event = require(path.join(dir, file));
    if (!event?.name || typeof event.execute !== 'function') continue;

    if (event.once) {
      client.once(event.name, (...args) => event.execute(...args, client));
    } else {
      client.on(event.name, (...args) => event.execute(...args, client));
    }
  }
}

loadCommands(path.join(__dirname, 'commands'));
loadEvents(path.join(__dirname, 'events'));

console.log(`[Loader] Loaded ${client.commands.size} command(s).`);

process.on('unhandledRejection', (err) => {
  console.error('[UnhandledRejection]', err);
});

process.on('uncaughtException', (err) => {
  console.error('[UncaughtException]', err);
});

client.login(token).catch((err) => {
  console.error('[Login Failed]', err.message);
  process.exit(1);
});
