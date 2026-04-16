'use strict';

/**
 * Fibonacci extension take-profit calculator.
 *
 * Per specification:
 *   TP1 = entry ± (range × 0.21)   [21% extension]
 *   TP2 = entry ± (range × 0.61)   [61% extension]
 *
 * Where:
 *   range = | entryPrice - stopLoss |
 *   + for bullish (long), − for bearish (short)
 *
 * @param {number} entryPrice  - midpoint of the order block entry zone
 * @param {number} stopLoss    - stop loss price
 * @param {'bullish'|'bearish'} direction
 * @returns {{ tp1: number, tp2: number }}
 */
function calcFibTargets(entryPrice, stopLoss, direction) {
  const range = Math.abs(entryPrice - stopLoss);

  if (direction === 'bullish') {
    return {
      tp1: entryPrice + range * 0.21,
      tp2: entryPrice + range * 0.61,
    };
  }

  return {
    tp1: entryPrice - range * 0.21,
    tp2: entryPrice - range * 0.61,
  };
}

module.exports = { calcFibTargets };
