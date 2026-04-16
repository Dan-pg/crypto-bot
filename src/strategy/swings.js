'use strict';

/**
 * Swing point detection — pure functions, no side effects.
 *
 * A Swing High is a candle whose `high` is strictly greater than the
 * `lookback` candles on BOTH sides.
 *
 * A Swing Low is a candle whose `low` is strictly less than the
 * `lookback` candles on BOTH sides.
 *
 * The lookback default of 2 matches the specification:
 *   "Swing High = high greater than 2 candles before and after"
 */

const DEFAULT_LOOKBACK = 2;

/**
 * Detect all swing highs in a candle array.
 *
 * @param {Array<{high: number, time: number}>} candles
 * @param {number} lookback - candles to compare on each side (default 2)
 * @returns {Array<{index: number, price: number, time: number}>}
 */
function detectSwingHighs(candles, lookback = DEFAULT_LOOKBACK) {
  const swings = [];

  // We need lookback candles on each side, so valid range is [lookback, len-lookback-1]
  for (let i = lookback; i < candles.length - lookback; i++) {
    let isSwingHigh = true;

    for (let j = 1; j <= lookback; j++) {
      if (
        candles[i].high <= candles[i - j].high ||
        candles[i].high <= candles[i + j].high
      ) {
        isSwingHigh = false;
        break;
      }
    }

    if (isSwingHigh) {
      swings.push({
        index: i,
        price: candles[i].high,
        time: candles[i].time,
      });
    }
  }

  return swings;
}

/**
 * Detect all swing lows in a candle array.
 *
 * @param {Array<{low: number, time: number}>} candles
 * @param {number} lookback
 * @returns {Array<{index: number, price: number, time: number}>}
 */
function detectSwingLows(candles, lookback = DEFAULT_LOOKBACK) {
  const swings = [];

  for (let i = lookback; i < candles.length - lookback; i++) {
    let isSwingLow = true;

    for (let j = 1; j <= lookback; j++) {
      if (
        candles[i].low >= candles[i - j].low ||
        candles[i].low >= candles[i + j].low
      ) {
        isSwingLow = false;
        break;
      }
    }

    if (isSwingLow) {
      swings.push({
        index: i,
        price: candles[i].low,
        time: candles[i].time,
      });
    }
  }

  return swings;
}

module.exports = { detectSwingHighs, detectSwingLows };
