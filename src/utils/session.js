'use strict';

const config = require('../config/config');

/**
 * Session management — tracks per-symbol trade counts and NY session window.
 *
 * The New York session runs 13:00–22:00 UTC.
 * All counters are reset at 13:00 UTC by the scheduler in index.js.
 */

/** @type {Map<string, number>} symbol → trade count this session */
const tradeCounts = new Map();

/**
 * Returns true if the current UTC time is within the New York trading session
 * (13:00–22:00 UTC). Always returns true when DISABLE_SESSION_FILTER=true.
 * @returns {boolean}
 */
function isNewYorkSession() {
  if (config.disableSessionFilter) return true;

  const now = new Date();
  const utcHour = now.getUTCHours();
  // 13:00 inclusive → 22:00 exclusive
  return utcHour >= 13 && utcHour < 22;
}

/**
 * Get the number of signals sent for a symbol this session.
 * @param {string} symbol
 * @returns {number}
 */
function getSessionTradeCount(symbol) {
  return tradeCounts.get(symbol) || 0;
}

/**
 * Increment the signal counter for a symbol.
 * @param {string} symbol
 */
function incrementSessionTradeCount(symbol) {
  const current = tradeCounts.get(symbol) || 0;
  tradeCounts.set(symbol, current + 1);
}

/**
 * Reset all session counters (called at start of each NY session).
 */
function resetAllCounts() {
  tradeCounts.clear();
}

/**
 * Return a snapshot of current trade counts (for /status command).
 * @returns {Object}
 */
function getCounts() {
  const result = {};
  tradeCounts.forEach((count, symbol) => {
    result[symbol] = count;
  });
  return result;
}

module.exports = {
  isNewYorkSession,
  getSessionTradeCount,
  incrementSessionTradeCount,
  resetAllCounts,
  getCounts,
};
