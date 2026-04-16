'use strict';

const axios = require('axios');
const config = require('../config/config');
const logger = require('../utils/logger');

const MAX_RETRIES = 3;
const BASE_RETRY_DELAY_MS = 1000; // doubles each attempt: 1s → 2s → 4s

/**
 * Non-blocking sleep helper.
 * @param {number} ms
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Map a raw Binance kline array to a readable OHLCV object.
 * Binance kline format: [openTime, open, high, low, close, volume, ...]
 *
 * @param {Array} rawCandle
 * @returns {{ time: number, open: number, high: number, low: number, close: number, volume: number }}
 */
function mapCandle(rawCandle) {
  return {
    time: rawCandle[0],               // open time (ms timestamp)
    open: parseFloat(rawCandle[1]),
    high: parseFloat(rawCandle[2]),
    low: parseFloat(rawCandle[3]),
    close: parseFloat(rawCandle[4]),
    volume: parseFloat(rawCandle[5]),
  };
}

/**
 * Fetch OHLCV klines from the Binance public REST API.
 * Retries up to MAX_RETRIES times with exponential back-off.
 *
 * @param {string} symbol   - e.g. 'BTCUSDT'
 * @param {string} interval - e.g. '1m', '15m', '4h'
 * @param {number} limit    - number of candles (max 1000, default 100)
 * @returns {Promise<Array>} - array of OHLCV objects, empty on failure
 */
async function fetchKlines(symbol, interval, limit = 100) {
  const url = `${config.binanceBaseUrl}/api/v3/klines`;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      logger.debug(`[Binance] Fetching ${symbol} ${interval} (limit=${limit}), attempt ${attempt}`);

      const response = await axios.get(url, {
        params: { symbol, interval, limit },
        timeout: 10_000, // 10 second request timeout
      });

      const candles = response.data.map(mapCandle);
      logger.debug(`[Binance] Received ${candles.length} candles for ${symbol} ${interval}`);
      return candles;

    } catch (err) {
      const isLastAttempt = attempt === MAX_RETRIES;
      const delay = BASE_RETRY_DELAY_MS * Math.pow(2, attempt - 1);

      // Extract a clean error message from Axios
      const errMsg = err.response
        ? `HTTP ${err.response.status}: ${JSON.stringify(err.response.data)}`
        : err.message;

      if (isLastAttempt) {
        logger.error(
          `[Binance] Failed to fetch ${symbol} ${interval} after ${MAX_RETRIES} attempts: ${errMsg}`
        );
        return [];
      }

      logger.warn(
        `[Binance] Attempt ${attempt}/${MAX_RETRIES} failed for ${symbol} ${interval}: ${errMsg}. Retrying in ${delay}ms...`
      );
      await sleep(delay);
    }
  }

  return [];
}

module.exports = { fetchKlines };
