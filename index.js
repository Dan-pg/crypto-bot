'use strict';

// ─── Load Environment Variables First ────────────────────────────────────────
require('dotenv').config();

const cron      = require('node-cron');
const express   = require('express');
const config    = require('./src/config/config');
const logger    = require('./src/utils/logger');
const { analyseSymbol }  = require('./src/strategy/signal');
const { initBot, sendSignal, sendError } = require('./src/telegram/bot');
const { resetAllCounts }  = require('./src/utils/session');
const { resetSession }    = require('./src/utils/dedup');

// ─── Validate Configuration ───────────────────────────────────────────────────
try {
  config.validate();
} catch (err) {
  console.error(`❌ Configuration error: ${err.message}`);
  console.error('   Please check your .env file. See .env.example for reference.');
  process.exit(1);
}

// ─── Banner ───────────────────────────────────────────────────────────────────
logger.info('╔═══════════════════════════════════════════════╗');
logger.info('║       🚀 Crypto Signal Bot  v1.0.0            ║');
logger.info('╚═══════════════════════════════════════════════╝');
logger.info(`📊 Watching: ${config.symbols.join(', ')}`);
logger.info(`⏱  Poll interval: ${config.pollIntervalSeconds}s`);
logger.info(`🗽 NY Session filter: ${config.disableSessionFilter ? 'DISABLED (24/7 mode)' : 'ENABLED (13:00–22:00 UTC)'}`);
logger.info(`📈 Max trades per session: ${config.maxTradesPerSession}`);

// ─── Telegram Bot ─────────────────────────────────────────────────────────────
initBot();

// ─── Express Health Check Server ─────────────────────────────────────────────
const app = express();

app.get('/health', (_req, res) => {
  res.json({
    status:    'ok',
    uptime:    Math.floor(process.uptime()),
    pid:       process.pid,
    symbols:   config.symbols,
    timestamp: new Date().toISOString(),
  });
});

app.listen(config.port, () => {
  logger.info(`🏥 Health check server running on http://localhost:${config.port}/health`);
});

// ─── Analysis Loop ────────────────────────────────────────────────────────────
/**
 * Run the SMC strategy pipeline for every configured symbol.
 * Fires once immediately on startup, then on the cron schedule.
 */
async function runAnalysis() {
  logger.info(`[Bot] ──── Analysis cycle started ────`);

  for (const symbol of config.symbols) {
    try {
      const signal = await analyseSymbol(symbol);
      if (signal) {
        await sendSignal(signal);
      }
    } catch (err) {
      logger.error(`[Bot] Unexpected error analysing ${symbol}: ${err.stack || err.message}`);
      // Send an admin alert but keep running
      await sendError(`Unexpected error analysing ${symbol}: ${err.message}`);
    }
  }

  logger.info(`[Bot] ──── Analysis cycle complete ────`);
}

// ─── Cron Scheduler ──────────────────────────────────────────────────────────
/**
 * node-cron supports second-level precision with 6-part expressions.
 * For intervals < 60s we use seconds; otherwise we use minutes.
 */
const intervalSec = config.pollIntervalSeconds;

if (intervalSec < 60) {
  // e.g. every 30 seconds: "*/30 * * * * *"
  cron.schedule(`*/${intervalSec} * * * * *`, runAnalysis);
  logger.info(`⏰ Scheduler: every ${intervalSec} seconds`);
} else {
  const intervalMin = Math.floor(intervalSec / 60);
  // e.g. every 2 minutes: "*/2 * * * *"
  cron.schedule(`*/${intervalMin} * * * *`, runAnalysis);
  logger.info(`⏰ Scheduler: every ${intervalMin} minute(s)`);
}

// ─── Daily Reset: Start of NY Session ─────────────────────────────────────────
// Reset trade counters and dedup cache at 13:00 UTC (NY open)
cron.schedule('0 13 * * *', () => {
  logger.info('[Bot] 🗽 New York session opened — resetting trade counters and dedup cache');
  resetAllCounts();
  resetSession();
});

// ─── Graceful Shutdown ────────────────────────────────────────────────────────
function shutdown(signal) {
  logger.info(`[Bot] ${signal} received — shutting down gracefully...`);
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

process.on('uncaughtException', (err) => {
  logger.error(`[Bot] Uncaught exception: ${err.stack || err.message}`);
  // Don't exit — let PM2 decide
});

process.on('unhandledRejection', (reason) => {
  logger.error(`[Bot] Unhandled rejection: ${reason}`);
});

// ─── Initial Run ──────────────────────────────────────────────────────────────
// Run one cycle right away so you don't wait for the first cron tick
runAnalysis().catch((err) => {
  logger.error(`[Bot] Initial analysis failed: ${err.message}`);
});
