# QuantLearner

**Learn the game. Build your edge.**

A gamified trading strategy coach that assesses your personality, teaches you to build your own strategy using real market metrics, and guides you toward managing a paper trading portfolio.

## What It Is

Users go through a three-stage journey:

1. **ASSESS** — 7-question personality quiz assigns you one of four Trader Profiles: The Guardian, The Architect, The Hunter, or The Quant
2. **BUILD** — Interactive Lab playgrounds teach RSI, Bollinger Bands, MACD, Moving Average Crossover, and Volume Spike. Then build your own rule-based strategy (your "Edge") in the Edge Builder
3. **TRADE** — Backtest your Edge against real historical data, then run a paper portfolio with $10,000 virtual cash

An AI coach (Claude Sonnet) is present throughout, adapting tone and advice to your profile.

## Tech Stack

- **Backend**: FastAPI + SQLite via SQLAlchemy
- **Frontend**: Next.js 14 + Tailwind CSS + Recharts
- **AI**: Anthropic Claude API (`claude-sonnet-4-20250514`)
- **Market Data**: yfinance (free, no key needed)
- **Indicators**: Custom pandas/numpy implementations (RSI, BB, MACD, MA, Volume)

## Setup

### Backend

```bash
cd backend
pip install -r requirements.txt
cp .env.example .env
# Edit .env and add your ANTHROPIC_API_KEY
uvicorn main:app --reload
```

Backend runs at: http://localhost:8000

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at: http://localhost:3000

## Environment Variables

**backend/.env**:
```
ANTHROPIC_API_KEY=your_key_here
DATABASE_URL=sqlite:///./quantlearner.db
```

**frontend/.env.local** (auto-created):
```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

## Pages

| Route | Description |
|-------|-------------|
| `/` | Landing page (new) or Dashboard (returning) |
| `/quiz` | 7-question trader profile assessment |
| `/profile-reveal` | Full-screen profile reveal with XP award |
| `/lab` | Interactive metric playgrounds |
| `/edge` | Edge (strategy) builder |
| `/backtest` | Backtest engine + results |
| `/portfolio` | Paper portfolio + trade execution |
| `/profile` | User profile, XP, level, badge shelf |

## Gamification

- **XP** earned for every action: quiz (+100), lab (+25), saving Edge (+150), backtesting (+100+), paper trades (+10)
- **Levels** 1–5: Learner → Analyst → Strategist → Portfolio Manager → Quant
- **Badges**: First Signal, Edge Forged, Time Traveler, Optimizer, Market Beater, Goes Live, and more
- **Unlocks**: MACD/MA at Level 2, Volume Spike at Level 3, advanced tools at Level 4+

## API Endpoints

```
POST /user/create           Create user (returns user_id)
GET  /user/{id}             Profile, XP, level, badges
POST /user/{id}/quiz        Submit quiz answers
POST /user/{id}/xp          Award XP for an event
GET  /user/{id}/dashboard   Full dashboard data

GET  /market/quote/{ticker} Current price + change
GET  /market/chart/{ticker} OHLCV + all indicators
POST /market/lab-stats      Backtested signal stats for Lab

POST /strategy              Save Edge
GET  /strategy/{user_id}    List saved Edges
PUT  /strategy/{id}         Update Edge

POST /backtest              Run backtest, returns full results

POST /portfolio/scan        Evaluate Edge against current data → BUY/SELL/HOLD
POST /portfolio/trade       Execute paper trade
GET  /portfolio/{user_id}   Full portfolio state

POST /coach/hint            Streamed Lab indicator hint
POST /coach/edge-assessment Streamed Edge assessment
POST /coach/debrief         Streamed post-backtest debrief
POST /coach/review          Streamed portfolio review
POST /coach/chat            Streamed free chat
```
