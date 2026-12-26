/**
 * Escapes HTML special characters to prevent markup injection in ticket transcripts.
 * @param {string} text
 * @returns {string}
 */
function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Fetches all messages in a text channel in chronological order (up to maxMessages).
 * @param {import('discord.js').TextChannel} channel
 * @param {number} [maxMessages=1000]
 * @returns {Promise<import('discord.js').Message[]>}
 */
async function fetchAllMessages(channel, maxMessages = 1000) {
  const collected = [];
  let beforeId;

  while (collected.length < maxMessages) {
    const batch = await channel.messages.fetch({
      limit: Math.min(100, maxMessages - collected.length),
      ...(beforeId ? { before: beforeId } : {}),
    });

    if (batch.size === 0) break;
    collected.push(...batch.values());
    beforeId = batch.last().id;
    if (batch.size < 100) break;
  }

  return collected.reverse();
}

/**
 * Generates a self-contained HTML transcript document from a list of messages.
 * @param {object} meta
 * @param {string} meta.guildName
 * @param {string} meta.channelName
 * @param {string} [meta.ticketId]
 * @param {string} [meta.category]
 * @param {string} [meta.openerTag]
 * @param {string} [meta.closedByTag]
 * @param {string} [meta.reason]
 * @param {Array<object>} messages
 * @returns {string}
 */
function buildHtmlTranscript(meta, messages) {
  const rows = messages
    .map((msg) => {
      const authorTag = msg.author?.tag || msg.author?.username || 'Unknown User';
      const avatar = msg.author?.displayAvatarURL?.({ size: 64 }) || '';
      const time = new Date(msg.createdTimestamp || Date.now()).toISOString().replace('T', ' ').slice(0, 19);
      const content = escapeHtml(msg.content || '').replace(/\n/g, '<br>');

      const attachments = Array.from(msg.attachments?.values?.() || [])
        .map((att) => `<div class="att"><a href="${escapeHtml(att.url)}" target="_blank">${escapeHtml(att.name || 'attachment')}</a></div>`)
        .join('');

      const embedNotice =
        msg.embeds && msg.embeds.length > 0 && !content
          ? `<div class="embed-note">[Embed: ${escapeHtml(msg.embeds[0].title || msg.embeds[0].description || 'Rich Embed')}]</div>`
          : '';

      return `
      <div class="msg">
        ${avatar ? `<img class="avatar" src="${escapeHtml(avatar)}" alt="">` : '<div class="avatar placeholder"></div>'}
        <div class="body">
          <div class="header">
            <span class="author">${escapeHtml(authorTag)}</span>
            <span class="time">${escapeHtml(time)} UTC</span>
          </div>
          ${content ? `<div class="content">${content}</div>` : ''}
          ${embedNotice}
          ${attachments}
        </div>
      </div>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Ticket Transcript - #${escapeHtml(meta.channelName)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #1e1f22; color: #dbdee1; margin: 0; padding: 24px; }
    .card { max-width: 900px; margin: 0 auto; background: #2b2d31; border-radius: 10px; overflow: hidden; box-shadow: 0 8px 24px rgba(0,0,0,0.35); }
    .top { background: #5865f2; color: #fff; padding: 20px 24px; }
    .top h1 { margin: 0 0 6px; font-size: 20px; }
    .meta { font-size: 13px; opacity: 0.92; display: flex; flex-wrap: wrap; gap: 16px; }
    .messages { padding: 16px 24px; }
    .msg { display: flex; gap: 12px; padding: 10px 0; border-bottom: 1px solid #35373c; }
    .msg:last-child { border-bottom: none; }
    .avatar { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; flex-shrink: 0; background: #3f4147; }
    .header { display: flex; align-items: baseline; gap: 8px; margin-bottom: 4px; }
    .author { font-weight: 600; color: #f2f3f5; }
    .time { font-size: 11px; color: #949ba4; }
    .content { font-size: 14px; line-height: 1.45; word-break: break-word; }
    .att a { color: #00a8fc; font-size: 13px; text-decoration: none; }
    .embed-note { font-size: 13px; color: #b5bac1; font-style: italic; }
  </style>
</head>
<body>
  <div class="card">
    <div class="top">
      <h1>#${escapeHtml(meta.channelName)} — Ticket Transcript</h1>
      <div class="meta">
        <span><strong>Server:</strong> ${escapeHtml(meta.guildName)}</span>
        ${meta.ticketId ? `<span><strong>Ticket:</strong> #${escapeHtml(meta.ticketId)}</span>` : ''}
        ${meta.category ? `<span><strong>Category:</strong> ${escapeHtml(meta.category)}</span>` : ''}
        ${meta.openerTag ? `<span><strong>Opened by:</strong> ${escapeHtml(meta.openerTag)}</span>` : ''}
        ${meta.closedByTag ? `<span><strong>Closed by:</strong> ${escapeHtml(meta.closedByTag)}</span>` : ''}
        ${meta.reason ? `<span><strong>Reason:</strong> ${escapeHtml(meta.reason)}</span>` : ''}
      </div>
    </div>
    <div class="messages">${rows || '<p>No messages recorded in this ticket.</p>'}</div>
  </div>
</body>
</html>`;
}

module.exports = {
  escapeHtml,
  fetchAllMessages,
  buildHtmlTranscript,
};
