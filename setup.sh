#!/bin/bash

# GHØST Trading - Quick Start Script
# Run this after Phase 1 completion

echo "================================"
echo "GHØST Trading - Setup Script"
echo "================================"
echo ""

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed"
    echo "   Please install Node.js 18+ from https://nodejs.org"
    exit 1
fi

NODE_VERSION=$(node -v)
echo "✅ Node.js detected: $NODE_VERSION"
echo ""

# Check npm
if ! command -v npm &> /dev/null; then
    echo "❌ npm is not installed"
    exit 1
fi

NPM_VERSION=$(npm -v)
echo "✅ npm detected: $NPM_VERSION"
echo ""

# Install dependencies
echo "📦 Installing dependencies..."
echo "   This may take a few minutes..."
echo ""

npm install

if [ $? -ne 0 ]; then
    echo "❌ npm install failed"
    exit 1
fi

echo ""
echo "✅ Dependencies installed successfully"
echo ""

# Check TypeScript
echo "🔍 Checking TypeScript compilation..."
npm run type-check

if [ $? -ne 0 ]; then
    echo "❌ TypeScript compilation failed"
    exit 1
fi

echo ""
echo "✅ Setup complete!"
echo ""
echo "================================"
echo "Next Steps:"
echo "================================"
echo ""
echo "1. Configure your .env file:"
echo "   - Set IBKR_PAPER_ACCOUNT_ID"
echo "   - Set DATABASE_URL (MySQL)"
echo "   - Set XAI_API_KEY (Grok)"
echo ""
echo "2. Start the development server:"
echo "   npm run dev"
echo ""
echo "3. Open in browser:"
echo "   http://localhost:3000"
echo ""
echo "4. Test health endpoint:"
echo "   curl http://localhost:3000/api/health"
echo ""
echo "================================"
echo "Phase 1 Complete ✅"
echo "Ready for Phase 2: Dashboard Layout"
echo "================================"
