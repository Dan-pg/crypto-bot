'use strict';

const { detectSwingHighs, detectSwingLows } = require('./swings');
const logger = require('../utils/logger');

/**
 * Confirm a 1M entry via a liquidity sweep OR micro Break of Structure.
 *
 * Checked on the most recent LOOKBACK_CANDLES candles only.
 *
 * Bullish confirmation (either):
 *   A) Micro BOS   — latest close is ABOVE a 1M swing high
 *   B) Liquidity sweep — latest candle wicked BELOW a swing low but CLOSED ABOVE it
 *
 * Bearish confirmation (either):
 *   A) Micro BOS   — latest close is BELOW a 1M swing low
 *   B) Liquidity sweep — latest candle wicked ABOVE a swing high but CLOSED BELOW it
 *
 * @param {Array<{open, high, low, close}>} candles1m
 * @param {'bullish'|'bearish'} bosDirection - direction of the 15M BOS
 * @returns {boolean}
 */
function confirm1MEntry(candles1m, bosDirection) {
  if (!candles1m || candles1m.length < 15) {
    logger.warn('[Entry] Insufficient 1M candles for confirmation');
    return false;
  }

  const LOOKBACK_CANDLES = 10;

  // Analyse only the most recent window
  const recent = candles1m.slice(-LOOKBACK_CANDLES);
  const latest = recent[recent.length - 1];

  const swingHighs = detectSwingHighs(recent);
  const swingLows  = detectSwingLows(recent);

  if (bosDirection === 'bullish') {
    // A) Micro BOS: close above a 1M swing high
    if (swingHighs.length > 0) {
      const lastHigh = swingHighs[swingHighs.length - 1].price;
      if (latest.close > lastHigh) {
        logger.debug(`[Entry] ✅ Bullish micro BOS on 1M — close ${latest.close} > swing high ${lastHigh}`);
        return true;
      }
    }

    // B) Liquidity sweep: wick below swing low, close recovers above it
    if (swingLows.length > 0) {
      const lastLow = swingLows[swingLows.length - 1].price;
      if (latest.low < lastLow && latest.close > lastLow) {
        logger.debug(`[Entry] ✅ Bullish liquidity sweep on 1M — wick to ${latest.low}, close at ${latest.close}`);
        return true;
      }
    }
  }

  if (bosDirection === 'bearish') {
    // A) Micro BOS: close below a 1M swing low
    if (swingLows.length > 0) {
      const lastLow = swingLows[swingLows.length - 1].price;
      if (latest.close < lastLow) {
        logger.debug(`[Entry] ✅ Bearish micro BOS on 1M — close ${latest.close} < swing low ${lastLow}`);
        return true;
      }
    }

    // B) Liquidity sweep: wick above swing high, close drops back below it
    if (swingHighs.length > 0) {
      const lastHigh = swingHighs[swingHighs.length - 1].price;
      if (latest.high > lastHigh && latest.close < lastHigh) {
        logger.debug(`[Entry] ✅ Bearish liquidity sweep on 1M — wick to ${latest.high}, close at ${latest.close}`);
        return true;
      }
    }
  }

  logger.debug(`[Entry] No 1M confirmation for ${bosDirection} direction`);
  return false;
}

module.exports = { confirm1MEntry };
