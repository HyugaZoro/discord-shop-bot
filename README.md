# Meet Shop Discord Bot

A modular Discord shop, ticket, moderation, and community bot built with **Node.js** and **discord.js v14**, ready for **bot-hosting.net**.

## Where to Put Your Token

Put your Discord bot token in the `.env` file at the root of this folder:

```env
DISCORD_TOKEN=your_bot_token_here
PREFIX=?
```

> **Security tip:** Never share your `.env` file or commit it to GitHub. If you ever pasted your token in chat, reset it in the Discord Developer Portal under **Bot -> Reset Token**.

## Discord Developer Portal Setup

Before starting the bot:
1. Open your application in the [Discord Developer Portal](https://discord.com/developers/applications).
2. Go to **Bot -> Privileged Gateway Intents** and enable:
   - **Server Members Intent**
   - **Message Content Intent**
   - **Presence Intent** (optional)
3. Under **OAuth2 -> URL Generator**, select `bot` and grant **Administrator** (or Manage Roles, Manage Channels, Manage Messages, Moderate Members, Kick Members, Ban Members, Send Messages, Embed Links, Attach Files, Read Message History).

## Running Locally

```bash
npm install
npm start
```

## Hosting on bot-hosting.net

1. Create a **Node.js** server on bot-hosting.net.
2. Upload all files and folders (`index.js`, `package.json`, `.env`, `commands/`, `events/`, `utils/`). **Do not** upload `node_modules/` — the host installs packages from `package.json` automatically.
3. Make sure `.env` has your `DISCORD_TOKEN` (or set `DISCORD_TOKEN` in the panel's environment/startup variables).
4. Set the main/startup file to `index.js` and start the server.

## Command Quick Reference

### Setup (Owner / Admin)
- `?setserver [ownerId]` — Interactive setup wizard for owner, roles, channels, and categories
- `?welcomemsgset` — Configure welcome channel, message, and banner
- `?boostmsgset` — Configure boost thank-you channel and message
- `?verificationset [#channel] [@role]` — Configure verification channel, role, and Verify button
- `?productchannelset <product> <#channel>` — Link a channel to a product
- `?logschannelset <#channel>` — Set the audit logs channel

### Shop (Staff)
- `?products` — View and manage products (add/edit/delete via interactive buttons/modals or subcommands)
- `?stock` — View current product quantities
- `?restock <product> <amount>` — Add quantity to a product
- `?order` — Create or update an order (`pending`, `paid`, `delivered`)
- `?client @user` — Grant the Client role and post `"Roles Added: {role}"` embed
- `?embed` — Interactive custom embed builder (title, text, color, image, target channel)

### Tickets
- `?ticketpanel [#channel]` — Post ticket panel (`Nitro`, `Boosts`, `Decorations`, `Other`, `Support`, `Giveaway Claim`)
- `?claim` — Claim the current ticket
- `?add @user` — Add a user to the ticket
- `?remove @user` — Remove a user from the ticket
- `?close [reason]` — Close the ticket and save an HTML transcript to logs

### Moderation (Staff)
- `?warn @user <reason>` — Record a warning
- `?mute @user <time> [reason]` — Timeout a member (e.g. `10m`, `2h`, `1d`)
- `?kick @user [reason]` — Kick a member
- `?ban @user [reason]` — Permanently ban a member
- `?purge <1-100>` — Bulk delete recent messages

### Community
- `?vouch <1-5> <comment>` — Leave a review (Client role required)
- `?giveaway [duration] [winners] [prize]` — Start a persistent giveaway
- `?reroll <messageId>` — Pick a new giveaway winner
- `?help [command]` — Show commands you have permission to use
