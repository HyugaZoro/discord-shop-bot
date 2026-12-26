const UNIT_MS = {
  s: 1000,
  sec: 1000,
  secs: 1000,
  second: 1000,
  seconds: 1000,
  m: 60 * 1000,
  min: 60 * 1000,
  mins: 60 * 1000,
  minute: 60 * 1000,
  minutes: 60 * 1000,
  h: 60 * 60 * 1000,
  hr: 60 * 60 * 1000,
  hrs: 60 * 60 * 1000,
  hour: 60 * 60 * 1000,
  hours: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
  day: 24 * 60 * 60 * 1000,
  days: 24 * 60 * 60 * 1000,
  w: 7 * 24 * 60 * 60 * 1000,
  wk: 7 * 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  weeks: 7 * 24 * 60 * 60 * 1000,
};

const MAX_DISCORD_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000;

/**
 * Parses duration strings such as "10m", "2h", "1d12h", or "30s" into milliseconds.
 * Returns null when the input is empty or invalid.
 * @param {string} input
 * @returns {number | null}
 */
function parseDuration(input) {
  if (!input || typeof input !== 'string') return null;
  const cleaned = input.trim().toLowerCase();
  if (!cleaned) return null;

  const tokenRegex = /^(\d+(?:\.\d+)?)\s*([a-z]+)$/;
  const singleMatch = cleaned.match(tokenRegex);
  if (singleMatch) {
    const value = Number(singleMatch[1]);
    const unit = UNIT_MS[singleMatch[2]];
    if (!Number.isFinite(value) || value <= 0 || !unit) return null;
    return Math.round(value * unit);
  }

  // Support compound durations like "1d12h30m"
  const multiRegex = /(\d+(?:\.\d+)?)\s*([a-z]+)/g;
  let total = 0;
  let matchedLength = 0;
  let match;

  while ((match = multiRegex.exec(cleaned)) !== null) {
    const value = Number(match[1]);
    const unit = UNIT_MS[match[2]];
    if (!Number.isFinite(value) || value <= 0 || !unit) return null;
    total += value * unit;
    matchedLength += match[0].length;
  }

  const nonSpaceLen = cleaned.replace(/\s+/g, '').length;
  if (total <= 0 || matchedLength < nonSpaceLen) return null;
  return Math.round(total);
}

/**
 * Formats milliseconds into a compact human-readable string (e.g. "2d 3h 15m").
 * @param {number} ms
 * @returns {string}
 */
function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '0s';
  const parts = [];
  let remaining = Math.floor(ms / 1000);

  const days = Math.floor(remaining / 86400);
  if (days) {
    parts.push(`${days}d`);
    remaining %= 86400;
  }
  const hours = Math.floor(remaining / 3600);
  if (hours) {
    parts.push(`${hours}h`);
    remaining %= 3600;
  }
  const minutes = Math.floor(remaining / 60);
  if (minutes) {
    parts.push(`${minutes}m`);
    remaining %= 60;
  }
  if (remaining || parts.length === 0) {
    parts.push(`${remaining}s`);
  }

  return parts.join(' ');
}

module.exports = {
  MAX_DISCORD_TIMEOUT_MS,
  parseDuration,
  formatDuration,
};
