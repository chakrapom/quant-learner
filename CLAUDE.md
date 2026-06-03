# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
cp .env.example .env  # add ANTHROPIC_API_KEY
uvicorn main:app --reload
```
Runs at `http://localhost:8000`. The SQLite database (`quantlearner.db`) is created automatically on first run via `init_db()`.

### Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev    # dev server at http://localhost:3000
npm run build  # production build
npm run lint   # ESLint
```

No test suite exists for either service.

## Architecture

### Two-service setup
- **backend/** — FastAPI app with a single `main.py` entry point; `uvicorn main:app`
- **frontend/** — Next.js 14 App Router; all pages are in `frontend/app/`

### User identity
No auth. A UUID is generated on first visit and stored in `localStorage` as `ql_user_id` (see `frontend/lib/user.ts`). Every API call that needs the user passes `user_id` explicitly — either as a query param (`?user_id=…`) or in the JSON body.

### Data flow
`frontend/lib/api.ts` contains all fetch wrappers. `apiFetch` handles JSON endpoints; `apiStream` + `readStream` handle the coach's streaming text responses. All coach endpoints (`/coach/*`) return `StreamingResponse` in plain text and are consumed with the Web Streams API.

### Backend modules
| File | Responsibility |
|------|---------------|
| `main.py` | All FastAPI routes, Pydantic models, XP/badge logic |
| `database.py` | SQLAlchemy models: User, Strategy, Backtest, Portfolio, Position, Trade, PortfolioSnapshot |
| `profiles.py` | PROFILES dict, LEVELS, BADGES, XP_EVENTS, `calculate_profile()` scoring |
| `market.py` | `fetch_ohlcv`, `compute_indicators`, `evaluate_buy_rules`/`evaluate_sell_rules`, `run_backtest`, `get_lab_stats` |
| `indicators.py` | Pure pandas/numpy implementations of RSI, SMA, EMA, Bollinger Bands, MACD |
| `coach.py` | All streaming AI coach functions using `anthropic.AsyncAnthropic`; model is `claude-haiku-4-5-20251001` |

### Indicators
All indicators are custom pandas/numpy implementations in `indicators.py` — **do not use pandas-ta**, it is not available. `market.py` imports from `indicators.py` directly.

### Strategy rules schema
Buy/sell rules are stored as JSON arrays of objects: `{ "type": "rsi_below", "params": { "threshold": 30 } }`. Supported rule types are evaluated in `evaluate_buy_rules` and `evaluate_sell_rules` in `market.py`. Multiple rules default to AND logic.

### Gamification
XP events and amounts are defined in `XP_EVENTS` in `profiles.py`. Badge award logic lives in `main.py` (`add_badge`). Level progression gating (which indicators unlock at which level) is enforced on the frontend in the Lab page.

### Coach rate limiting
An in-memory dict `_last_coach_call` in `main.py` enforces a 3-second cooldown per user per coach endpoint. This resets on server restart.

### Key gotchas
- `yfinance` must be `>= 1.4.1` — older versions have breaking API changes for `.fast_info` and `.history()`.
- The frontend duplicates the level/XP thresholds from `profiles.py` inside `frontend/lib/user.ts` (`getLevelProgress`). If you change levels, update both.
