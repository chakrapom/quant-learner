"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";

interface NextStepProps {
  page: "lab" | "edge" | "backtest" | "portfolio";
  // Pass booleans from parent to avoid localStorage reads in both places
  hasStrategy?: boolean;
  hasBacktest?: boolean;
  hasPortfolio?: boolean;
}

export default function NextStep({ page, hasStrategy, hasBacktest, hasPortfolio }: NextStepProps) {
  const [dismissed, setDismissed] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted || dismissed) return null;

  let message = "";
  let href = "";
  let cta = "";

  if (page === "lab") {
    if (!hasStrategy) {
      message = "Liked what you see? Build a Strategy using these indicators.";
      href = "/edge";
      cta = "Build my Strategy →";
    } else if (!hasBacktest) {
      message = "You have a Strategy saved. Prove it works against real data.";
      href = "/backtest";
      cta = "Run a Backtest →";
    } else {
      return null;
    }
  }

  if (page === "edge") {
    if (hasStrategy && !hasBacktest) {
      message = "Strategy saved — now stress-test it against historical market data.";
      href = "/backtest";
      cta = "Run a Backtest →";
    } else if (hasStrategy && hasBacktest && !hasPortfolio) {
      message = "Your Strategy is proven. Start paper trading with real-time signals.";
      href = "/portfolio";
      cta = "Start Trading →";
    } else {
      return null;
    }
  }

  if (page === "backtest") {
    if (hasBacktest && !hasPortfolio) {
      message = "Results look good? Put your Strategy to work with paper money.";
      href = "/portfolio";
      cta = "Start Paper Trading →";
    } else {
      return null;
    }
  }

  if (page === "portfolio") {
    if (hasPortfolio) {
      message = "Try a second basket with a completely different strategy to compare performance.";
      href = "/edge";
      cta = "Build a new Strategy →";
    } else {
      return null;
    }
  }

  if (!message) return null;

  return (
    <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-blue-500/20 bg-blue-500/5 px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="h-2 w-2 rounded-full bg-blue-400 animate-pulse shrink-0" />
        <p className="text-sm text-blue-200">{message}</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Link
          href={href}
          className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-blue-500"
        >
          {cta} <ArrowRight size={12} />
        </Link>
        <button onClick={() => setDismissed(true)} className="text-gray-500 hover:text-gray-300 transition">
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
