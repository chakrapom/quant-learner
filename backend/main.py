from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List, Any
from datetime import datetime, timedelta
import uuid
import json
import yfinance as yf
import asyncio
import time
import os

from database import get_db, init_db, User, Strategy, Backtest, Portfolio, Position, Trade, PortfolioSnapshot, Basket, BasketPosition, BasketTrade, BasketSnapshot, SavedProfile
from profiles import calculate_profile, get_level_for_xp, PROFILES, LEVELS, BADGES, XP_EVENTS
from market import run_backtest, get_current_indicators, get_lab_stats, get_chart_data, fetch_ohlcv, compute_indicators, get_news, get_spy_curve
import coach as coach_module

app = FastAPI(title="QuantLearner API")

_default_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3001",
    "http://localhost:3002",
    "http://localhost:3003",
]
_extra = os.environ.get("ALLOWED_ORIGINS", "")
_origins = _default_origins + [o.strip() for o in _extra.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Rate limiting: track last coach call per user
_last_coach_call: dict = {}

init_db()


# ─── Pydantic models ───────────────────────────────────────────────────────────

class UserCreate(BaseModel):
    user_id: Optional[str] = None


class QuizSubmit(BaseModel):
    answers: List[str]


class XPAward(BaseModel):
    event: str
    extra: Optional[dict] = None


class StrategyCreate(BaseModel):
    name: str
    buy_rules: List[dict]
    sell_rules: List[dict]
    risk_settings: dict


class BacktestRequest(BaseModel):
    user_id: str
    ticker: str
    date_range: str = "1y"
    buy_rules: List[dict]
    sell_rules: List[dict]
    stop_loss_pct: float = 5.0
    take_profit_pct: float = 10.0
    position_size_pct: float = 20.0
    strategy_id: Optional[str] = None


class PortfolioScan(BaseModel):
    ticker: str
    strategy_id: str


class TradeExecute(BaseModel):
    ticker: str
    action: str
    shares: float
    price: float
    reason: str


class SavedProfileCreate(BaseModel):
    name: str
    profile_type: str
    quiz_answers: Optional[List[str]] = None


class SavedProfileRename(BaseModel):
    name: str


class BasketCreate(BaseModel):
    user_id: str
    name: str
    strategy_id: Optional[str] = None
    initial_cash: float = 10000.0


class BasketScan(BaseModel):
    ticker: str
    strategy_id: str


class BasketTradeExecute(BaseModel):
    ticker: str
    action: str
    shares: float
    price: float
    reason: str


class CoachHintRequest(BaseModel):
    user_id: str
    indicator: str
    params: dict
    stats: dict


class CoachDebriefRequest(BaseModel):
    user_id: str
    results: dict
    strategy: dict


class CoachReviewRequest(BaseModel):
    user_id: str
    portfolio: dict
    strategy: dict


class CoachChatRequest(BaseModel):
    user_id: str
    message: str
    context: Optional[dict] = {}


# ─── Helpers ──────────────────────────────────────────────────────────────────

def award_xp_and_check(db: Session, user: User, xp_amount: int, event: str) -> dict:
    old_level = user.level
    user.xp += xp_amount
    user.last_active = datetime.utcnow()

    new_level_info = get_level_for_xp(user.xp)
    new_level = new_level_info["level"]

    leveled_up = new_level > old_level
    if leveled_up:
        user.level = new_level
        badge_key = f"level_{new_level}"
        if badge_key in BADGES:
            badges = list(user.badges or [])
            if badge_key not in badges:
                badges.append(badge_key)
                user.badges = badges

    db.commit()
    db.refresh(user)

    return {
        "xp_awarded": xp_amount,
        "total_xp": user.xp,
        "level": user.level,
        "level_name": new_level_info["name"],
        "leveled_up": leveled_up,
        "new_level": new_level if leveled_up else None,
    }


def add_badge(db: Session, user: User, badge_key: str) -> bool:
    badges = list(user.badges or [])
    if badge_key not in badges and badge_key in BADGES:
        badges.append(badge_key)
        user.badges = badges
        db.commit()
        return True
    return False


def rate_limit_coach(user_id: str) -> bool:
    now = time.time()
    last = _last_coach_call.get(user_id, 0)
    if now - last < 3:
        return False
    _last_coach_call[user_id] = now
    return True


# ─── User endpoints ────────────────────────────────────────────────────────────

@app.post("/user/create")
def create_user(body: UserCreate, db: Session = Depends(get_db)):
    user_id = body.user_id or str(uuid.uuid4())
    existing = db.query(User).filter(User.id == user_id).first()
    if existing:
        level_info = get_level_for_xp(existing.xp)
        return {
            "user_id": existing.id,
            "profile_type": existing.profile_type,
            "level": existing.level,
            "xp": existing.xp,
            "badges": existing.badges or [],
            "is_new": False,
            "level_name": level_info["name"],
        }

    user = User(
        id=user_id,
        badges=[],
        lab_completions=[],
        streak_days=0,
        level=1,
        xp=0,
    )
    db.add(user)

    # Update streak
    now = datetime.utcnow()
    if user.last_active:
        days_since = (now - user.last_active).days
        if days_since == 1:
            user.streak_days = (user.streak_days or 0) + 1
        elif days_since > 1:
            user.streak_days = 1
    user.last_active = now

    db.commit()
    db.refresh(user)
    return {
        "user_id": user.id,
        "profile_type": user.profile_type,
        "level": user.level,
        "xp": user.xp,
        "badges": user.badges or [],
        "is_new": True,
        "level_name": "Learner",
    }


@app.get("/user/{user_id}")
def get_user(user_id: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    level_info = get_level_for_xp(user.xp)
    next_level = None
    for lvl in LEVELS:
        if lvl["level"] == user.level + 1:
            next_level = lvl
            break
    return {
        "user_id": user.id,
        "profile_type": user.profile_type,
        "profile": PROFILES.get(user.profile_type) if user.profile_type else None,
        "level": user.level,
        "level_name": level_info["name"],
        "xp": user.xp,
        "xp_to_next": next_level["min_xp"] - user.xp if next_level else 0,
        "next_level_xp": next_level["min_xp"] if next_level else None,
        "badges": user.badges or [],
        "streak_days": user.streak_days or 0,
        "lab_completions": user.lab_completions or [],
        "quiz_answers": user.quiz_answers,
    }


@app.post("/user/{user_id}/quiz")
def submit_quiz(user_id: str, body: QuizSubmit, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    profile_type = calculate_profile(body.answers)
    user.profile_type = profile_type
    user.quiz_answers = body.answers

    # Award XP for quiz completion
    result = award_xp_and_check(db, user, XP_EVENTS["quiz_complete"], "quiz_complete")
    db.commit()

    profile = PROFILES[profile_type]
    return {
        "profile_type": profile_type,
        "profile": profile,
        "xp_result": result,
    }


@app.post("/user/{user_id}/xp")
def award_xp(user_id: str, body: XPAward, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    xp_amount = XP_EVENTS.get(body.event, 0)
    if body.event == "lab_first_use":
        metric = body.extra.get("metric") if body.extra else None
        lab_completions = list(user.lab_completions or [])
        if metric and metric not in lab_completions:
            lab_completions.append(metric)
            user.lab_completions = lab_completions
            # Check all-rounder badge
            if len(lab_completions) >= 5:
                add_badge(db, user, "all_rounder")
                award_xp_and_check(db, user, XP_EVENTS["lab_first_use"], body.event)
        else:
            xp_amount = 0

    result = award_xp_and_check(db, user, xp_amount, body.event)
    return result


@app.get("/user/{user_id}/dashboard")
def get_dashboard(user_id: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    level_info = get_level_for_xp(user.xp)

    # Get latest strategy
    strategy = db.query(Strategy).filter(Strategy.user_id == user_id).order_by(Strategy.updated_at.desc()).first()

    # Get latest backtest
    latest_backtest = db.query(Backtest).filter(Backtest.user_id == user_id).order_by(Backtest.run_at.desc()).first()

    # Get portfolio
    portfolio = db.query(Portfolio).filter(Portfolio.user_id == user_id).first()

    # Compute portfolio return
    portfolio_return = 0
    if portfolio:
        snapshots = db.query(PortfolioSnapshot).filter(PortfolioSnapshot.portfolio_id == portfolio.id).order_by(PortfolioSnapshot.recorded_at).all()
        if snapshots:
            portfolio_return = (snapshots[-1].total_value - 10000) / 10000 * 100

    # S&P 500 today
    sp500_change = 0
    sp500_label = "Market data unavailable"
    try:
        spy = yf.Ticker("SPY")
        info = spy.fast_info
        sp500_change = round(getattr(info, 'percent_change', 0) * 100, 2)
        sp500_label = f"S&P 500 {'↑' if sp500_change >= 0 else '↓'} {abs(sp500_change):.2f}% today"
    except Exception:
        pass

    # Determine next action
    next_action = None
    if not user.profile_type:
        next_action = {"label": "Take the Trader Profile Quiz", "href": "/quiz", "cta": "Start Quiz"}
    elif not strategy:
        next_action = {"label": "Build your first Edge strategy", "href": "/edge", "cta": "Build My Edge"}
    elif not latest_backtest:
        next_action = {"label": "Backtest your Edge against real data", "href": "/backtest", "cta": "Run Backtest"}
    elif not portfolio:
        next_action = {"label": "Start paper trading with your Edge", "href": "/portfolio", "cta": "Start Trading"}
    else:
        next_action = {"label": "Review your paper portfolio", "href": "/portfolio", "cta": "View Portfolio"}

    next_level = None
    for lvl in LEVELS:
        if lvl["level"] == user.level + 1:
            next_level = lvl
            break

    return {
        "user_id": user.id,
        "profile_type": user.profile_type,
        "profile": PROFILES.get(user.profile_type) if user.profile_type else None,
        "level": user.level,
        "level_name": level_info["name"],
        "xp": user.xp,
        "xp_to_next": (next_level["min_xp"] - user.xp) if next_level else 0,
        "next_level_xp": next_level["min_xp"] if next_level else None,
        "streak_days": user.streak_days or 0,
        "badges": user.badges or [],
        "lab_completions": user.lab_completions or [],
        "edge_win_rate": latest_backtest.results.get("win_rate") if latest_backtest else None,
        "portfolio_return": round(portfolio_return, 2),
        "next_action": next_action,
        "sp500_change": sp500_change,
        "sp500_label": sp500_label,
        "has_strategy": strategy is not None,
        "has_backtest": latest_backtest is not None,
        "has_portfolio": portfolio is not None,
    }


# ─── Strategy endpoints ────────────────────────────────────────────────────────

@app.post("/strategy")
def create_strategy(user_id: str, body: StrategyCreate, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    strategy = Strategy(
        id=str(uuid.uuid4()),
        user_id=user_id,
        name=body.name,
        buy_rules=body.buy_rules,
        sell_rules=body.sell_rules,
        risk_settings=body.risk_settings,
    )
    db.add(strategy)

    # Check if first strategy
    existing_count = db.query(Strategy).filter(Strategy.user_id == user_id).count()
    xp_result = None
    if existing_count == 0:
        add_badge(db, user, "edge_forged")
        xp_result = award_xp_and_check(db, user, XP_EVENTS["edge_first_save"], "edge_first_save")

    db.commit()
    db.refresh(strategy)

    return {
        "strategy_id": strategy.id,
        "name": strategy.name,
        "xp_result": xp_result,
    }


@app.get("/strategy/{user_id}")
def get_strategies(user_id: str, db: Session = Depends(get_db)):
    strategies = db.query(Strategy).filter(Strategy.user_id == user_id).order_by(Strategy.updated_at.desc()).all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "buy_rules": s.buy_rules,
            "sell_rules": s.sell_rules,
            "risk_settings": s.risk_settings,
            "created_at": s.created_at.isoformat(),
            "updated_at": s.updated_at.isoformat(),
        }
        for s in strategies
    ]


@app.put("/strategy/{strategy_id}")
def update_strategy(strategy_id: str, body: StrategyCreate, db: Session = Depends(get_db)):
    strategy = db.query(Strategy).filter(Strategy.id == strategy_id).first()
    if not strategy:
        raise HTTPException(status_code=404, detail="Strategy not found")
    strategy.name = body.name
    strategy.buy_rules = body.buy_rules
    strategy.sell_rules = body.sell_rules
    strategy.risk_settings = body.risk_settings
    strategy.updated_at = datetime.utcnow()
    db.commit()
    return {"success": True}


# ─── Saved profiles endpoints ─────────────────────────────────────────────────

@app.get("/user/{user_id}/saved-profiles")
def get_saved_profiles(user_id: str, db: Session = Depends(get_db)):
    profiles = db.query(SavedProfile).filter(SavedProfile.user_id == user_id).order_by(SavedProfile.created_at).all()
    user = db.query(User).filter(User.id == user_id).first()
    active_id = user.active_saved_profile_id if user else None
    return [
        {
            "id": p.id,
            "name": p.name,
            "profile_type": p.profile_type,
            "quiz_answers": p.quiz_answers,
            "created_at": p.created_at.isoformat(),
            "is_active": p.id == active_id,
        }
        for p in profiles
    ]


@app.post("/user/{user_id}/saved-profiles")
def create_saved_profile(user_id: str, body: SavedProfileCreate, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    profile = SavedProfile(
        id=str(uuid.uuid4()),
        user_id=user_id,
        name=body.name,
        profile_type=body.profile_type,
        quiz_answers=body.quiz_answers,
    )
    db.add(profile)
    # Auto-activate if first saved profile
    if not user.active_saved_profile_id:
        user.active_saved_profile_id = profile.id
        user.profile_type = body.profile_type
    db.commit()
    db.refresh(profile)
    return {"id": profile.id, "name": profile.name, "profile_type": profile.profile_type}


@app.put("/user/{user_id}/saved-profiles/{profile_id}/activate")
def activate_saved_profile(user_id: str, profile_id: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    profile = db.query(SavedProfile).filter(SavedProfile.id == profile_id, SavedProfile.user_id == user_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    user.active_saved_profile_id = profile_id
    user.profile_type = profile.profile_type
    db.commit()
    return {"success": True, "profile_type": profile.profile_type}


@app.put("/user/{user_id}/saved-profiles/{profile_id}")
def rename_saved_profile(user_id: str, profile_id: str, body: SavedProfileRename, db: Session = Depends(get_db)):
    profile = db.query(SavedProfile).filter(SavedProfile.id == profile_id, SavedProfile.user_id == user_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    profile.name = body.name
    db.commit()
    return {"success": True}


@app.delete("/user/{user_id}/saved-profiles/{profile_id}")
def delete_saved_profile(user_id: str, profile_id: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    profile = db.query(SavedProfile).filter(SavedProfile.id == profile_id, SavedProfile.user_id == user_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    if user and user.active_saved_profile_id == profile_id:
        # Activate another profile if available
        other = db.query(SavedProfile).filter(SavedProfile.user_id == user_id, SavedProfile.id != profile_id).first()
        user.active_saved_profile_id = other.id if other else None
        user.profile_type = other.profile_type if other else None
    db.delete(profile)
    db.commit()
    return {"success": True}


# ─── Market endpoints ──────────────────────────────────────────────────────────

@app.get("/market/quote/{ticker}")
def get_quote(ticker: str):
    try:
        stock = yf.Ticker(ticker)
        info = stock.fast_info
        hist = stock.history(period="2d")
        if len(hist) < 2:
            hist = stock.history(period="5d")

        current = float(hist["Close"].iloc[-1]) if len(hist) > 0 else 0
        prev_close = float(hist["Close"].iloc[-2]) if len(hist) > 1 else current
        change = current - prev_close
        change_pct = (change / prev_close * 100) if prev_close else 0

        return {
            "ticker": ticker.upper(),
            "price": round(current, 2),
            "change": round(change, 2),
            "change_pct": round(change_pct, 2),
            "volume": int(hist["Volume"].iloc[-1]) if len(hist) > 0 else 0,
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/market/chart/{ticker}")
def get_chart(ticker: str, period: str = "1y", rsi_period: int = 14, bb_period: int = 20, bb_std: float = 2.0, short_ma: int = 10, long_ma: int = 50, macd_fast: int = 12, macd_slow: int = 26, macd_signal: int = 9):
    params = {
        "rsi_period": rsi_period,
        "bb_period": bb_period,
        "bb_std": bb_std,
        "short_ma": short_ma,
        "long_ma": long_ma,
        "macd_fast": macd_fast,
        "macd_slow": macd_slow,
        "macd_signal": macd_signal,
    }
    return get_chart_data(ticker, params)


@app.post("/market/lab-stats")
def get_lab_stats_endpoint(body: dict):
    ticker = body.get("ticker", "AAPL")
    indicator = body.get("indicator", "rsi")
    params = body.get("params", {})
    return get_lab_stats(ticker, indicator, params)


@app.get("/market/news/{ticker}")
def get_ticker_news(ticker: str, limit: int = 8):
    return {"news": get_news(ticker.upper(), limit=limit)}


# ─── Backtest endpoint ─────────────────────────────────────────────────────────

@app.post("/backtest")
def run_backtest_endpoint(body: BacktestRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == body.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if not body.buy_rules:
        raise HTTPException(status_code=400, detail="At least one buy rule is required")

    results = run_backtest(
        ticker=body.ticker,
        buy_rules=body.buy_rules,
        sell_rules=body.sell_rules,
        stop_loss_pct=body.stop_loss_pct,
        take_profit_pct=body.take_profit_pct,
        position_size_pct=body.position_size_pct,
        date_range=body.date_range,
    )

    if "error" in results:
        raise HTTPException(status_code=400, detail=results["error"])

    backtest = Backtest(
        id=str(uuid.uuid4()),
        user_id=body.user_id,
        strategy_id=body.strategy_id,
        ticker=body.ticker,
        date_range=body.date_range,
        results=results,
    )
    db.add(backtest)

    # XP logic
    existing_backtests = db.query(Backtest).filter(Backtest.user_id == body.user_id).count()
    xp_result = None

    if existing_backtests == 0:
        add_badge(db, user, "time_traveler")
        xp_result = award_xp_and_check(db, user, XP_EVENTS["first_backtest"], "first_backtest")
    else:
        xp_result = award_xp_and_check(db, user, XP_EVENTS["iterate_backtest"], "iterate_backtest")

    # Optimizer badge
    if body.strategy_id:
        same_edge_backtests = db.query(Backtest).filter(
            Backtest.user_id == body.user_id,
            Backtest.strategy_id == body.strategy_id,
        ).count()
        if same_edge_backtests >= 2:
            add_badge(db, user, "optimizer")

    # Market beater badge
    if results.get("total_return", 0) > results.get("vs_sp500", 0):
        new_badge = add_badge(db, user, "market_beater")
        if new_badge:
            extra_xp = award_xp_and_check(db, user, XP_EVENTS["edge_beats_sp500"], "edge_beats_sp500")
            if xp_result:
                xp_result["xp_awarded"] += extra_xp["xp_awarded"]
                xp_result["total_xp"] = extra_xp["total_xp"]
                xp_result["leveled_up"] = xp_result["leveled_up"] or extra_xp["leveled_up"]

    db.commit()

    return {
        "backtest_id": backtest.id,
        "results": results,
        "xp_result": xp_result,
    }


# ─── Portfolio endpoints ───────────────────────────────────────────────────────

def get_or_create_portfolio(user_id: str, db: Session) -> Portfolio:
    portfolio = db.query(Portfolio).filter(Portfolio.user_id == user_id).first()
    if not portfolio:
        portfolio = Portfolio(id=str(uuid.uuid4()), user_id=user_id, cash=10000.0)
        db.add(portfolio)
        db.commit()
        db.refresh(portfolio)
    return portfolio


@app.post("/portfolio/scan")
def scan_portfolio(user_id: str, body: PortfolioScan, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    strategy = db.query(Strategy).filter(Strategy.id == body.strategy_id).first()
    if not strategy:
        raise HTTPException(status_code=404, detail="Strategy not found")

    indicators = get_current_indicators(body.ticker, {
        "buy_rules": strategy.buy_rules,
        "sell_rules": strategy.sell_rules,
    })

    from market import evaluate_buy_rules, evaluate_sell_rules
    import pandas as pd

    buy_signal = evaluate_buy_rules(indicators, None, strategy.buy_rules, strategy.risk_settings or {})

    position = db.query(Position).filter(
        Position.portfolio_id == db.query(Portfolio.id).filter(Portfolio.user_id == user_id).scalar_subquery(),
        Position.ticker == body.ticker
    ).first()

    sell_signal = False
    sell_reason = ""
    if position:
        sell_signal, sell_reason = evaluate_sell_rules(indicators, None, strategy.sell_rules, position.avg_cost)

    reasons = []
    if indicators.get("rsi") is not None:
        reasons.append(f"RSI is at {indicators['rsi']:.1f}")
    if indicators.get("bb_lower") is not None:
        if indicators["close"] <= indicators["bb_lower"]:
            reasons.append("price is touching the lower Bollinger Band")
        elif indicators["close"] >= indicators.get("bb_upper", float("inf")):
            reasons.append("price is touching the upper Bollinger Band")

    recommendation = "HOLD"
    if buy_signal and not position:
        recommendation = "BUY"
    elif sell_signal and position:
        recommendation = "SELL"

    reason_text = ". ".join(reasons) if reasons else "No strong signals at current levels"

    return {
        "ticker": body.ticker.upper(),
        "recommendation": recommendation,
        "reason": f"{reason_text}. Your Strategy says {recommendation}.",
        "indicators": indicators,
        "has_position": position is not None,
    }


@app.post("/portfolio/trade")
def execute_trade(user_id: str, body: TradeExecute, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    portfolio = get_or_create_portfolio(user_id, db)

    pnl = 0
    if body.action == "BUY":
        cost = body.shares * body.price
        if cost > portfolio.cash:
            raise HTTPException(status_code=400, detail="Insufficient cash")
        portfolio.cash -= cost

        position = db.query(Position).filter(
            Position.portfolio_id == portfolio.id,
            Position.ticker == body.ticker,
        ).first()

        if position:
            total_cost = position.avg_cost * position.shares + body.price * body.shares
            position.shares += body.shares
            position.avg_cost = total_cost / position.shares
        else:
            position = Position(
                id=str(uuid.uuid4()),
                portfolio_id=portfolio.id,
                ticker=body.ticker,
                shares=body.shares,
                avg_cost=body.price,
                current_price=body.price,
            )
            db.add(position)

    elif body.action == "SELL":
        position = db.query(Position).filter(
            Position.portfolio_id == portfolio.id,
            Position.ticker == body.ticker,
        ).first()
        if not position or position.shares < body.shares:
            raise HTTPException(status_code=400, detail="Insufficient shares")

        pnl = (body.price - position.avg_cost) * body.shares
        portfolio.cash += body.shares * body.price
        position.shares -= body.shares
        if position.shares <= 0:
            db.delete(position)

    trade = Trade(
        id=str(uuid.uuid4()),
        portfolio_id=portfolio.id,
        ticker=body.ticker,
        action=body.action,
        shares=body.shares,
        price=body.price,
        pnl=pnl,
        reason=body.reason,
    )
    db.add(trade)

    # XP + badges
    xp_result = award_xp_and_check(db, user, XP_EVENTS["paper_trade"], "paper_trade")

    # Check if first trade
    trade_count = db.query(Trade).filter(Trade.portfolio_id == portfolio.id).count()
    if trade_count == 1:
        add_badge(db, user, "goes_live")
        extra = award_xp_and_check(db, user, XP_EVENTS["portfolio_unlock"], "portfolio_unlock")
        xp_result["xp_awarded"] += extra["xp_awarded"]

    # Snapshot
    positions = db.query(Position).filter(Position.portfolio_id == portfolio.id).all()
    positions_value = sum(p.shares * (p.current_price or p.avg_cost) for p in positions)
    snapshot = PortfolioSnapshot(
        id=str(uuid.uuid4()),
        portfolio_id=portfolio.id,
        total_value=portfolio.cash + positions_value,
        cash=portfolio.cash,
        positions_value=positions_value,
    )
    db.add(snapshot)
    db.commit()

    return {"success": True, "pnl": pnl, "xp_result": xp_result}


@app.get("/portfolio/{user_id}")
def get_portfolio(user_id: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    portfolio = db.query(Portfolio).filter(Portfolio.user_id == user_id).first()
    if not portfolio:
        return {
            "exists": False,
            "cash": 10000.0,
            "positions": [],
            "trades": [],
            "equity_curve": [],
            "total_value": 10000.0,
            "total_return_pct": 0,
        }

    positions = db.query(Position).filter(Position.portfolio_id == portfolio.id).all()

    # Update current prices
    positions_data = []
    positions_value = 0
    for p in positions:
        try:
            stock = yf.Ticker(p.ticker)
            hist = stock.history(period="2d")
            current_price = float(hist["Close"].iloc[-1]) if len(hist) > 0 else p.avg_cost
            p.current_price = current_price
        except Exception:
            current_price = p.current_price or p.avg_cost

        pnl = (current_price - p.avg_cost) * p.shares
        pnl_pct = (current_price - p.avg_cost) / p.avg_cost * 100

        positions_data.append({
            "ticker": p.ticker,
            "shares": round(p.shares, 4),
            "avg_cost": round(p.avg_cost, 2),
            "current_price": round(current_price, 2),
            "pnl": round(pnl, 2),
            "pnl_pct": round(pnl_pct, 2),
            "value": round(current_price * p.shares, 2),
        })
        positions_value += current_price * p.shares

    db.commit()

    total_value = portfolio.cash + positions_value
    total_return_pct = (total_value - 10000) / 10000 * 100

    # Recent trades
    recent_trades = db.query(Trade).filter(Trade.portfolio_id == portfolio.id).order_by(Trade.executed_at.desc()).limit(50).all()
    trades_data = [
        {
            "ticker": t.ticker,
            "action": t.action,
            "shares": round(t.shares, 4),
            "price": round(t.price, 2),
            "pnl": round(t.pnl or 0, 2),
            "reason": t.reason,
            "executed_at": t.executed_at.isoformat(),
        }
        for t in recent_trades
    ]

    # Equity curve
    snapshots = db.query(PortfolioSnapshot).filter(PortfolioSnapshot.portfolio_id == portfolio.id).order_by(PortfolioSnapshot.recorded_at).all()
    equity_curve = [
        {"date": s.recorded_at.strftime("%Y-%m-%d"), "value": round(s.total_value, 2)}
        for s in snapshots
    ]

    spy_curve = []
    if len(equity_curve) >= 2:
        spy_curve = get_spy_curve(equity_curve[0]["date"], equity_curve[-1]["date"])

    return {
        "exists": True,
        "cash": round(portfolio.cash, 2),
        "positions": positions_data,
        "trades": trades_data,
        "equity_curve": equity_curve,
        "spy_curve": spy_curve,
        "total_value": round(total_value, 2),
        "total_return_pct": round(total_return_pct, 2),
        "positions_value": round(positions_value, 2),
    }


# ─── Basket endpoints ──────────────────────────────────────────────────────────

def _basket_to_dict(basket: Basket, db: Session) -> dict:
    positions = db.query(BasketPosition).filter(BasketPosition.basket_id == basket.id).all()
    positions_data = []
    positions_value = 0
    for p in positions:
        try:
            stock = yf.Ticker(p.ticker)
            hist = stock.history(period="2d")
            current_price = float(hist["Close"].iloc[-1]) if len(hist) > 0 else p.avg_cost
            p.current_price = current_price
        except Exception:
            current_price = p.current_price or p.avg_cost
        pnl = (current_price - p.avg_cost) * p.shares
        pnl_pct = (current_price - p.avg_cost) / p.avg_cost * 100
        positions_data.append({
            "ticker": p.ticker,
            "shares": round(p.shares, 4),
            "avg_cost": round(p.avg_cost, 2),
            "current_price": round(current_price, 2),
            "pnl": round(pnl, 2),
            "pnl_pct": round(pnl_pct, 2),
            "value": round(current_price * p.shares, 2),
        })
        positions_value += current_price * p.shares
    db.commit()

    total_value = basket.cash + positions_value
    total_return_pct = (total_value - 10000) / 10000 * 100

    recent_trades = db.query(BasketTrade).filter(BasketTrade.basket_id == basket.id).order_by(BasketTrade.executed_at.desc()).limit(50).all()
    trades_data = [
        {"ticker": t.ticker, "action": t.action, "shares": round(t.shares, 4), "price": round(t.price, 2),
         "pnl": round(t.pnl or 0, 2), "reason": t.reason, "executed_at": t.executed_at.isoformat()}
        for t in recent_trades
    ]

    snapshots = db.query(BasketSnapshot).filter(BasketSnapshot.basket_id == basket.id).order_by(BasketSnapshot.recorded_at).all()
    equity_curve = [{"date": s.recorded_at.strftime("%Y-%m-%d"), "value": round(s.total_value, 2)} for s in snapshots]

    spy_curve = []
    if len(equity_curve) >= 2:
        spy_curve = get_spy_curve(equity_curve[0]["date"], equity_curve[-1]["date"])

    return {
        "id": basket.id,
        "name": basket.name,
        "strategy_id": basket.strategy_id,
        "strategy_name": basket.strategy.name if basket.strategy else None,
        "cash": round(basket.cash, 2),
        "positions": positions_data,
        "trades": trades_data,
        "equity_curve": equity_curve,
        "spy_curve": spy_curve,
        "total_value": round(total_value, 2),
        "total_return_pct": round(total_return_pct, 2),
        "positions_value": round(positions_value, 2),
        "created_at": basket.created_at.isoformat(),
    }


@app.post("/basket")
def create_basket(body: BasketCreate, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == body.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if body.strategy_id:
        strategy = db.query(Strategy).filter(Strategy.id == body.strategy_id).first()
        if not strategy:
            raise HTTPException(status_code=404, detail="Strategy not found")
    basket = Basket(
        id=str(uuid.uuid4()),
        user_id=body.user_id,
        name=body.name,
        strategy_id=body.strategy_id,
        cash=body.initial_cash,
    )
    db.add(basket)
    db.commit()
    db.refresh(basket)
    return {"basket_id": basket.id, "name": basket.name}


@app.get("/baskets/{user_id}")
def get_baskets(user_id: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    baskets = db.query(Basket).filter(Basket.user_id == user_id).order_by(Basket.created_at).all()
    return [_basket_to_dict(b, db) for b in baskets]


@app.delete("/basket/{basket_id}")
def delete_basket(basket_id: str, db: Session = Depends(get_db)):
    basket = db.query(Basket).filter(Basket.id == basket_id).first()
    if not basket:
        raise HTTPException(status_code=404, detail="Basket not found")
    db.delete(basket)
    db.commit()
    return {"success": True}


@app.post("/basket/{basket_id}/scan")
def scan_basket(basket_id: str, user_id: str, body: BasketScan, db: Session = Depends(get_db)):
    basket = db.query(Basket).filter(Basket.id == basket_id, Basket.user_id == user_id).first()
    if not basket:
        raise HTTPException(status_code=404, detail="Basket not found")
    strategy = db.query(Strategy).filter(Strategy.id == body.strategy_id).first()
    if not strategy:
        raise HTTPException(status_code=404, detail="Strategy not found")

    indicators = get_current_indicators(body.ticker, {"buy_rules": strategy.buy_rules, "sell_rules": strategy.sell_rules})
    from market import evaluate_buy_rules, evaluate_sell_rules
    buy_signal = evaluate_buy_rules(indicators, None, strategy.buy_rules, strategy.risk_settings or {})
    position = db.query(BasketPosition).filter(BasketPosition.basket_id == basket_id, BasketPosition.ticker == body.ticker).first()
    sell_signal, sell_reason = (False, "")
    if position:
        sell_signal, sell_reason = evaluate_sell_rules(indicators, None, strategy.sell_rules, position.avg_cost)

    recommendation = "HOLD"
    if buy_signal and not position:
        recommendation = "BUY"
    elif sell_signal and position:
        recommendation = "SELL"

    return {
        "ticker": body.ticker.upper(),
        "recommendation": recommendation,
        "reason": sell_reason if sell_signal else ("Buy conditions met by your Strategy" if buy_signal else "No strong signal"),
        "indicators": indicators,
        "has_position": position is not None,
    }


@app.post("/basket/{basket_id}/trade")
def basket_trade(basket_id: str, user_id: str, body: BasketTradeExecute, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    basket = db.query(Basket).filter(Basket.id == basket_id, Basket.user_id == user_id).first()
    if not basket:
        raise HTTPException(status_code=404, detail="Basket not found")

    pnl = 0
    if body.action == "BUY":
        cost = body.shares * body.price
        if cost > basket.cash:
            raise HTTPException(status_code=400, detail="Insufficient cash in basket")
        basket.cash -= cost
        position = db.query(BasketPosition).filter(BasketPosition.basket_id == basket_id, BasketPosition.ticker == body.ticker).first()
        if position:
            total_cost = position.avg_cost * position.shares + body.price * body.shares
            position.shares += body.shares
            position.avg_cost = total_cost / position.shares
        else:
            db.add(BasketPosition(id=str(uuid.uuid4()), basket_id=basket_id, ticker=body.ticker,
                                   shares=body.shares, avg_cost=body.price, current_price=body.price))
    elif body.action == "SELL":
        position = db.query(BasketPosition).filter(BasketPosition.basket_id == basket_id, BasketPosition.ticker == body.ticker).first()
        if not position or position.shares < body.shares:
            raise HTTPException(status_code=400, detail="Insufficient shares")
        pnl = (body.price - position.avg_cost) * body.shares
        basket.cash += body.shares * body.price
        position.shares -= body.shares
        if position.shares <= 0:
            db.delete(position)

    db.add(BasketTrade(id=str(uuid.uuid4()), basket_id=basket_id, ticker=body.ticker,
                        action=body.action, shares=body.shares, price=body.price, pnl=pnl, reason=body.reason))

    positions = db.query(BasketPosition).filter(BasketPosition.basket_id == basket_id).all()
    positions_value = sum(p.shares * (p.current_price or p.avg_cost) for p in positions)
    db.add(BasketSnapshot(id=str(uuid.uuid4()), basket_id=basket_id,
                           total_value=basket.cash + positions_value, cash=basket.cash, positions_value=positions_value))

    xp_result = award_xp_and_check(db, user, XP_EVENTS.get("paper_trade", 10), "paper_trade")
    db.commit()
    return {"success": True, "pnl": pnl, "xp_result": xp_result}


# ─── Coach endpoints (streaming) ───────────────────────────────────────────────

@app.post("/coach/hint")
async def coach_hint(body: CoachHintRequest, db: Session = Depends(get_db)):
    if not rate_limit_coach(body.user_id):
        return StreamingResponse(iter(["Please wait a moment before requesting another insight."]), media_type="text/plain")

    user = db.query(User).filter(User.id == body.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    profile_type = user.profile_type or "architect"

    async def generate():
        async for chunk in coach_module.stream_lab_hint(profile_type, user.level, body.indicator, body.params, body.stats):
            yield chunk

    return StreamingResponse(generate(), media_type="text/plain")


@app.post("/coach/edge-assessment")
async def coach_edge_assessment(body: dict, db: Session = Depends(get_db)):
    user_id = body.get("user_id")
    if not rate_limit_coach(user_id):
        return StreamingResponse(iter(["Please wait a moment..."]), media_type="text/plain")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    profile_type = user.profile_type or "architect"

    async def generate():
        async for chunk in coach_module.stream_edge_assessment(profile_type, user.level, body.get("strategy", {})):
            yield chunk

    return StreamingResponse(generate(), media_type="text/plain")


@app.post("/coach/debrief")
async def coach_debrief(body: CoachDebriefRequest, db: Session = Depends(get_db)):
    if not rate_limit_coach(body.user_id):
        return StreamingResponse(iter(["Please wait a moment..."]), media_type="text/plain")

    user = db.query(User).filter(User.id == body.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    profile_type = user.profile_type or "architect"

    async def generate():
        async for chunk in coach_module.stream_backtest_debrief(profile_type, user.level, body.results, body.strategy):
            yield chunk

    return StreamingResponse(generate(), media_type="text/plain")


@app.post("/coach/review")
async def coach_review(body: CoachReviewRequest, db: Session = Depends(get_db)):
    if not rate_limit_coach(body.user_id):
        return StreamingResponse(iter(["Please wait a moment..."]), media_type="text/plain")

    user = db.query(User).filter(User.id == body.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    profile_type = user.profile_type or "architect"

    async def generate():
        async for chunk in coach_module.stream_portfolio_review(profile_type, user.level, body.portfolio, body.strategy):
            yield chunk

    return StreamingResponse(generate(), media_type="text/plain")


@app.post("/coach/chat")
async def coach_chat(body: CoachChatRequest, db: Session = Depends(get_db)):
    if not rate_limit_coach(body.user_id):
        return StreamingResponse(iter(["Please wait a moment..."]), media_type="text/plain")

    user = db.query(User).filter(User.id == body.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    profile_type = user.profile_type or "architect"

    async def generate():
        async for chunk in coach_module.stream_chat(profile_type, user.level, body.message, body.context or {}):
            yield chunk

    return StreamingResponse(generate(), media_type="text/plain")


@app.get("/health")
def health():
    return {"status": "ok"}
