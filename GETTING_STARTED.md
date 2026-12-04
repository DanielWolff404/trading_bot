# GHØST Trading - Getting Started Checklist

## ✅ Phase 1: Initialization - COMPLETE

### Pre-Installation Requirements
- [ ] Node.js 18+ installed
- [ ] npm installed and working
- [ ] MySQL 8.0+ installed or cloud instance ready
- [ ] Terminal access to project directory

### Quick Installation

```bash
cd /Users/danielwolff/Desktop/tradebot
npm install
npm run type-check
npm run dev
```

### Post-Installation Verification

1. **Check Node Environment**
   ```bash
   node --version          # Should be v18+
   npm --version           # Should be 8+
   ```

2. **Verify Installation**
   ```bash
   cd /Users/danielwolff/Desktop/tradebot
   npm run type-check      # Should pass (after npm install)
   npm run lint            # Should have 0 errors
   ```

3. **Start Dev Server**
   ```bash
   npm run dev
   # Should output: ▲ Next.js 14.0.4
   # Ready in 2.3s on http://localhost:3000
   ```

4. **Test Health Endpoint**
   ```bash
   curl http://localhost:3000/api/health
   # Should return: {"status":"ok","timestamp":"...","version":"0.1.0"}
   ```

## 📋 Configuration Checklist

### Environment Variables (.env)

Before starting the bot, configure these variables:

**Interactive Brokers**
- [ ] IBKR_HOST = `127.0.0.1` (should be default)
- [ ] IBKR_PORT = `7497` (should be default)
- [ ] IBKR_CLIENT_ID = `1` (should be default)
- [ ] IBKR_PAPER_ACCOUNT_ID = your actual paper account ID
  - The worker uses it to select the paper account for read-only updates
  - Find in TWS: Account > Summary > Account ID
- [ ] TRADING_MODE = `paper` (must stay as paper)
- [ ] ENABLE_ORDERS = `false`

**xAI Grok Configuration**
- [ ] XAI_API_KEY = your Grok API key
  - Get from: https://console.x.ai/
  - Create a new API key for this project
- [ ] XAI_MODEL = `grok-beta` (default)

**Database**
- [ ] DATABASE_URL = MySQL connection string
  - Format: `mysql://user:password@host:port/database`
  - Example: `mysql://root:password@localhost:3306/tradebot_dev`
  - Set up MySQL database first

**Trading Parameters**
- [ ] STARTING_CAPITAL = `10000` (or your amount)
- [ ] BASE_CURRENCY = `DKK` (or your currency)
- [ ] MAX_RISK_PERCENT = `0.5` (conservative default)
- [ ] MAX_DAILY_LOSS_PERCENT = `1` (conservative default)

### Interactive Brokers Setup

#### On Your MacBook:
1. [ ] Download and install [TWS](https://www.interactivebrokers.com/en/trading/tws.php)
2. [ ] Launch TWS
3. [ ] Go to: Edit → Preferences → API → Settings
4. [ ] Configure:
   - [ ] ✓ Enable ActiveX and Socket Clients
   - [ ] Socket Port `7497` in Paper Trading mode
   - [ ] ✓ Read-Only API
5. [ ] Get your paper account ID:
   - In TWS: Account menu → Select Account
   - Or: Account > Summary > Account ID
6. [ ] Add to .env: `IBKR_PAPER_ACCOUNT_ID=YOUR_ID`
7. [ ] Restart TWS

#### Verification:
- [ ] TWS is running
- [ ] Can connect to `127.0.0.1:7497`
- [ ] Paper account ID is correct format (e.g., `YOUR_PAPER_ACCOUNT_ID`)

### MySQL Database Setup

#### Local Installation:
```bash
# macOS with Homebrew
brew install mysql@8.0
brew services start mysql@8.0

# Then create database
mysql -u root -p
# In MySQL prompt:
CREATE DATABASE tradebot_dev;
CREATE USER 'tradebot'@'localhost' IDENTIFIED BY 'your_password';
GRANT ALL PRIVILEGES ON tradebot_dev.* TO 'tradebot'@'localhost';
FLUSH PRIVILEGES;
```

#### Cloud Alternative (AWS RDS, Google Cloud SQL, etc.):
- [ ] Create MySQL 8.0+ instance
- [ ] Note the connection string
- [ ] Update DATABASE_URL in .env

#### Verification:
```bash
# Test connection
mysql -u tradebot -p -h localhost -D tradebot_dev -e "SELECT 1;"
# Should return: 1
```

### xAI Grok API Setup

1. [ ] Go to https://console.x.ai/
2. [ ] Sign up or log in
3. [ ] Create new API key
4. [ ] Set limits and permissions
5. [ ] Copy the key to .env: `XAI_API_KEY=your_key_here`

#### Verification:
```bash
# After npm install, test the connection (Phase 5)
# This will be implemented in Phase 5
```

## 🚀 First Run Checklist

### Before Starting Dev Server:
- [ ] All .env variables configured
- [ ] MySQL database created and running
- [ ] TWS running with API enabled
- [ ] npm install completed successfully
- [ ] npm run type-check passes

### Starting the Application:
```bash
cd /Users/danielwolff/Desktop/tradebot
npm run dev
```

### Expected Output:
```
▲ Next.js 14.0.4
- Local:        http://localhost:3000
- Environments: .env

Ready in 1.2s
```

### Testing Dashboard Access:
- [ ] Open http://localhost:3000 in browser
- [ ] Should see "GHØST Trading" home page
- [ ] No errors in browser console
- [ ] No errors in terminal

### Testing API:
```bash
# In another terminal
curl http://localhost:3000/api/health
# Should respond with: {"status":"ok",...}
```

## 🔗 Phase 2 Prerequisites

After Phase 1 is complete and running, Phase 2 (Dashboard Layout) will require:

- [ ] npm install completed
- [ ] TypeScript compilation working
- [ ] Dev server can start
- [ ] Health endpoint responding
- [ ] Tailwind CSS loaded correctly

Phase 2 does NOT require:
- Interactive Brokers connection
- Grok API working
- Database connected
- Any trading functionality

## ⚠️ Critical Safety Checks

Before proceeding to Phase 3 (IBKR Connection):

### Account Verification
- [ ] Paper account ID is explicitly listed in allowlist
- [ ] TRADING_MODE is "paper"
- [ ] ENABLE_ORDERS is "false"
- [ ] Never relying only on port number for safety

### Environment Validation
```bash
# After npm install, verify env vars are loaded correctly
npm run type-check  # Should pass
```

### Code Review
- [ ] No hardcoded API keys
- [ ] No credentials in git
- [ ] .gitignore properly configured
- [ ] .env is in .gitignore

## 📞 Troubleshooting

### npm install fails
```bash
# Try with legacy peer deps
npm install --legacy-peer-deps

# Or clear cache
npm cache clean --force
npm install
```

### TypeScript errors after install
```bash
# May be missing node types
npm install --save-dev @types/node

# Then check again
npm run type-check
```

### Dev server won't start
```bash
# Check if port 3000 is in use
lsof -i :3000

# Kill the process if needed
kill -9 <PID>

# Then try again
npm run dev
```

### Health endpoint not responding
- [ ] Dev server is actually running
- [ ] Browser address is correct: http://localhost:3000/api/health
- [ ] No firewall blocking
- [ ] Try: `curl http://localhost:3000/api/health`

### .env variables not loading
- [ ] .env file is in project root (not in src/)
- [ ] Restart dev server after changing .env
- [ ] No spaces in variable values
- [ ] Database URL format is correct

## 📚 Documentation to Review

After installation, read in this order:

1. **README.md** - Overall feature overview
2. **IMPLEMENTATION_PHASES.md** - What's being built
3. **PROJECT_STRUCTURE.md** - Code organization
4. **PHASE_1_REPORT.md** - What was completed
5. **.env.example** - Configuration template

## 🎯 Next Steps After Phase 1

1. Install dependencies: `npm install`
2. Configure .env with actual values
3. Set up MySQL database
4. Set up Interactive Brokers
5. Configure xAI Grok API
6. Start dev server: `npm run dev`
7. Verify everything works
8. Proceed to Phase 2: Dashboard Layout

---

**Estimated Time**: 
- Installation: 2-5 minutes
- Configuration: 10-20 minutes
- Verification: 5-10 minutes
- **Total: 20-35 minutes**

**Current Status**: ✅ All Phase 1 files created - Ready for `npm install`
