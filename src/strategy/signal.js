'use strict';

const { fetchKlines }                          = require('../services/binance');
const { get4HBias }                            = require('./bias');
const { detect15MBOS }                         = require('./structure');
const { confirm1MEntry }                       = require('./entry');
const { calcFibTargets }                       = require('./fibonacci');
const { isDuplicate, markSent }                = require('../utils/dedup');
const {
  isNewYorkSession,
  getSessionTradeCount,
  incrementSessionTradeCount,
} = require('../utils/session');
const config  = require('../config/config');
const logger  = require('../utils/logger');

/**
 * Full SMC strategy pipeline for a single symbol.
 *
 * Pipeline steps:
 *   1. NY session gate
 *   2. Max-trades-per-session gate
 *   3. Fetch 4H, 15M, 1M candles in parallel
 *   4. Determine 4H bias
 *   5. Detect 15M BOS + Order Block (must align with bias)
 *   6. Confirm 1M entry (micro BOS or liquidity sweep)
 *   7. Deduplication check
 *   8. Build signal: entry zone, SL, TP1, TP2
 *   9. Mark signal as sent, increment session counter
 *  10. Return structured SignalResult
 *
 * @param {string} symbol - e.g. 'BTCUSDT'
 * @returns {Promise<SignalResult | null>}
 */
async function analyseSymbol(symbol) {
  logger.info(`[Signal] ── Analysing ${symbol} ──────────────────────────`);

  // ── Step 1: New York Session Gate ─────────────────────────────────────────
  if (!isNewYorkSession()) {
    logger.debug(`[Signal] ${symbol} — outside NY session (13:00–22:00 UTC). Skipping.`);
    return null;
  }

  // ── Step 2: Max Trades Per Session ────────────────────────────────────────
  const tradeCount = getSessionTradeCount(symbol);
  if (tradeCount >= config.maxTradesPerSession) {
    logger.debug(
      `[Signal] ${symbol} — session trade limit reached (${tradeCount}/${config.maxTradesPerSession}). Skipping.`
    );
    return null;
  }

  // ── Step 3: Fetch Candle Data ─────────────────────────────────────────────
  // All three requests run in parallel to minimise latency
  const [candles4h, candles15m, candles1m] = await Promise.all([
    fetchKlines(symbol, '4h',  100),
    fetchKlines(symbol, '15m', 100),
    fetchKlines(symbol, '1m',  50),
  ]);

  if (!candles4h.length || !candles15m.length || !candles1m.length) {
    logger.warn(`[Signal] ${symbol} — incomplete candle data. Skipping.`);
    return null;
  }

  // ── Step 4: 4H Bias ───────────────────────────────────────────────────────
  const bias = get4HBias(candles4h);
  if (bias === 'neutral') {
    logger.debug(`[Signal] ${symbol} — 4H bias is neutral. No trade.`);
    return null;
  }
  logger.info(`[Signal] ${symbol} — 4H bias: ${bias.toUpperCase()}`);

  // ── Step 5: 15M BOS & Order Block ─────────────────────────────────────────
  const bos = detect15MBOS(candles15m);
  if (!bos) {
    logger.debug(`[Signal] ${symbol} — no 15M BOS detected.`);
    return null;
  }

  // BOS direction must align with the 4H bias
  if (bos.direction !== bias) {
    logger.debug(
      `[Signal] ${symbol} — BOS direction (${bos.direction}) conflicts with 4H bias (${bias}). Skipping.`
    );
    return null;
  }
  logger.info(`[Signal] ${symbol} — 15M BOS confirmed: ${bos.direction.toUpperCase()} @ ${bos.bosPrice}`);

  // ── Step 6: 1M Entry Confirmation ─────────────────────────────────────────
  const entryConfirmed = confirm1MEntry(candles1m, bos.direction);
  if (!entryConfirmed) {
    logger.debug(`[Signal] ${symbol} — no 1M entry confirmation.`);
    return null;
  }
  logger.info(`[Signal] ${symbol} — 1M entry confirmed ✅`);

  // ── Step 7: Deduplication ─────────────────────────────────────────────────
  const direction = bos.direction === 'bullish' ? 'BUY' : 'SELL';
  if (isDuplicate(symbol, direction)) {
    logger.debug(`[Signal] ${symbol} ${direction} — duplicate within 30-min cooldown. Skipping.`);
    return null;
  }

  // ── Step 8: Build Signal ──────────────────────────────────────────────────
  const ob       = bos.orderBlock;
  const tickSize = config.tickSizes[symbol] ?? config.tickSizes.default;
  const slBuffer = tickSize * 2; // 2-tick buffer on SL

  // Entry zone is the full order block high/low
  const entryHigh = ob.high;
  const entryLow  = ob.low;
  const entryMid  = (entryHigh + entryLow) / 2;

  // Stop loss is placed below (bullish) or above (bearish) the OB with buffer
  const stopLoss = bos.direction === 'bullish'
    ? entryLow  - slBuffer
    : entryHigh + slBuffer;

  // Fibonacci extensions from midpoint relative to stop loss
  const { tp1, tp2 } = calcFibTargets(entryMid, stopLoss, bos.direction);

  // ── Step 9: Mark & Commit ─────────────────────────────────────────────────
  markSent(symbol, direction);
  incrementSessionTradeCount(symbol);

  const signal = {
    symbol,
    direction,          // 'BUY' | 'SELL'
    entryZone: {
      low:  entryLow,
      high: entryHigh,
    },
    entryMid,
    stopLoss,
    tp1,
    tp2,
    bias,               // 4H bias that drove the signal
    bosPrice: bos.bosPrice,
    timestamp: new Date().toISOString(),
  };

  logger.info(`[Signal] ✅ SIGNAL: ${symbol} ${direction} | Entry ${entryLow.toFixed(2)}–${entryHigh.toFixed(2)} | SL ${stopLoss.toFixed(2)} | TP1 ${tp1.toFixed(2)} | TP2 ${tp2.toFixed(2)}`);
  return signal;
}

module.exports = { analyseSymbol };
