# 🚀 Crypto Signal Bot

A production-ready, multi-timeframe crypto trading signal bot built with Node.js.
Fetches live OHLCV data from Binance (no API key required), runs a Smart Money
Concept (SMC) strategy across 4H / 15M / 1M timeframes, and sends structured
trade signals to a Telegram channel.

---

## Features

- **Multi-timeframe analysis** — 4H bias → 15M BOS → 1M entry confirmation
- **SMC strategy** — Swing detection, Order Block identification, Fibonacci TPs
- **Telegram signals** — Rich HTML messages sent to your private chat or group
- **Session filter** — Only trades during New York session (13:00–22:00 UTC)
- **Deduplication** — 30-minute cooldown per symbol prevents signal spam
- **Trade limits** — Max 2 signals per symbol per session
- **Retry logic** — Exponential back-off on Binance API errors
- **Health endpoint** — `GET /health` for monitoring
- **PM2 ready** — Persistent background process on VPS

---

## Project Structure

```
BOT/
├── index.js                   ← Entry point
├── package.json
├── .env.example               ← Environment variable template
├── .gitignore
├── logs/                      ← Auto-created at runtime
└── src/
    ├── config/
    │   └── config.js          ← Centralised config from .env
    ├── services/
    │   └── binance.js         ← Binance public REST client (with retry)
    ├── strategy/
    │   ├── swings.js          ← Swing high/low detection
    │   ├── bias.js            ← 4H market bias
    │   ├── structure.js       ← 15M BOS + Order Block detection
    │   ├── entry.js           ← 1M entry confirmation
    │   ├── fibonacci.js       ← Fibonacci TP calculator (21% / 61%)
    │   └── signal.js          ← Full strategy pipeline orchestrator
    ├── telegram/
    │   └── bot.js             ← Telegram bot (signals + commands)
    └── utils/
        ├── logger.js          ← Winston logger (console + file)
        ├── dedup.js           ← Signal deduplication
        └── session.js         ← NY session + trade counter
```

---

## Trading Strategy

### Multi-Timeframe Analysis
| Timeframe | Role |
|-----------|------|
| 4H | Determine directional bias |
| 15M | Detect Break of Structure (BOS) + Order Block |
| 1M | Entry confirmation (micro BOS or liquidity sweep) |

### Swing Detection
- **Swing High** — candle high > 2 candles before AND 2 candles after
- **Swing Low**  — candle low  < 2 candles before AND 2 candles after

### 4H Bias
- **Bullish** → latest close breaks above last swing high
- **Bearish** → latest close breaks below last swing low

### 15M Break of Structure
- **Bullish BOS** → close above 15M swing high
- **Bearish BOS** → close below 15M swing low
- **Order Block** → last bearish candle before bullish BOS (and vice versa)

### 1M Entry Confirmation
- **Micro BOS** — close above/below a 1M swing level
- **Liquidity sweep** — wick through swing level, close reversal

### Fibonacci Take Profits
- **TP1** = entry ± (range × 0.21)  ← 21% extension
- **TP2** = entry ± (range × 0.61)  ← 61% extension

Where `range = |entryMid − stopLoss|`

### Filters
- Must align with 4H bias direction
- Only during New York session (13:00–22:00 UTC)
- Max 2 signals per symbol per session
- 30-minute dedup cooldown per symbol

---

## Telegram Bot Setup

### Step 1 — Create a Bot via BotFather

1. Open Telegram → search for **@BotFather**
2. Send `/newbot`
3. Enter a name (e.g. `My Signal Bot`)
4. Enter a username ending in `bot` (e.g. `mycrypto_signal_bot`)
5. BotFather replies with your **bot token** — copy it:
   ```
   123456789:AAFxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```

### Step 2 — Get Your Chat ID

1. Start a conversation with your new bot (click the link BotFather sent)
2. Send any message (e.g. `/start`)
3. Open this URL in your browser (replace `<TOKEN>` with your bot token):
   ```
   https://api.telegram.org/bot<TOKEN>/getUpdates
   ```
4. Find the `"chat"` object in the JSON response:
   ```json
   "chat": { "id": 123456789, ... }
   ```
5. That number is your **Chat ID**

> **Tip:** For a group chat, add the bot to the group, send a message,
> then call `/getUpdates`. The Chat ID of a group starts with `-`.

### Step 3 — Configure Environment Variables

```bash
cp .env.example .env
# Edit .env and paste your token and chat ID
```

```dotenv
TELEGRAM_TOKEN=123456789:AAFxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
CHAT_ID=123456789
```

---

## Running Locally

```bash
# 1. Install dependencies
npm install

# 2. Create and configure .env
cp .env.example .env
# Edit .env — fill in TELEGRAM_TOKEN and CHAT_ID

# 3. Start the bot
npm start

# 4. (Optional) development mode with auto-restart
npm run dev
```

The bot will:
- Immediately run one analysis cycle on startup
- Poll every 30 seconds (configurable via `POLL_INTERVAL_SECONDS`)
- Log to console and `logs/bot.log`
- Serve a health-check at `http://localhost:3000/health`

### Bypass NY Session for local testing

```dotenv
DISABLE_SESSION_FILTER=true
```

---

## Telegram Commands

Once the bot is running, open your chat with it and send:

| Command | Action |
|---------|--------|
| `/start` | Show welcome message |
| `/status` | Show bot status, symbols, trade counts |
| `/pause` | Toggle signal sending on/off |

---

## VPS Deployment Guide (Ubuntu 22.04)

### Step 1 — Connect via SSH

```bash
ssh root@YOUR_VPS_IP
```

### Step 2 — Install Node.js 20 LTS

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v   # should print v20.x.x
npm  -v
```

### Step 3 — Install Git

```bash
sudo apt-get install -y git
git --version
```

### Step 4 — Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/crypto-bot.git /opt/crypto-bot
cd /opt/crypto-bot
```

> If you are not using Git, copy files via `scp` or a SFTP client:
> ```bash
> scp -r ./BOT root@YOUR_VPS_IP:/opt/crypto-bot
> ```

### Step 5 — Install Dependencies

```bash
cd /opt/crypto-bot
npm install --production
```

### Step 6 — Create the .env File

```bash
cp .env.example .env
nano .env
```

Fill in at minimum:

```dotenv
TELEGRAM_TOKEN=your_token_here
CHAT_ID=your_chat_id_here
```

Save and exit: `Ctrl+X` → `Y` → `Enter`

### Step 7 — Test Run

```bash
node index.js
```

You should see the bot banner in the console and (if the NY session is active
or `DISABLE_SESSION_FILTER=true`) analysis logs. Press `Ctrl+C` to stop.

### Step 8 — Keep the Bot Running Permanently with PM2

```bash
# Install PM2 globally
npm install -g pm2

# Start the bot under PM2
pm2 start index.js --name crypto-bot

# Save the process list so it survives reboots
pm2 save

# Register PM2 as a system startup service
pm2 startup
# → Follow the command printed by PM2 (copy-paste and run it)
```

#### Useful PM2 Commands

```bash
pm2 list                  # show all running processes
pm2 logs crypto-bot       # stream live logs
pm2 logs crypto-bot --lines 100   # last 100 log lines
pm2 restart crypto-bot    # restart after code changes
pm2 stop crypto-bot       # stop the bot
pm2 delete crypto-bot     # remove from PM2
pm2 monit                 # live dashboard
```

### Step 9 — Firewall (Optional but Recommended)

```bash
# Allow SSH (always do this first to avoid locking yourself out)
sudo ufw allow OpenSSH

# Allow the health-check port
sudo ufw allow 3000/tcp

# Enable the firewall
sudo ufw enable

# Verify
sudo ufw status
```

---

## Environment Variables Reference

| Variable | Default | Description |
|----------|---------|-------------|
| `TELEGRAM_TOKEN` | *(required)* | Bot token from @BotFather |
| `CHAT_ID` | *(required)* | Your Telegram user or group chat ID |
| `SYMBOLS` | `BTCUSDT,ETHUSDT` | Comma-separated trading pairs |
| `POLL_INTERVAL_SECONDS` | `30` | Seconds between analysis cycles |
| `MAX_TRADES_PER_SESSION` | `2` | Max signals per symbol per NY session |
| `DISABLE_SESSION_FILTER` | `false` | Set `true` to trade 24/7 |
| `BINANCE_BASE_URL` | `https://api.binance.com` | Binance REST base URL |
| `LOG_LEVEL` | `info` | `error` / `warn` / `info` / `debug` |
| `PORT` | `3000` | Health-check HTTP port |

---

## Sample Telegram Signal

```
🚨 TRADE SIGNAL

📊 Pair:        BTCUSDT
📈 Direction:   BUY
🕐 Timeframes:  4H + 15M + 1M aligned

🎯 Entry Zone:  62,100.00 – 62,350.00
🛑 Stop Loss:   62,099.98
✅ TP1:         62,402.50  (+21% ext)
🏆 TP2:         62,552.50  (+61% ext)

⏰ 2026-04-15 14:32 UTC

⚠️ Risk 1–2% per trade. Not financial advice. DYOR.
```

---

## Logs

Logs are written to the `logs/` directory (auto-created):

| File | Contents |
|------|----------|
| `logs/bot.log` | All log levels (rotating, max 5 MB × 3 files) |
| `logs/error.log` | Errors only |

---

## Health Check

```bash
curl http://localhost:3000/health
```

Response:
```json
{
  "status": "ok",
  "uptime": 3600,
  "pid": 12345,
  "symbols": ["BTCUSDT", "ETHUSDT"],
  "timestamp": "2026-04-15T14:00:00.000Z"
}
```

---

## Adding More Symbols

Edit `.env`:

```dotenv
SYMBOLS=BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT
```

Restart the bot. No code changes required.

---

## Disclaimer

This bot is for educational purposes only. Crypto trading carries significant
financial risk. Always use a stop loss and never risk more than you can afford
to lose. This software provides no guarantee of profitability.
