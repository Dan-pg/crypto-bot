'use strict';

const { detectSwingHighs, detectSwingLows } = require('./swings');
const logger = require('../utils/logger');

/**
 * Detect a 15M Break of Structure (BOS) and identify the Order Block.
 *
 * Bullish BOS:
 *   Latest candle closes ABOVE the most recent 15M swing high.
 *   Order Block = last BEARISH candle (close < open) before that swing high.
 *
 * Bearish BOS:
 *   Latest candle closes BELOW the most recent 15M swing low.
 *   Order Block = last BULLISH candle (close > open) before that swing low.
 *
 * @param {Array<{open, high, low, close, time}>} candles15m
 * @returns {{
 *   direction: 'bullish'|'bearish',
 *   bosPrice: number,
 *   orderBlock: { high: number, low: number, index: number }
 * } | null}
 */
function detect15MBOS(candles15m) {
  if (!candles15m || candles15m.length < 10) {
    logger.warn('[Structure] Insufficient 15M candles');
    return null;
  }

  const swingHighs = detectSwingHighs(candles15m);
  const swingLows  = detectSwingLows(candles15m);

  const latestClose = candles15m[candles15m.length - 1].close;

  // ── Bullish BOS check ──────────────────────────────────────────────────────
  if (swingHighs.length > 0) {
    const lastSwingHigh = swingHighs[swingHighs.length - 1];

    if (latestClose > lastSwingHigh.price) {
      // Find the last bearish candle before the broken swing high (Order Block)
      const ob = findLastBearishCandle(candles15m, lastSwingHigh.index);

      if (ob) {
        logger.debug(
          `[Structure] Bullish BOS @ ${lastSwingHigh.price} | OB zone: ${ob.low.toFixed(2)}–${ob.high.toFixed(2)}`
        );
        return {
          direction: 'bullish',
          bosPrice: lastSwingHigh.price,
          orderBlock: { high: ob.high, low: ob.low, index: ob.index },
        };
      }
    }
  }

  // ── Bearish BOS check ─────────────────────────────────────────────────────
  if (swingLows.length > 0) {
    const lastSwingLow = swingLows[swingLows.length - 1];

    if (latestClose < lastSwingLow.price) {
      // Find the last bullish candle before the broken swing low (Order Block)
      const ob = findLastBullishCandle(candles15m, lastSwingLow.index);

      if (ob) {
        logger.debug(
          `[Structure] Bearish BOS @ ${lastSwingLow.price} | OB zone: ${ob.low.toFixed(2)}–${ob.high.toFixed(2)}`
        );
        return {
          direction: 'bearish',
          bosPrice: lastSwingLow.price,
          orderBlock: { high: ob.high, low: ob.low, index: ob.index },
        };
      }
    }
  }

  logger.debug('[Structure] No 15M BOS detected');
  return null;
}

// ─── Helper: scan backwards for the last bearish candle ──────────────────────

/**
 * Search candles[0..beforeIndex-1] (newest first) for the last candle
 * where close < open (bearish body).
 * @param {Array} candles
 * @param {number} beforeIndex
 * @returns {{ high, low, open, close, index } | null}
 */
function findLastBearishCandle(candles, beforeIndex) {
  for (let i = beforeIndex - 1; i >= 0; i--) {
    if (candles[i].close < candles[i].open) {
      return { ...candles[i], index: i };
    }
  }
  return null;
}

/**
 * Search candles[0..beforeIndex-1] (newest first) for the last candle
 * where close > open (bullish body).
 * @param {Array} candles
 * @param {number} beforeIndex
 * @returns {{ high, low, open, close, index } | null}
 */
function findLastBullishCandle(candles, beforeIndex) {
  for (let i = beforeIndex - 1; i >= 0; i--) {
    if (candles[i].close > candles[i].open) {
      return { ...candles[i], index: i };
    }
  }
  return null;
}

module.exports = { detect15MBOS };
