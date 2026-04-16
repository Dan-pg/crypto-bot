'use strict';

require('dotenv').config();

const config = {
  // ─── Telegram ──────────────────────────────────────────────────────────────
  telegram: {
    token: process.env.TELEGRAM_TOKEN,
    chatId: process.env.CHAT_ID,
  },

  // ─── Symbols ───────────────────────────────────────────────────────────────
  symbols: (process.env.SYMBOLS || 'BTCUSDT,ETHUSDT')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean),

  // ─── Scheduler ─────────────────────────────────────────────────────────────
  pollIntervalSeconds: parseInt(process.env.POLL_INTERVAL_SECONDS || '30', 10),

  // ─── Strategy ──────────────────────────────────────────────────────────────
  maxTradesPerSession: parseInt(process.env.MAX_TRADES_PER_SESSION || '2', 10),
  disableSessionFilter: process.env.DISABLE_SESSION_FILTER === 'true',

  // ─── Binance ───────────────────────────────────────────────────────────────
  binanceBaseUrl: process.env.BINANCE_BASE_URL || 'https://api.binance.com',

  // ─── Logging ───────────────────────────────────────────────────────────────
  logLevel: process.env.LOG_LEVEL || 'info',

  // ─── Server ────────────────────────────────────────────────────────────────
  port: parseInt(process.env.PORT || '3000', 10),

  // ─── Tick sizes per symbol (used for 2-tick SL buffer) ────────────────────
  // For crypto pairs, 1 tick = smallest price increment
  tickSizes: {
    BTCUSDT: 0.01,
    ETHUSDT: 0.01,
    default: 0.01,
  },
};

/**
 * Validate that required environment variables are present.
 * Throws an Error if any required config is missing.
 */
function validate() {
  if (!config.telegram.token) {
    throw new Error('TELEGRAM_TOKEN is missing in .env');
  }
  if (!config.telegram.chatId) {
    throw new Error('CHAT_ID is missing in .env');
  }
  if (config.symbols.length === 0) {
    throw new Error('SYMBOLS must contain at least one trading pair');
  }
  if (config.pollIntervalSeconds < 5) {
    throw new Error('POLL_INTERVAL_SECONDS must be >= 5');
  }
}

module.exports = { ...config, validate };
