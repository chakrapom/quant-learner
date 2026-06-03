"""Pure pandas/numpy implementations of common trading indicators."""
import pandas as pd
import numpy as np


def rsi(close: pd.Series, length: int = 14) -> pd.Series:
    delta = close.diff()
    gain = delta.clip(lower=0)
    loss = -delta.clip(upper=0)
    avg_gain = gain.ewm(com=length - 1, min_periods=length).mean()
    avg_loss = loss.ewm(com=length - 1, min_periods=length).mean()
    rs = avg_gain / avg_loss.replace(0, np.nan)
    return 100 - (100 / (1 + rs))


def sma(series: pd.Series, length: int) -> pd.Series:
    return series.rolling(window=length).mean()


def ema(series: pd.Series, length: int) -> pd.Series:
    return series.ewm(span=length, adjust=False).mean()


def bbands(close: pd.Series, length: int = 20, std: float = 2.0):
    mid = sma(close, length)
    rolling_std = close.rolling(window=length).std()
    upper = mid + std * rolling_std
    lower = mid - std * rolling_std
    return upper, mid, lower


def macd(close: pd.Series, fast: int = 12, slow: int = 26, signal: int = 9):
    fast_ema = ema(close, fast)
    slow_ema = ema(close, slow)
    macd_line = fast_ema - slow_ema
    signal_line = ema(macd_line, signal)
    histogram = macd_line - signal_line
    return macd_line, signal_line, histogram


def atr(high: pd.Series, low: pd.Series, close: pd.Series, length: int = 14) -> pd.Series:
    """Average True Range — measures volatility."""
    prev_close = close.shift(1)
    tr = pd.concat([
        high - low,
        (high - prev_close).abs(),
        (low - prev_close).abs(),
    ], axis=1).max(axis=1)
    return tr.ewm(com=length - 1, min_periods=length).mean()


def stoch(high: pd.Series, low: pd.Series, close: pd.Series, k: int = 14, d: int = 3):
    """Stochastic Oscillator — returns (%K, %D)."""
    lowest_low = low.rolling(window=k).min()
    highest_high = high.rolling(window=k).max()
    range_ = highest_high - lowest_low
    k_line = (close - lowest_low) / range_.replace(0, np.nan) * 100
    d_line = k_line.rolling(window=d).mean()
    return k_line, d_line


def williams_r(high: pd.Series, low: pd.Series, close: pd.Series, length: int = 14) -> pd.Series:
    """Williams %R — momentum oscillator, range -100 to 0."""
    highest_high = high.rolling(window=length).max()
    lowest_low = low.rolling(window=length).min()
    range_ = highest_high - lowest_low
    return (highest_high - close) / range_.replace(0, np.nan) * -100


def obv(close: pd.Series, volume: pd.Series) -> pd.Series:
    """On Balance Volume — cumulative volume momentum."""
    direction = np.sign(close.diff()).fillna(0)
    return (direction * volume).cumsum()
