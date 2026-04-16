'use strict';

const TelegramBot = require('node-telegram-bot-api');
const config      = require('../config/config');
const logger      = require('../utils/logger');
const { getCounts }   = require('../utils/session');
const { getCache }    = require('../utils/dedup');

/** @type {TelegramBot | null} */
let bot = null;

/** Signal sending can be toggled off via /pause command */
let isPaused = false;

// ─── Initialisation ───────────────────────────────────────────────────────────

/**
 * Initialise the Telegram bot with polling enabled for command handling.
 * A single bot instance handles both incoming commands and outgoing signals.
 */
function initBot() {
  if (!config.telegram.token) {
    logger.error('[Telegram] No TELEGRAM_TOKEN provided. Bot will not start.');
    return;
  }

  bot = new TelegramBot(config.telegram.token, { polling: true });

  // ── /start ─────────────────────────────────────────────────────────────────
  bot.onText(/\/start/, (msg) => {
    bot.sendMessage(
      msg.chat.id,
      '👋 <b>Crypto Signal Bot is running!</b>\n\nCommands:\n/status — show bot status\n/pause — toggle signal sending',
      { parse_mode: 'HTML' }
    );
  });

  // ── /status ────────────────────────────────────────────────────────────────
  bot.onText(/\/status/, (msg) => {
    const statusIcon = isPaused ? '⏸' : '▶️';
    const sessionStr = config.disableSessionFilter
      ? 'Disabled (24/7)'
      : 'Enabled — 13:00–22:00 UTC';

    const counts = getCounts();
    const countsStr = Object.entries(counts)
      .map(([sym, n]) => `  ${sym}: ${n}/${config.maxTradesPerSession}`)
      .join('\n') || '  No trades this session';

    bot.sendMessage(
      msg.chat.id,
      [
        `🤖 <b>Bot Status</b>`,
        ``,
        `${statusIcon} Signals: <b>${isPaused ? 'PAUSED' : 'RUNNING'}</b>`,
        `📊 Symbols: ${config.symbols.join(', ')}`,
        `⏱ Poll interval: ${config.pollIntervalSeconds}s`,
        `🗽 Session filter: ${sessionStr}`,
        ``,
        `📈 Trades this session:`,
        countsStr,
      ].join('\n'),
      { parse_mode: 'HTML' }
    );
  });

  // ── /pause ─────────────────────────────────────────────────────────────────
  bot.onText(/\/pause/, (msg) => {
    isPaused = !isPaused;
    const icon = isPaused ? '⏸' : '▶️';
    bot.sendMessage(
      msg.chat.id,
      `${icon} Signal sending <b>${isPaused ? 'PAUSED' : 'RESUMED'}</b>.`,
      { parse_mode: 'HTML' }
    );
    logger.info(`[Telegram] Signals ${isPaused ? 'paused' : 'resumed'} via /pause`);
  });

  // ── Error handling ─────────────────────────────────────────────────────────
  bot.on('polling_error', (err) => {
    logger.error(`[Telegram] Polling error: ${err.code || err.message}`);
  });

  bot.on('error', (err) => {
    logger.error(`[Telegram] Bot error: ${err.message}`);
  });

  logger.info('[Telegram] Bot initialized and polling for commands ✅');
  logger.info('[Telegram] Available commands: /start, /status, /pause');
}

// ─── Outbound Messaging ───────────────────────────────────────────────────────

/**
 * Format a price number with commas and 2 decimal places.
 * @param {number} price
 * @returns {string}
 */
function fmt(price) {
  return price.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Send a trade signal to the configured Telegram chat.
 *
 * Message format per specification:
 *   🚨 TRADE SIGNAL
 *   Pair: BTCUSDT
 *   Direction: BUY
 *   Entry Zone: xxxx – xxxx
 *   Stop Loss: xxxx
 *   TP1: xxxx
 *   TP2: xxxx
 *   Timeframes: 4H + 15M + 1M aligned
 *
 * @param {Object} signal - produced by analyseSymbol()
 */
async function sendSignal(signal) {
  if (!bot) {
    logger.error('[Telegram] Bot not initialised — cannot send signal');
    return;
  }

  if (isPaused) {
    logger.info('[Telegram] Signals are paused. Signal not sent.');
    return;
  }

  const dirEmoji = signal.direction === 'BUY' ? '📈' : '📉';
  const timeStr  = new Date(signal.timestamp)
    .toISOString()
    .replace('T', ' ')
    .slice(0, 16) + ' UTC';

  const message = [
    `🚨 <b>TRADE SIGNAL</b>`,
    ``,
    `📊 <b>Pair:</b>        ${signal.symbol}`,
    `${dirEmoji} <b>Direction:</b>   ${signal.direction}`,
    `🕐 <b>Timeframes:</b>  4H + 15M + 1M aligned`,
    ``,
    `🎯 <b>Entry Zone:</b>  ${fmt(signal.entryZone.low)} – ${fmt(signal.entryZone.high)}`,
    `🛑 <b>Stop Loss:</b>   ${fmt(signal.stopLoss)}`,
    `✅ <b>TP1:</b>         ${fmt(signal.tp1)}  <i>(+21% ext)</i>`,
    `🏆 <b>TP2:</b>         ${fmt(signal.tp2)}  <i>(+61% ext)</i>`,
    ``,
    `⏰ <i>${timeStr}</i>`,
    ``,
    `⚠️ <i>Risk 1–2% per trade. Not financial advice. DYOR.</i>`,
  ].join('\n');

  try {
    await bot.sendMessage(config.telegram.chatId, message, {
      parse_mode: 'HTML',
    });
    logger.info(`[Telegram] ✅ Signal sent: ${signal.symbol} ${signal.direction}`);
  } catch (err) {
    logger.error(`[Telegram] Failed to send signal: ${err.message}`);
  }
}

/**
 * Send an admin/error alert to the configured chat.
 * Used internally when repeated API errors are detected.
 * @param {string} text
 */
async function sendError(text) {
  if (!bot) return;

  try {
    await bot.sendMessage(
      config.telegram.chatId,
      `⚠️ <b>Bot Alert</b>\n\n${text}`,
      { parse_mode: 'HTML' }
    );
  } catch (err) {
    logger.error(`[Telegram] Failed to send error alert: ${err.message}`);
  }
}

/** @returns {boolean} true if signal sending is currently paused */
function isBotPaused() {
  return isPaused;
}

module.exports = { initBot, sendSignal, sendError, isBotPaused };
