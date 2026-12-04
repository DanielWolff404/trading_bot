# GHØST Trading - Project Structure

## Complete Directory Layout

```
tradebot/
│
├── 📋 Configuration Files
│   ├── package.json                    # Dependencies & scripts
│   ├── tsconfig.json                   # TypeScript strict config
│   ├── next.config.js                  # Next.js App Router setup
│   ├── tailwind.config.ts              # Tailwind dark mode theme
│   ├── postcss.config.js               # CSS processing pipeline
│   ├── .eslintrc.json                  # Strict linting rules
│   ├── jest.config.js                  # Testing framework
│   ├── .gitignore                      # Git ignore patterns
│   │
│
├── 🔐 Environment
│   ├── .env                            # Environment variables (secrets)
│   └── .env.example                    # Template for .env
│
├── 📚 Documentation
│   ├── README.md                       # Main documentation
│   ├── IMPLEMENTATION_PHASES.md        # Phase breakdown
│   ├── PHASE_1_REPORT.md              # Phase 1 completion report
│   └── PROJECT_STRUCTURE.md            # This file
│
├── 🚀 Setup & Scripts
│   └── setup.sh                        # Quick start script
│
├── 🗂️  Source Code (src/)
│   │
│   ├── app/                            # Next.js App Router
│   │   ├── layout.tsx                  # Root layout (dark mode)
│   │   ├── page.tsx                    # Home page (placeholder)
│   │   ├── globals.css                 # Global Tailwind styles
│   │   │
│   │   └── api/                        # API Routes
│   │       ├── health/
│   │       │   └── route.ts            # Health check endpoint
│   │       │
│   │       ├── ibkr/                   # IBKR connection endpoints (Phase 3)
│   │       ├── grok/                   # Grok analysis endpoints (Phase 5)
│   │       ├── trade/                  # Trade execution endpoints (Phase 7-8)
│   │       └── backtest/               # Backtesting endpoints (Phase 9)
│   │
│   ├── components/                     # React Components (Phase 2)
│   │   ├── layout/                     # Layout components
│   │   │   ├── Sidebar.tsx
│   │   │   ├── Header.tsx
│   │   │   └── Dashboard.tsx
│   │   │
│   │   ├── common/                     # Shared components
│   │   │   ├── Card.tsx
│   │   │   ├── Button.tsx
│   │   │   ├── Input.tsx
│   │   │   └── Select.tsx
│   │   │
│   │   ├── market/                     # Market page components
│   │   ├── portfolio/                  # Portfolio page components
│   │   ├── trading-bot/                # Bot control components
│   │   ├── ai-analysis/                # Analysis page components
│   │   ├── trade-history/              # History page components
│   │   └── backtesting/                # Backtest page components
│   │
│   ├── hooks/                          # React Hooks (Phase 2)
│   │   ├── useIBKRConnection.ts
│   │   ├── usePortfolio.ts
│   │   ├── useGrokAnalysis.ts
│   │   └── useBotState.ts
│   │
│   ├── lib/                            # Business Logic
│   │   │
│   │   ├── logger.ts                   # Pino logging utility
│   │   │
│   │   ├── ibkr/                       # Interactive Brokers Integration (Phase 3)
│   │   │   ├── connection.ts           # Connection manager
│   │   │   ├── account.ts              # Account queries
│   │   │   ├── market-data.ts          # Market data subscriptions
│   │   │   ├── orders.ts               # Order management
│   │   │   └── verification.ts         # Paper account verification
│   │   │
│   │   ├── grok/                       # xAI Grok Integration (Phase 5)
│   │   │   ├── client.ts               # Grok API client
│   │   │   ├── analysis.ts             # Analysis wrapper
│   │   │   ├── validation.ts           # Response validation
│   │   │   └── types.ts                # Grok-specific types
│   │   │
│   │   ├── trading/                    # Trading Engine (Phase 7-8)
│   │   │   ├── engine.ts               # Main trading logic
│   │   │   ├── simulator.ts            # Local order simulator
│   │   │   ├── position-manager.ts     # Position tracking
│   │   │   └── order-executor.ts       # Order placement
│   │   │
│   │   ├── indicators/                 # Technical Indicators (Phase 6)
│   │   │   ├── rsi.ts                  # Relative Strength Index
│   │   │   ├── macd.ts                 # MACD indicator
│   │   │   ├── ema.ts                  # Exponential Moving Averages
│   │   │   ├── support-resistance.ts   # S/R levels
│   │   │   └── volatility.ts           # Volatility calculation
│   │   │
│   │   ├── risk/                       # Risk Management (Phase 7)
│   │   │   ├── manager.ts              # Main risk engine
│   │   │   ├── position-sizer.ts       # Position sizing
│   │   │   ├── validators.ts           # Signal validation
│   │   │   └── limits.ts               # Risk limits enforcement
│   │   │
│   │   └── database/                   # Database Utilities
│   │       ├── prisma.ts               # Prisma client singleton
│   │       ├── migrations.ts           # Migration helpers
│   │       └── seed.ts                 # Database seeding
│   │
│   ├── workers/                        # Node.js Worker Processes (Phase 3)
│   │   ├── ibkr-worker.ts              # IBKR connection worker
│   │   ├── analysis-worker.ts          # Analysis scheduler worker
│   │   └── trade-executor-worker.ts    # Order execution worker
│   │
│   ├── types/                          # TypeScript Type Definitions
│   │   └── index.ts                    # All shared types
│   │
│   └── config/                         # Configuration Management
│       └── index.ts                    # Zod-validated config loader
│
├── 📊 Database (prisma/)
│   ├── schema.prisma                   # Prisma database schema
│   └── migrations/                     # Database migrations (after setup)
│
└── 🧪 Tests (tests/)
    ├── unit/                           # Unit tests
    ├── integration/                    # Integration tests
    ├── risk/                           # Risk engine tests
    └── e2e/                            # End-to-end tests

```

## File Purposes by Phase

### Phase 1: Initialization ✅ COMPLETE
- Configuration files (tsconfig, next.config, tailwind.config, etc.)
- Core types (`src/types/index.ts`)
- Configuration manager (`src/config/index.ts`)
- Logger utility (`src/lib/logger.ts`)
- Root layout and CSS (`src/app/layout.tsx`, `globals.css`)
- Database schema (`prisma/schema.prisma`)
- Documentation

### Phase 2: Dashboard Layout (NEXT)
- Layout components (`components/layout/`)
- UI component library (`components/common/`)
- Page components for each dashboard page
- React hooks for state management
- Global state with React Query

### Phase 3: IBKR Read-Only Connection
- IBKR connection manager (`lib/ibkr/connection.ts`)
- Account queries (`lib/ibkr/account.ts`)
- Market data subscriptions (`lib/ibkr/market-data.ts`)
- Paper account verification (`lib/ibkr/verification.ts`)
- IBKR worker process (`workers/ibkr-worker.ts`)
- API endpoints (`app/api/ibkr/`)

### Phase 4: Paper Account Verification
- Account allowlist validation
- Paper mode verification
- Account ID whitelist checking

### Phase 5: Grok AI Integration
- Grok API client (`lib/grok/client.ts`)
- Signal validation (`lib/grok/validation.ts`)
- Analysis wrapper (`lib/grok/analysis.ts`)
- API endpoints (`app/api/grok/`)

### Phase 6: Market Data & Indicators
- Technical indicator calculations (`lib/indicators/`)
- Market data processing

### Phase 7: Risk Management
- Risk manager (`lib/risk/manager.ts`)
- Position sizing (`lib/risk/position-sizer.ts`)
- Signal validation (`lib/risk/validators.ts`)
- Limits enforcement (`lib/risk/limits.ts`)

### Phase 8: Trading Engine
- Trading logic (`lib/trading/engine.ts`)
- Order simulator (`lib/trading/simulator.ts`)
- Position manager (`lib/trading/position-manager.ts`)
- Order executor (`lib/trading/order-executor.ts`)

### Phase 9: IBKR Paper Orders
- Verified order placement to paper account
- Order status tracking

### Phase 10: Database & Backtesting
- Database persistence
- Trade history recording
- Backtesting engine and UI

## Key Technologies by Directory

| Directory | Technology | Purpose |
|-----------|-----------|---------|
| `app/` | Next.js App Router | Web UI and API |
| `components/` | React + TypeScript | UI components |
| `hooks/` | React Hooks | Custom logic |
| `lib/ibkr/` | @stoqey/ib | Broker integration |
| `lib/grok/` | Axios | AI analysis |
| `lib/indicators/` | TypeScript | Technical analysis |
| `lib/risk/` | TypeScript | Risk computation |
| `prisma/` | Prisma ORM | Database |
| `workers/` | Node.js | Background processes |

## Development Workflow

1. **Local Development**
   ```bash
   npm run dev
   # Starts Next.js dev server on http://localhost:3000
   ```

2. **Type Checking**
   ```bash
   npm run type-check
   # Verifies TypeScript compilation
   ```

3. **Linting**
   ```bash
   npm run lint
   # Checks code quality
   ```

4. **Testing**
   ```bash
   npm test
   npm test:watch
   ```

5. **Building**
   ```bash
   npm run build
   npm start
   ```

## Import Paths

All imports use the `@/` alias for cleaner imports:

```typescript
// Instead of:
import { logger } from "../../../../lib/logger";

// Use:
import { logger } from "@/lib/logger";
```

## Security Layers

1. **Environment Validation**: Zod schema validates all env vars
2. **TypeScript**: Strict types prevent runtime errors
3. **API Routes**: All auth/secrets on backend
4. **Worker Processes**: IBKR connection isolated from browser
5. **Risk Engine**: Independent validation of all trades
6. **Logging**: Comprehensive audit trail

## Performance Considerations

- **React Query**: Efficient server state caching
- **Next.js**: Automatic code splitting
- **Tailwind**: Minimal CSS with utility classes
- **Worker Processes**: IBKR connection won't block UI
- **Database Indexing**: Strategic indexes on frequently queried fields

---

This structure supports modular development, testing, and future scalability.
