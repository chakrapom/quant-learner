"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { HelpCircle } from "lucide-react";

const GLOSSARY: Record<string, { short: string; detail?: string }> = {
  "Sharpe Ratio": {
    short: "Return per unit of total risk. Above 1.0 is good, above 2.0 is great.",
    detail: "Annualised (return − risk-free rate) ÷ standard deviation of returns. Penalises both up and down volatility equally.",
  },
  "Sortino Ratio": {
    short: "Like Sharpe, but only penalises downside volatility — a fairer risk measure.",
    detail: "Annualised return ÷ downside deviation. Higher is better. Prefer it over Sharpe when your strategy has asymmetric returns.",
  },
  "Max Drawdown": {
    short: "Largest peak-to-trough loss. Shows the worst-case dip your portfolio took.",
    detail: "Expressed as %. A -20% drawdown means the portfolio fell 20% from its high before recovering.",
  },
  "Win Rate": {
    short: "% of closed trades that were profitable. 50%+ is breakeven territory.",
    detail: "A high win rate with small wins can still lose money if losses are large. Look at win rate together with avg return.",
  },
  "Total Return": { short: "Net gain or loss over the period, as a % of starting capital." },
  "Total Trades": { short: "Number of round-trip trades (buy + sell pairs) completed." },
  "RSI": {
    short: "Relative Strength Index — measures overbought/oversold on a 0–100 scale.",
    detail: "Below 30 = oversold (potential buy). Above 70 = overbought (potential sell).",
  },
  "Bollinger Bands": {
    short: "Price envelope set 2 std deviations above/below a moving average. Widens in volatile markets.",
    detail: "Lower band touch = statistically cheap. Upper band touch = statistically expensive.",
  },
  "MACD": {
    short: "Moving Average Convergence Divergence — tracks momentum by comparing two EMAs.",
    detail: "MACD line crossing above the signal line is a buy signal; below is a sell signal.",
  },
  "ATR": {
    short: "Average True Range — measures daily price volatility in dollar terms.",
    detail: "High ATR = wild swings. Often used to set stop-loss distances.",
  },
  "Stochastic": { short: "Compares current price to its N-day range. 0–100; below 20 = oversold, above 80 = overbought." },
  "Williams %R": {
    short: "Momentum oscillator on a -100 to 0 scale. Below -80 = oversold; above -20 = overbought.",
  },
  "OBV": {
    short: "On Balance Volume — cumulative volume total. Rising OBV confirms an uptrend.",
  },
  "Stop Loss": { short: "Auto-exits a trade when losses hit a set % — limits your downside." },
  "Take Profit": { short: "Auto-exits a winning trade at a target gain — locks in profits." },
  "Position Size": { short: "% of cash allocated to each trade. Higher = more concentration risk." },
  "Edge Strategy": {
    short: "Your personal trading ruleset: buy conditions + sell conditions + risk settings.",
    detail: "Named after the concept of having a statistical 'edge' — a positive expectancy across many trades.",
  },
  "Edge": {
    short: "Your personal trading ruleset: buy conditions + sell conditions + risk settings.",
    detail: "Named after the concept of having a statistical 'edge' — a positive expectancy across many trades.",
  },
};

interface Props {
  term: string;
  children?: React.ReactNode;
  side?: "top" | "bottom";
}

export default function GlossaryTooltip({ term, children, side = "top" }: Props) {
  const entry = GLOSSARY[term];
  const [open, setOpen] = useState(false);
  const [align, setAlign] = useState<"center" | "left" | "right">("center");
  const btnRef = useRef<HTMLButtonElement>(null);

  const measurePosition = useCallback(() => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const tooltipWidth = 240;
    const halfTip = tooltipWidth / 2;
    if (rect.left < halfTip) setAlign("left");
    else if (rect.right + halfTip > window.innerWidth) setAlign("right");
    else setAlign("center");
  }, []);

  useEffect(() => {
    if (!open) return;
    measurePosition();
    const handler = (e: MouseEvent) => {
      if (btnRef.current && !btnRef.current.closest("[data-glossary]")?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, measurePosition]);

  if (!entry) return <>{children}</>;

  const alignClass =
    align === "left" ? "left-0" :
    align === "right" ? "right-0" :
    "left-1/2 -translate-x-1/2";

  return (
    <span data-glossary className="relative inline-flex items-center gap-1">
      {children ?? term}
      <button
        ref={btnRef}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onClick={() => setOpen(v => !v)}
        className="inline-flex text-gray-500 hover:text-blue-400 transition-colors"
        aria-label={`What is ${term}?`}
      >
        <HelpCircle size={12} />
      </button>
      {open && (
        <span
          className={`absolute z-50 w-60 rounded-lg border border-[var(--border)] bg-[var(--card)] p-3 text-xs shadow-xl leading-relaxed pointer-events-none
            ${side === "top" ? "bottom-full mb-2" : "top-full mt-2"} ${alignClass}`}
          style={{ color: "var(--fg)" }}
        >
          <div className="font-semibold text-blue-400 mb-1">{term}</div>
          <div style={{ color: "var(--fg-muted, #94a3b8)" }}>{entry.short}</div>
          {entry.detail && (
            <div className="mt-1.5 border-t border-[var(--border)] pt-1.5 text-gray-500">{entry.detail}</div>
          )}
        </span>
      )}
    </span>
  );
}
