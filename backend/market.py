import yfinance as yf
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from typing import Optional
from indicators import rsi as calc_rsi, sma, ema, bbands, macd as calc_macd, atr as calc_atr, stoch as calc_stoch, williams_r as calc_williams_r, obv as calc_obv


def fetch_ohlcv(ticker: str, period: str = "1y") -> pd.DataFrame:
    stock = yf.Ticker(ticker)
    df = stock.history(period=period)
    df.index = pd.to_datetime(df.index)
    df = df[["Open", "High", "Low", "Close", "Volume"]].copy()
    df.columns = ["open", "high", "low", "close", "volume"]
    df = df.dropna()
    return df


def compute_indicators(df: pd.DataFrame, rules: dict) -> pd.DataFrame:
    df = df.copy()

    rsi_period = rules.get("rsi_period", 14)
    df["rsi"] = calc_rsi(df["close"], length=rsi_period)

    bb_period = rules.get("bb_period", 20)
    bb_std = rules.get("bb_std", 2.0)
    bb_upper, bb_mid, bb_lower = bbands(df["close"], length=bb_period, std=float(bb_std))
    df["bb_upper"] = bb_upper
    df["bb_mid"] = bb_mid
    df["bb_lower"] = bb_lower

    macd_fast = rules.get("macd_fast", 12)
    macd_slow = rules.get("macd_slow", 26)
    macd_signal = rules.get("macd_signal", 9)
    macd_line, signal_line, histogram = calc_macd(df["close"], fast=macd_fast, slow=macd_slow, signal=macd_signal)
    df["macd"] = macd_line
    df["macd_signal"] = signal_line
    df["macd_hist"] = histogram

    short_ma = rules.get("short_ma", 10)
    long_ma = rules.get("long_ma", 50)
    df["ma_short"] = sma(df["close"], length=short_ma)
    df["ma_long"] = sma(df["close"], length=long_ma)

    df["volume_ma20"] = sma(df["volume"].astype(float), length=20)

    atr_period = rules.get("atr_period", 14)
    df["atr"] = calc_atr(df["high"], df["low"], df["close"], length=atr_period)

    stoch_k = rules.get("stoch_k", 14)
    stoch_d = rules.get("stoch_d", 3)
    k_line, d_line = calc_stoch(df["high"], df["low"], df["close"], k=stoch_k, d=stoch_d)
    df["stoch_k"] = k_line
    df["stoch_d"] = d_line

    wr_period = rules.get("wr_period", 14)
    df["williams_r"] = calc_williams_r(df["high"], df["low"], df["close"], length=wr_period)

    df["obv"] = calc_obv(df["close"], df["volume"].astype(float))
    df["obv_sma"] = sma(df["obv"], length=20)

    return df


def evaluate_buy_rules(row, prev_row, buy_rules: list, risk_settings: dict) -> bool:
    conditions = []
    logic = "AND"

    for rule in buy_rules:
        rule_type = rule.get("type")
        params = rule.get("params", {})
        met = False

        if rule_type == "rsi_below":
            threshold = params.get("threshold", 30)
            if pd.notna(row.get("rsi")) and row["rsi"] < threshold:
                met = True

        elif rule_type == "price_touches_lower_bb":
            if pd.notna(row.get("bb_lower")) and row["close"] <= row["bb_lower"]:
                met = True

        elif rule_type == "volume_spike":
            multiplier = params.get("multiplier", 2.0)
            if pd.notna(row.get("volume_ma20")) and row["volume_ma20"] > 0:
                if row["volume"] >= row["volume_ma20"] * multiplier:
                    met = True

        elif rule_type == "macd_cross_above":
            if prev_row is not None and pd.notna(row.get("macd")) and pd.notna(row.get("macd_signal")):
                prev_macd = prev_row.get("macd") if prev_row.get("macd") is not None else 0
                prev_sig = prev_row.get("macd_signal") if prev_row.get("macd_signal") is not None else 0
                if prev_macd < prev_sig and row["macd"] > row["macd_signal"]:
                    met = True

        elif rule_type == "ma_cross_above":
            if prev_row is not None and pd.notna(row.get("ma_short")) and pd.notna(row.get("ma_long")):
                prev_short = prev_row.get("ma_short") or 0
                prev_long = prev_row.get("ma_long") or 0
                if prev_short < prev_long and row["ma_short"] > row["ma_long"]:
                    met = True

        elif rule_type == "stoch_oversold":
            threshold = params.get("threshold", 20)
            if pd.notna(row.get("stoch_k")) and row["stoch_k"] < threshold:
                met = True

        elif rule_type == "williams_r_oversold":
            threshold = params.get("threshold", -80)
            if pd.notna(row.get("williams_r")) and row["williams_r"] < threshold:
                met = True

        elif rule_type == "atr_breakout":
            multiplier = params.get("multiplier", 1.5)
            if prev_row is not None and pd.notna(row.get("atr")) and row.get("atr", 0) > 0:
                if row["close"] > prev_row.get("close", 0) + multiplier * row["atr"]:
                    met = True

        elif rule_type == "obv_rising":
            if prev_row is not None and pd.notna(row.get("obv")) and pd.notna(row.get("obv_sma")):
                if row["obv"] > row["obv_sma"] and row["obv"] > (prev_row.get("obv") or 0):
                    met = True

        conditions.append(met)

    if not conditions:
        return False

    for rule in buy_rules:
        if "logic" in rule:
            logic = rule["logic"]
            break

    if logic == "OR":
        return any(conditions)
    return all(conditions)


def evaluate_sell_rules(row, prev_row, sell_rules: list, entry_price: float) -> tuple:
    for rule in sell_rules:
        rule_type = rule.get("type")
        params = rule.get("params", {})

        if rule_type == "rsi_above":
            threshold = params.get("threshold", 70)
            if pd.notna(row.get("rsi")) and row["rsi"] > threshold:
                return True, f"RSI above {threshold}"

        elif rule_type == "price_touches_upper_bb":
            if pd.notna(row.get("bb_upper")) and row["close"] >= row["bb_upper"]:
                return True, "Price touched upper Bollinger Band"

        elif rule_type == "macd_cross_below":
            if prev_row is not None and pd.notna(row.get("macd")) and pd.notna(row.get("macd_signal")):
                prev_macd = prev_row.get("macd") or 0
                prev_sig = prev_row.get("macd_signal") or 0
                if prev_macd > prev_sig and row["macd"] < row["macd_signal"]:
                    return True, "MACD crossed below signal"

        elif rule_type == "ma_cross_below":
            if prev_row is not None and pd.notna(row.get("ma_short")) and pd.notna(row.get("ma_long")):
                prev_short = prev_row.get("ma_short") or 0
                prev_long = prev_row.get("ma_long") or 0
                if prev_short > prev_long and row["ma_short"] < row["ma_long"]:
                    return True, "Short MA crossed below long MA"

        elif rule_type == "take_profit":
            target_pct = params.get("pct", 10)
            if entry_price > 0 and (row["close"] - entry_price) / entry_price * 100 >= target_pct:
                return True, f"Take profit at +{target_pct:.1f}%"

        elif rule_type == "stoch_overbought":
            threshold = params.get("threshold", 80)
            if pd.notna(row.get("stoch_k")) and row["stoch_k"] > threshold:
                return True, f"Stochastic overbought at {row['stoch_k']:.1f}"

        elif rule_type == "williams_r_overbought":
            threshold = params.get("threshold", -20)
            if pd.notna(row.get("williams_r")) and row["williams_r"] > threshold:
                return True, f"Williams %R overbought at {row['williams_r']:.1f}"

    return False, ""


def run_backtest(
    ticker: str,
    buy_rules: list,
    sell_rules: list,
    stop_loss_pct: float,
    take_profit_pct: float,
    position_size_pct: float,
    date_range: str = "1y",
    initial_capital: float = 10000.0,
) -> dict:
    df = fetch_ohlcv(ticker, period=date_range)

    indicator_params = {}
    for rule in buy_rules + sell_rules:
        params = rule.get("params", {})
        indicator_params.update(params)

    df = compute_indicators(df, indicator_params)
    df = df.dropna()

    if len(df) < 10:
        return {"error": "Not enough data for backtest"}

    cash = initial_capital
    position = None
    trades = []
    equity_curve = []

    rows = df.reset_index()

    for i, row in rows.iterrows():
        row_dict = {k: (None if pd.isna(v) else v) for k, v in row.to_dict().items()}
        prev_dict = None
        if i > 0:
            p = rows.iloc[i - 1].to_dict()
            prev_dict = {k: (None if pd.isna(v) else v) for k, v in p.items()}

        date_str = str(row_dict.get("Date", row_dict.get("index", ""))).split(" ")[0]

        if position:
            current_price = row_dict["close"]
            pnl_pct = (current_price - position["entry_price"]) / position["entry_price"] * 100

            should_sell = False
            sell_reason = ""

            if pnl_pct <= -stop_loss_pct:
                should_sell = True
                sell_reason = f"Stop loss at -{stop_loss_pct:.1f}%"
            elif pnl_pct >= take_profit_pct:
                should_sell = True
                sell_reason = f"Take profit at +{take_profit_pct:.1f}%"

            if not should_sell:
                should_sell, sell_reason = evaluate_sell_rules(row_dict, prev_dict, sell_rules, position["entry_price"])

            if should_sell:
                pnl = (current_price - position["entry_price"]) * position["shares"]
                cash += current_price * position["shares"]
                trades.append({
                    "date": date_str,
                    "action": "SELL",
                    "price": round(float(current_price), 2),
                    "pnl": round(float(pnl), 2),
                    "pnl_pct": round(float(pnl_pct), 2),
                    "reason": sell_reason,
                    "portfolio_value": round(float(cash), 2),
                })
                position = None

        if not position:
            should_buy = evaluate_buy_rules(row_dict, prev_dict, buy_rules, {})
            if should_buy:
                trade_size = cash * (position_size_pct / 100)
                entry_price = row_dict["close"]
                if entry_price > 0 and trade_size > 0:
                    shares = trade_size / entry_price
                    cash -= trade_size
                    position = {
                        "entry_price": entry_price,
                        "shares": shares,
                        "entry_date": date_str,
                    }
                    trades.append({
                        "date": date_str,
                        "action": "BUY",
                        "price": round(float(entry_price), 2),
                        "pnl": 0,
                        "pnl_pct": 0,
                        "reason": "Buy conditions met",
                        "portfolio_value": round(float(cash + shares * entry_price), 2),
                    })

        if position:
            portfolio_value = cash + position["shares"] * row_dict["close"]
        else:
            portfolio_value = cash

        equity_curve.append({
            "date": date_str,
            "value": round(float(portfolio_value), 2),
        })

    if position:
        final_price = float(rows.iloc[-1]["close"])
        pnl = (final_price - position["entry_price"]) * position["shares"]
        pnl_pct = (final_price - position["entry_price"]) / position["entry_price"] * 100
        cash += final_price * position["shares"]
        date_str = str(rows.iloc[-1].get("Date", rows.iloc[-1].get("index", ""))).split(" ")[0]
        trades.append({
            "date": date_str,
            "action": "SELL",
            "price": round(final_price, 2),
            "pnl": round(float(pnl), 2),
            "pnl_pct": round(float(pnl_pct), 2),
            "reason": "End of backtest period",
            "portfolio_value": round(float(cash), 2),
        })

    final_value = float(cash)
    total_return = (final_value - initial_capital) / initial_capital * 100

    sell_trades = [t for t in trades if t["action"] == "SELL"]
    winning_trades = [t for t in sell_trades if t["pnl"] > 0]
    win_rate = len(winning_trades) / len(sell_trades) * 100 if sell_trades else 0

    sortino = 0.0
    if equity_curve and len(equity_curve) > 1:
        values = [e["value"] for e in equity_curve]
        returns = pd.Series(values).pct_change().dropna()
        if returns.std() > 0:
            sharpe = float((returns.mean() / returns.std()) * np.sqrt(252))
        else:
            sharpe = 0.0
        downside = returns[returns < 0]
        downside_std = float(downside.std()) if len(downside) > 1 else 0.0
        if downside_std > 0:
            sortino = float((returns.mean() / downside_std) * np.sqrt(252))
    else:
        sharpe = 0.0

    if equity_curve:
        values = [e["value"] for e in equity_curve]
        peak = initial_capital
        max_dd = 0.0
        for v in values:
            if v > peak:
                peak = v
            dd = (peak - v) / peak * 100
            if dd > max_dd:
                max_dd = dd
    else:
        max_dd = 0.0

    try:
        spy = yf.Ticker("SPY")
        spy_df = spy.history(period=date_range)
        if len(spy_df) > 0:
            spy_return = float((spy_df["Close"].iloc[-1] - spy_df["Close"].iloc[0]) / spy_df["Close"].iloc[0] * 100)
        else:
            spy_return = 0.0
    except Exception:
        spy_return = 0.0

    price_curve = [
        {"date": str(idx).split(" ")[0], "price": round(float(row["close"]), 2)}
        for idx, row in df.iterrows()
    ]

    return {
        "total_return": round(total_return, 2),
        "sharpe_ratio": round(sharpe, 2),
        "sortino_ratio": round(sortino, 2),
        "max_drawdown": round(max_dd, 2),
        "win_rate": round(win_rate, 2),
        "total_trades": len(sell_trades),
        "vs_sp500": round(spy_return, 2),
        "equity_curve": equity_curve,
        "price_curve": price_curve,
        "trades": trades,
        "final_value": round(final_value, 2),
    }


def get_current_indicators(ticker: str, strategy: dict) -> dict:
    df = fetch_ohlcv(ticker, period="3mo")
    params = {}
    for rule in strategy.get("buy_rules", []) + strategy.get("sell_rules", []):
        params.update(rule.get("params", {}))
    df = compute_indicators(df, params)
    df = df.dropna()

    if len(df) < 2:
        return {}

    last = {k: (None if pd.isna(v) else v) for k, v in df.iloc[-1].to_dict().items()}

    def safe_round(v, digits=2):
        if v is None:
            return None
        try:
            return round(float(v), digits)
        except Exception:
            return None

    return {
        "rsi": safe_round(last.get("rsi")),
        "bb_upper": safe_round(last.get("bb_upper")),
        "bb_lower": safe_round(last.get("bb_lower")),
        "macd": safe_round(last.get("macd")),
        "macd_signal": safe_round(last.get("macd_signal")),
        "ma_short": safe_round(last.get("ma_short")),
        "ma_long": safe_round(last.get("ma_long")),
        "close": safe_round(last.get("close")),
        "volume": int(last.get("volume", 0)) if last.get("volume") is not None else 0,
        "volume_ma20": safe_round(last.get("volume_ma20")),
        "atr": safe_round(last.get("atr")),
        "stoch_k": safe_round(last.get("stoch_k")),
        "stoch_d": safe_round(last.get("stoch_d")),
        "williams_r": safe_round(last.get("williams_r")),
        "obv": safe_round(last.get("obv"), 0),
    }


def get_lab_stats(ticker: str, indicator: str, params: dict) -> dict:
    try:
        df = fetch_ohlcv(ticker, period="1y")
        df = compute_indicators(df, params)
        df = df.dropna()

        if len(df) < 10:
            return {"signal_count": 0, "win_rate": 0, "avg_return": 0, "buy_signals": [], "sell_signals": []}

        buy_signals = []
        sell_signals = []
        trades = []
        in_position = False
        entry_price = 0.0

        rows = df.reset_index()

        for i, row in rows.iterrows():
            row_dict = {k: (None if pd.isna(v) else v) for k, v in row.to_dict().items()}
            prev_dict = None
            if i > 0:
                p = rows.iloc[i - 1].to_dict()
                prev_dict = {k: (None if pd.isna(v) else v) for k, v in p.items()}

            date_str = str(row_dict.get("Date", row_dict.get("index", ""))).split(" ")[0]
            close = float(row_dict["close"])

            if indicator == "rsi":
                oversold = params.get("oversold", 30)
                overbought = params.get("overbought", 70)
                rsi_val = row_dict.get("rsi")
                if rsi_val is not None:
                    if not in_position and rsi_val < oversold:
                        in_position = True
                        entry_price = close
                        buy_signals.append({"date": date_str, "price": round(close, 2)})
                    elif in_position and rsi_val > overbought:
                        pnl_pct = (close - entry_price) / entry_price * 100
                        trades.append(pnl_pct)
                        sell_signals.append({"date": date_str, "price": round(close, 2)})
                        in_position = False

            elif indicator == "bb":
                bb_lower = row_dict.get("bb_lower")
                bb_upper = row_dict.get("bb_upper")
                if bb_lower is not None and bb_upper is not None:
                    if not in_position and close <= float(bb_lower):
                        in_position = True
                        entry_price = close
                        buy_signals.append({"date": date_str, "price": round(close, 2)})
                    elif in_position and close >= float(bb_upper):
                        pnl_pct = (close - entry_price) / entry_price * 100
                        trades.append(pnl_pct)
                        sell_signals.append({"date": date_str, "price": round(close, 2)})
                        in_position = False

            elif indicator == "macd":
                if prev_dict and row_dict.get("macd") is not None and row_dict.get("macd_signal") is not None:
                    prev_macd = prev_dict.get("macd") or 0
                    prev_sig = prev_dict.get("macd_signal") or 0
                    curr_macd = row_dict["macd"]
                    curr_sig = row_dict["macd_signal"]
                    if not in_position and prev_macd < prev_sig and curr_macd > curr_sig:
                        in_position = True
                        entry_price = close
                        buy_signals.append({"date": date_str, "price": round(close, 2)})
                    elif in_position and prev_macd > prev_sig and curr_macd < curr_sig:
                        pnl_pct = (close - entry_price) / entry_price * 100
                        trades.append(pnl_pct)
                        sell_signals.append({"date": date_str, "price": round(close, 2)})
                        in_position = False

            elif indicator == "volume":
                multiplier = params.get("multiplier", 2.0)
                vol = row_dict.get("volume", 0)
                vol_ma = row_dict.get("volume_ma20")
                if vol_ma and float(vol_ma) > 0:
                    if not in_position and float(vol) >= float(vol_ma) * multiplier:
                        in_position = True
                        entry_price = close
                        buy_signals.append({"date": date_str, "price": round(close, 2)})
                    elif in_position and len(buy_signals) > 0:
                        # Hold for 5 days then check
                        if i > 0 and len(buy_signals) > 0:
                            pass  # simple: just hold

            elif indicator == "ma_cross":
                if prev_dict and row_dict.get("ma_short") is not None and row_dict.get("ma_long") is not None:
                    prev_short = prev_dict.get("ma_short") or 0
                    prev_long = prev_dict.get("ma_long") or 0
                    curr_short = row_dict["ma_short"]
                    curr_long = row_dict["ma_long"]
                    if not in_position and float(prev_short) < float(prev_long) and float(curr_short) > float(curr_long):
                        in_position = True
                        entry_price = close
                        buy_signals.append({"date": date_str, "price": round(close, 2)})
                    elif in_position and float(prev_short) > float(prev_long) and float(curr_short) < float(curr_long):
                        pnl_pct = (close - entry_price) / entry_price * 100
                        trades.append(pnl_pct)
                        sell_signals.append({"date": date_str, "price": round(close, 2)})
                        in_position = False

            elif indicator == "stoch":
                oversold = params.get("oversold", 20)
                overbought = params.get("overbought", 80)
                k = row_dict.get("stoch_k")
                if k is not None:
                    if not in_position and float(k) < oversold:
                        in_position = True
                        entry_price = close
                        buy_signals.append({"date": date_str, "price": round(close, 2)})
                    elif in_position and float(k) > overbought:
                        pnl_pct = (close - entry_price) / entry_price * 100
                        trades.append(pnl_pct)
                        sell_signals.append({"date": date_str, "price": round(close, 2)})
                        in_position = False

            elif indicator == "williams_r":
                oversold = params.get("oversold", -80)
                overbought = params.get("overbought", -20)
                wr = row_dict.get("williams_r")
                if wr is not None:
                    if not in_position and float(wr) < oversold:
                        in_position = True
                        entry_price = close
                        buy_signals.append({"date": date_str, "price": round(close, 2)})
                    elif in_position and float(wr) > overbought:
                        pnl_pct = (close - entry_price) / entry_price * 100
                        trades.append(pnl_pct)
                        sell_signals.append({"date": date_str, "price": round(close, 2)})
                        in_position = False

        win_rate = len([t for t in trades if t > 0]) / len(trades) * 100 if trades else 0
        avg_return = sum(trades) / len(trades) if trades else 0

        return {
            "signal_count": len(buy_signals),
            "win_rate": round(float(win_rate), 1),
            "avg_return": round(float(avg_return), 2),
            "buy_signals": buy_signals[:50],
            "sell_signals": sell_signals[:50],
        }
    except Exception as e:
        return {"signal_count": 0, "win_rate": 0, "avg_return": 0, "buy_signals": [], "sell_signals": [], "error": str(e)}


def get_chart_data(ticker: str, params: dict) -> dict:
    try:
        df = fetch_ohlcv(ticker, period="1y")
        df = compute_indicators(df, params)

        result = []
        for idx, row in df.iterrows():
            entry = {
                "date": str(idx).split(" ")[0],
                "open": round(float(row["open"]), 2),
                "high": round(float(row["high"]), 2),
                "low": round(float(row["low"]), 2),
                "close": round(float(row["close"]), 2),
                "volume": int(row["volume"]),
            }
            for col in ["rsi", "bb_upper", "bb_mid", "bb_lower", "macd", "macd_signal", "macd_hist", "ma_short", "ma_long", "volume_ma20", "atr", "stoch_k", "stoch_d", "williams_r", "obv", "obv_sma"]:
                if col in row and pd.notna(row[col]):
                    entry[col] = round(float(row[col]), 2)
                else:
                    entry[col] = None
            result.append(entry)

        return {"data": result}
    except Exception as e:
        return {"data": [], "error": str(e)}


def get_spy_curve(start_date: str, end_date: str) -> list:
    """Return SPY daily closes aligned to [start_date, end_date] as {date, value} list."""
    try:
        spy = yf.Ticker("SPY")
        df = spy.history(start=start_date, end=end_date)
        if df.empty:
            return []
        result = []
        for idx, row in df.iterrows():
            result.append({"date": str(idx).split(" ")[0], "value": round(float(row["Close"]), 2)})
        return result
    except Exception:
        return []


def get_news(ticker: str, limit: int = 8) -> list:
    try:
        stock = yf.Ticker(ticker)
        articles = stock.news or []
        result = []
        for a in articles[:limit]:
            content = a.get("content", {})
            title = content.get("title") or a.get("title", "")
            summary = content.get("summary") or ""
            provider = content.get("provider", {}).get("displayName") or a.get("publisher", "")
            pub_time = content.get("pubDate") or ""
            link = ""
            click_url = content.get("clickThroughUrl", {})
            if isinstance(click_url, dict):
                link = click_url.get("url", "")
            if not link:
                link = a.get("link", "")
            if title:
                result.append({
                    "title": title,
                    "summary": summary[:200] if summary else "",
                    "publisher": provider,
                    "published": pub_time,
                    "link": link,
                })
        return result
    except Exception:
        return []
