'use strict';

const { detectSwingHighs, detectSwingLows } = require('./swings');
const logger = require('../utils/logger');

/**
 * Determine the 4H market bias.
 *
 * Rules (per specification):
 *   Bullish → price (latest close) breaks ABOVE the last swing high
 *   Bearish → price (latest close) breaks BELOW the last swing low
 *   Neutral → price is between the last swing high and last swing low
 *
 * @param {Array<{open, high, low, close}>} candles4h
 * @returns {'bullish' | 'bearish' | 'neutral'}
 */
function get4HBias(candles4h) {
  if (!candles4h || candles4h.length < 10) {
    logger.warn('[Bias] Insufficient 4H candles to determine bias');
    return 'neutral';
  }

  const swingHighs = detectSwingHighs(candles4h);
  const swingLows  = detectSwingLows(candles4h);

  // Need at least one swing high AND one swing low
  if (swingHighs.length === 0 || swingLows.length === 0) {
    logger.debug('[Bias] Not enough swing points on 4H — returning neutral');
    return 'neutral';
  }

  const latestClose   = candles4h[candles4h.length - 1].close;
  const lastSwingHigh = swingHighs[swingHighs.length - 1].price;
  const lastSwingLow  = swingLows[swingLows.length - 1].price;

  if (latestClose > lastSwingHigh) {
    logger.debug(
      `[Bias] BULLISH — close ${latestClose} > swing high ${lastSwingHigh}`
    );
    return 'bullish';
  }

  if (latestClose < lastSwingLow) {
    logger.debug(
      `[Bias] BEARISH — close ${latestClose} < swing low ${lastSwingLow}`
    );
    return 'bearish';
  }

  logger.debug(
    `[Bias] NEUTRAL — close ${latestClose} between [${lastSwingLow}, ${lastSwingHigh}]`
  );
  return 'neutral';
}

module.exports = { get4HBias };
