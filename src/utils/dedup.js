'use strict';

/**
 * In-memory signal deduplication.
 *
 * Prevents the same (symbol + direction) pair from firing again
 * within the COOLDOWN window (default 30 minutes).
 *
 * The cache is also cleared at the start of each NY session (13:00 UTC)
 * by the scheduler in index.js.
 */

const COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes

/** @type {Map<string, number>} key → last-sent timestamp */
const sentSignals = new Map();

/**
 * Returns true if an identical signal was already sent within the cooldown.
 * @param {string} symbol - e.g. 'BTCUSDT'
 * @param {string} direction - 'BUY' or 'SELL'
 * @returns {boolean}
 */
function isDuplicate(symbol, direction) {
  const key = `${symbol}:${direction}`;
  const lastSent = sentSignals.get(key);
  if (lastSent === undefined) return false;
  return (Date.now() - lastSent) < COOLDOWN_MS;
}

/**
 * Record that a signal was sent now.
 * @param {string} symbol
 * @param {string} direction
 */
function markSent(symbol, direction) {
  const key = `${symbol}:${direction}`;
  sentSignals.set(key, Date.now());
}

/**
 * Clear all sent-signal records (called at top of NY session).
 */
function resetSession() {
  sentSignals.clear();
}

/**
 * Return a snapshot of the current dedup cache (for /status command).
 * @returns {Object}
 */
function getCache() {
  const result = {};
  sentSignals.forEach((ts, key) => {
    result[key] = new Date(ts).toISOString();
  });
  return result;
}

module.exports = { isDuplicate, markSent, resetSession, getCache };
