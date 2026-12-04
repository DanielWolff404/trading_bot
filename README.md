# GHØST Trading - AI-Powered Paper Trading Bot

A premium, modern AI-powered paper trading application built with Next.js, TypeScript, and integrated with Interactive Brokers and xAI Grok.

## 🎯 Features

- **Real-time Market Data**: Connected to Interactive Brokers Trader Workstation
- **AI-Powered Trading Signals**: Leverages xAI Grok for market analysis
- **Risk Management**: Deterministic risk engine with position limits and loss limits
- **Technical Indicators**: RSI, MACD, EMA, support/resistance levels
- **Paper Trading**: Safe, non-live trading mode for strategy testing
- **Dashboard**: Premium dark-mode trading dashboard
- **Trade History**: Complete audit trail of all trades and decisions
- **Backtesting**: Historical strategy testing capability

## 🛠 Tech Stack

- **Frontend**: Next.js 14, React 18, TypeScript, Tailwind CSS, shadcn/ui
- **Backend**: Node.js, Next.js API routes
- **Database**: MySQL with Prisma ORM
- **Broker Integration**: Interactive Brokers (@stoqey/ib)
- **AI**: xAI Grok API
- **Charting**: Recharts
- **State Management**: TanStack React Query
- **Validation**: Zod

## 📋 Prerequisites

- Node.js 18+ (LTS recommended)
- npm or yarn
- MySQL 8.0+ (for database)
- Interactive Brokers Trader Workstation (TWS) running locally on `127.0.0.1:7497`
- xAI API key (from https://console.x.ai/)

## 🚀 Installation

### 1. Clone and Install Dependencies

```bash
cd /Users/danielwolff/Desktop/tradebot
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

**Critical configuration:**

```env
# Interactive Brokers
IBKR_HOST=127.0.0.1
IBKR_PORT=7497
IBKR_CLIENT_ID=1
IBKR_PAPER_ACCOUNT_ID=your_paper_account_id
TRADING_MODE=paper
ENABLE_ORDERS=false

# xAI Grok
XAI_API_KEY=your_grok_api_key
XAI_MODEL=grok-beta

# Database
DATABASE_URL=mysql://user:password@localhost:3306/tradebot

# Trading
STARTING_CAPITAL=10000
BASE_CURRENCY=DKK
MAX_RISK_PERCENT=0.5
MAX_DAILY_LOSS_PERCENT=1
```

### 3. Set Up Database

```bash
npx prisma migrate deploy
npx prisma generate
```

### 4. Start Development Server

```bash
npm run dev
```

This starts both Next.js and the read-only IBKR worker. Open `http://127.0.0.1:3001`. Press Ctrl+C to shut down both processes.

Both processes load environment settings from the project directory using Next.js development precedence. Restart them after editing `.env`. To inspect the migration history without applying changes, run `npx prisma migrate status` with `DATABASE_URL` configured.

## 🔗 Interactive Brokers Setup

### Starting TWS (Trader Workstation)

1. Download and install [Interactive Brokers TWS](https://www.interactivebrokers.com/en/trading/tws.php)
2. Start TWS
3. Navigate to: **Edit** → **Preferences** → **API** → **Settings**
4. Enable API and set:
   - **Socket Port**: `7497` (paper trading)
   - **Enable ActiveX and Socket Clients**: ✓
   - **Read-Only API** ✓

5. Restart TWS

### Paper Account Verification

Sign in to TWS in Paper Trading mode and set `IBKR_PAPER_ACCOUNT_ID` in `.env` to the paper account ID shown in TWS. The worker uses it to select the account for read-only position and balance updates.

## 📊 Dashboard Pages

- **Overview**: Portfolio summary, PnL, connection status
- **Market**: Watchlist, price data, technical indicators
- **AI Analysis**: Grok signals, reasoning, confidence scores
- **Trading Bot**: Bot control, configuration, activity logs
- **Portfolio**: Open positions, unrealized PnL
- **Trade History**: All executed trades with reasoning
- **Backtesting**: Historical strategy testing
- **Settings**: Configuration management

## ⚙️ Configuration

### Risk Management Settings

Located in Settings > Risk Management:

- **Max Risk Per Trade**: 0.5% of account (default)
- **Daily Loss Limit**: 1% of account (default)
- **Max Open Positions**: 3 (configurable)
- **Max Position Size**: Calculated based on risk
- **Stop-Loss & Take-Profit**: Automatically calculated

### Trading Intervals

- **Analysis Interval**: How often to run Grok analysis (default: 60 seconds)
- **Market Hours**: Configurable trading window
- **Watchlist**: Add/remove symbols to monitor

## 🤖 AI Analysis

Grok analyzes:

- Stock price movements
- Trading volume
- Technical indicators (RSI, MACD, EMA)
- Support and resistance levels
- Market volatility
- Risk assessment

Confidence scores are **not calibrated probabilities**. Always validate signals with your own analysis.

## 🛡️ Security & Safety

- **No Live Trading**: Paper mode only until explicitly verified
- **Account Whitelist**: Paper account must be explicitly approved
- **No Credentials in Browser**: All API calls server-side
- **Environment Validation**: Strict validation of trading mode and account
- **Kill Switch**: Emergency stop button on dashboard
- **Connection Stability**: Orders rejected if broker connection is unstable
- **Deterministic Risk**: Independent risk engine cannot be overridden

## 📝 Logging

Logs are output in real-time during development with `pino-pretty`. In production, logs are JSON-formatted for structured logging.

```bash
LOG_LEVEL=debug npm run dev  # Verbose logging
```

## 🧪 Testing

```bash
# Run all tests
npm test

# Watch mode
npm test:watch

# Coverage
npm test -- --coverage
```

**Important**: Tests verify:
- Risk limits are enforced
- Duplicate orders are prevented
- Paper account connections are verified
- Mock data is never presented as real data

## 🏃 Development

### TypeScript Checks

```bash
npm run type-check
```

### Linting

```bash
npm run lint
```

### Building for Production

```bash
npm run build
npm start
```

## 📚 Project Structure

```
tradebot/
├── src/
│   ├── app/                 # Next.js app directory
│   │   ├── api/            # API routes
│   │   ├── market/         # Market page
│   │   ├── portfolio/      # Portfolio page
│   │   ├── trading-bot/    # Bot control page
│   │   ├── ai-analysis/    # Analysis page
│   │   ├── trade-history/  # History page
│   │   ├── backtesting/    # Backtesting page
│   │   └── settings/       # Settings page
│   ├── components/          # React components
│   ├── hooks/              # React hooks
│   ├── lib/
│   │   ├── ibkr/           # Interactive Brokers integration
│   │   ├── grok/           # xAI Grok integration
│   │   ├── trading/        # Trading engine
│   │   ├── indicators/     # Technical indicators
│   │   ├── risk/           # Risk management
│   │   └── database/       # Database utilities
│   ├── workers/            # Node.js worker processes
│   ├── types/              # TypeScript type definitions
│   └── config/             # Configuration management
├── prisma/                  # Database schema
├── tests/                   # Unit and integration tests
├── package.json
├── tsconfig.json
├── tailwind.config.ts
├── postcss.config.js
├── jest.config.js
├── .eslintrc.json
├── .env                     # Environment variables (secrets)
├── .env.example             # Template for .env
└── README.md
```

## 🚨 Important Safety Notes

1. **Paper Trading Only**: This application is designed for paper trading. Live trading requires additional verification and explicit user approval.

2. **Account Verification**: The paper account ID must be verified before any orders can be placed.

3. **AI Confidence**: Grok confidence scores are uncalibrated. Never treat them as probabilities.

4. **Testing Required**: Thoroughly test strategies in backtest mode before enabling paper orders.

5. **Market Hours**: Only trade during configured market hours.

6. **Connection Stability**: Orders are automatically rejected if the broker connection is unstable.

7. **Environment Validation**: The application strictly validates that you're in paper mode.

## 📞 Support

For issues with:

- **Interactive Brokers**: Check [IBKR API Docs](https://interactivebrokers.com/api/doc.html)
- **xAI Grok**: Check [xAI Console](https://console.x.ai/)
- **Prisma**: Check [Prisma Docs](https://www.prisma.io/docs/)
- **Next.js**: Check [Next.js Docs](https://nextjs.org/docs)

## 📄 License

MIT

## ⚠️ Disclaimer

This software is provided as-is for educational and research purposes. Trading involves risk. The authors are not responsible for any financial losses. Always test thoroughly and trade responsibly.

---

**GHØST Trading** - Where data meets intelligence

## YouTube playlist transcript importer

Enable YouTube Data API v3 for your Google Cloud project and set the following values in the server's environment or local `.env` file. Keep the keys out of browser configuration.

```dotenv
YOUTUBE_API_KEY=
XAI_API_KEY=
DATABASE_URL=
YT_DLP_PATH=yt-dlp
ENABLE_ORDERS=false
```

Install a current [official yt-dlp build](https://github.com/yt-dlp/yt-dlp#installation) with bundled YouTube support or install `yt-dlp[default]` in a Python virtual environment. Set `YT_DLP_PATH` to the executable if it is outside the worker's PATH. The worker enables its Node.js runtime for yt-dlp's bundled YouTube support. Use a version of Node supported by the installed yt-dlp release.

```bash
npx prisma migrate deploy
npx prisma generate
npm run worker:youtube
```

Run the worker alongside `npm run dev` or the production Next.js server. Both processes must point to the same MySQL database. The importer resumes queued work after a restart and retries temporary failures with backoff. The Learning Center shows metadata progress, caption progress, and terminal errors.

1. Open **Learning Center**, confirm permission, paste the playlist URL, and select **Import Playlist**. Choose **YouTube video** for a single video.
2. Select **Extract All Transcripts** after metadata completes. Expand the preview or export available transcripts as TXT or JSON. JSON retains cue timestamps and playlist positions.
3. Select **Analyze Playlist with Grok**, or select **Analyze Lesson** for one transcript. Playlist analysis processes all available lessons and keeps findings tied to their own sources. The existing Grok usage limits apply.
4. Save extracted rules with **Save Draft Strategy**. In **Strategy Builder**, manually review, approve, and map rules, then save an approved strategy to backtest it. Drafts are excluded from executable research and order placement remains disabled. The learning feature does not place paper or live orders.

yt-dlp retrieves exposed subtitle tracks only. Restricted videos and videos with no accessible caption track may be marked **Transcript unavailable**. When you have permission to supply your own transcript, attach it to the lesson as TXT, VTT, or SRT. Reimport a legacy playlist URL to add importer controls while keeping existing lessons and findings.

Run `npm test -- --runInBand` for unit tests. To include the MySQL integration test, set `YOUTUBE_TEST_DATABASE_URL` to a disposable empty schema with a name beginning with `ghost_youtube_test`, apply migrations to that schema, and run the same command. The integration test uses stubbed YouTube responses and a local caption executable fixture.
