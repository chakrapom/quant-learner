"use client";

import { useState, useEffect } from "react";
import { AreaChart, Area, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { Search, Play, TrendingUp, TrendingDown, Bot, Loader2, DollarSign, Plus, Trash2, Newspaper, ExternalLink, Layers } from "lucide-react";
import GlossaryTooltip from "@/components/GlossaryTooltip";
import NextStep from "@/components/NextStep";
import { getUserId } from "@/lib/user";
import { getPortfolio, getStrategies, scanPortfolio, executeTrade, getQuote, getBaskets, createBasket, deleteBasket, scanBasket, basketTrade, getNews } from "@/lib/api";
import { apiStream, readStream } from "@/lib/api";
import CoachChat from "@/components/CoachChat";
import XPToast, { LevelUpOverlay } from "@/components/XPToast";
import Link from "next/link";

// ── Types ──────────────────────────────────────────────────────────────────────

interface Position { ticker: string; shares: number; avg_cost: number; current_price: number; pnl: number; pnl_pct: number; value: number; }
interface Trade { ticker: string; action: string; shares: number; price: number; pnl: number; reason: string; executed_at: string; }
interface BasketData { id: string; name: string; strategy_id: string | null; strategy_name: string | null; cash: number; positions: Position[]; trades: Trade[]; equity_curve: { date: string; value: number }[]; spy_curve?: { date: string; value: number }[]; total_value: number; total_return_pct: number; positions_value: number; }

// ── Helpers ────────────────────────────────────────────────────────────────────

function timeAgo(iso: string): string {
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function PortfolioPage() {
  const [mainPortfolio, setMainPortfolio] = useState<any>(null);
  const [baskets, setBaskets] = useState<BasketData[]>([]);
  const [activeBasketId, setActiveBasketId] = useState<string | null>(null); // null = main
  const [strategies, setStrategies] = useState<any[]>([]);
  const [selectedStrategy, setSelectedStrategy] = useState<any>(null);
  const [scanTicker, setScanTicker] = useState("AAPL");
  const [scanResult, setScanResult] = useState<any>(null);
  const [scanning, setScanning] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [coachReview, setCoachReview] = useState("");
  const [coachLoading, setCoachLoading] = useState(false);
  const [xpToast, setXpToast] = useState<number | null>(null);
  const [levelUpInfo, setLevelUpInfo] = useState<{ level: number; name: string } | null>(null);
  const [showNewBasket, setShowNewBasket] = useState(false);
  const [newBasketName, setNewBasketName] = useState("");
  const [newBasketStrategy, setNewBasketStrategy] = useState("");
  const [creatingBasket, setCreatingBasket] = useState(false);
  const [news, setNews] = useState<any[]>([]);
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsTicker, setNewsTicker] = useState("AAPL");
  const [normalizeChart, setNormalizeChart] = useState(false);

  const userId = getUserId();

  const loadData = async () => {
    try {
      const [port, strats, bkts] = await Promise.all([
        getPortfolio(userId),
        getStrategies(userId),
        getBaskets(userId),
      ]);
      setMainPortfolio(port);
      setStrategies(strats);
      setBaskets(bkts);
      if (strats.length > 0 && !selectedStrategy) setSelectedStrategy(strats[0]);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  useEffect(() => { loadData(); }, []);

  const activeBasket = activeBasketId ? baskets.find(b => b.id === activeBasketId) : null;
  const displayPortfolio = activeBasket || mainPortfolio;
  const activeStrategyForBasket = activeBasket?.strategy_id
    ? strategies.find(s => s.id === activeBasket.strategy_id) || selectedStrategy
    : selectedStrategy;

  const handleScan = async () => {
    const strat = activeStrategyForBasket;
    if (!strat || !scanTicker) return;
    setScanning(true);
    setScanResult(null);
    try {
      let result;
      if (activeBasketId) {
        result = await scanBasket(activeBasketId, userId, scanTicker, strat.id);
      } else {
        result = await scanPortfolio(userId, scanTicker, strat.id);
      }
      setScanResult(result);
    } catch (e: any) { alert("Scan error: " + e.message); }
    setScanning(false);
  };

  const handleExecuteTrade = async () => {
    if (!scanResult) return;
    setExecuting(true);
    try {
      const quote = await getQuote(scanResult.ticker);
      const cashPool = activeBasket ? activeBasket.cash : mainPortfolio?.cash || 0;
      const posSize = activeStrategyForBasket?.risk_settings?.position_size_pct || 20;
      const tradeShares = Math.floor((cashPool * posSize / 100) / quote.price);
      if (tradeShares < 1) { alert("Insufficient cash."); setExecuting(false); return; }

      let result;
      if (activeBasketId) {
        result = await basketTrade(activeBasketId, userId, {
          ticker: scanResult.ticker, action: scanResult.recommendation,
          shares: tradeShares, price: quote.price, reason: scanResult.reason,
        });
      } else {
        result = await executeTrade(userId, {
          ticker: scanResult.ticker, action: scanResult.recommendation,
          shares: tradeShares, price: quote.price, reason: scanResult.reason,
        });
      }
      if (result.xp_result?.xp_awarded) {
        setXpToast(result.xp_result.xp_awarded);
        if (result.xp_result.leveled_up) setLevelUpInfo({ level: result.xp_result.level, name: result.xp_result.level_name });
      }
      setScanResult(null);
      await loadData();
    } catch (e: any) { alert("Trade error: " + e.message); }
    setExecuting(false);
  };

  const handleCoachReview = async () => {
    setCoachLoading(true);
    setCoachReview("");
    try {
      const stream = await apiStream("/coach/review", {
        user_id: userId,
        portfolio: { positions: displayPortfolio?.positions || [], cash: displayPortfolio?.cash || 0, total_return_pct: displayPortfolio?.total_return_pct || 0 },
        strategy: activeStrategyForBasket || {},
      });
      let text = "";
      await readStream(stream, (chunk) => { text += chunk; setCoachReview(text); });
    } catch {}
    setCoachLoading(false);
  };

  const handleCreateBasket = async () => {
    if (!newBasketName.trim()) return;
    setCreatingBasket(true);
    try {
      await createBasket({ user_id: userId, name: newBasketName.trim(), strategy_id: newBasketStrategy || undefined, initial_cash: 10000 });
      setShowNewBasket(false);
      setNewBasketName("");
      setNewBasketStrategy("");
      await loadData();
    } catch (e: any) { alert("Error: " + e.message); }
    setCreatingBasket(false);
  };

  const handleDeleteBasket = async (id: string) => {
    if (!confirm("Delete this basket? All trades and positions will be lost.")) return;
    await deleteBasket(id);
    if (activeBasketId === id) setActiveBasketId(null);
    await loadData();
  };

  const handleFetchNews = async () => {
    setNewsLoading(true);
    try {
      const res = await getNews(newsTicker);
      setNews(res.news || []);
    } catch {}
    setNewsLoading(false);
  };

  if (loading) {
    return <div className="flex min-h-[80vh] items-center justify-center"><Loader2 size={24} className="animate-spin text-blue-500" /></div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      {xpToast && <XPToast amount={xpToast} onDone={() => setXpToast(null)} />}
      {levelUpInfo && <LevelUpOverlay level={levelUpInfo.level} levelName={levelUpInfo.name} onDone={() => setLevelUpInfo(null)} />}

      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: "var(--fg)" }}>Paper Portfolio</h1>
          <p className="mt-1 text-gray-400">Trade with virtual $10,000 per basket using different strategies.</p>
        </div>
        <button
          onClick={() => setShowNewBasket(true)}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-blue-500"
        >
          <Plus size={14} /> New Basket
        </button>
      </div>

      {/* Basket tabs */}
      <div className="mb-6 flex items-center gap-2 overflow-x-auto">
        <button
          onClick={() => setActiveBasketId(null)}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition ${!activeBasketId ? "bg-blue-600 text-white" : "text-gray-400 hover:text-[var(--fg)] hover:bg-[var(--card)]"}`}
        >
          <DollarSign size={13} /> Main
        </button>
        {baskets.map(b => (
          <div key={b.id} className="flex items-center gap-1">
            <button
              onClick={() => setActiveBasketId(b.id)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition ${activeBasketId === b.id ? "bg-purple-600 text-white" : "text-gray-400 hover:text-[var(--fg)] hover:bg-[var(--card)]"}`}
            >
              <Layers size={13} /> {b.name}
              {b.strategy_name && <span className="text-[10px] opacity-70">· {b.strategy_name}</span>}
            </button>
            <button onClick={() => handleDeleteBasket(b.id)} className="rounded p-1 text-gray-600 hover:text-red-400 transition">
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </div>

      {/* New basket modal */}
      {showNewBasket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 w-96">
            <h3 className="mb-4 font-semibold" style={{ color: "var(--fg)" }}>Create New Basket</h3>
            <label className="mb-1 block text-xs text-gray-500">Basket Name</label>
            <input
              value={newBasketName}
              onChange={e => setNewBasketName(e.target.value)}
              placeholder="e.g. Momentum Plays"
              className="mb-3 w-full rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              style={{ color: "var(--fg)" }}
            />
            <label className="mb-1 block text-xs text-gray-500">Strategy (optional)</label>
            <select
              value={newBasketStrategy}
              onChange={e => setNewBasketStrategy(e.target.value)}
              className="mb-4 w-full rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              style={{ color: "var(--fg)" }}
            >
              <option value="">— no strategy —</option>
              {strategies.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <div className="flex gap-2">
              <button onClick={handleCreateBasket} disabled={creatingBasket || !newBasketName.trim()} className="flex-1 rounded-lg bg-blue-600 py-2 text-sm font-medium text-white transition hover:bg-blue-500 disabled:opacity-40">
                {creatingBasket ? <Loader2 size={14} className="animate-spin mx-auto" /> : "Create"}
              </button>
              <button onClick={() => setShowNewBasket(false)} className="flex-1 rounded-lg border border-[var(--border)] py-2 text-sm text-gray-400 transition hover:text-[var(--fg)]">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <NextStep page="portfolio" hasPortfolio={!!(mainPortfolio?.exists || baskets.length > 0)} />

      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 space-y-6">
          {/* Stats */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Total Value", glossary: undefined, value: `$${(displayPortfolio?.total_value || 10000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: "var(--fg)" },
              { label: "Cash", glossary: undefined, value: `$${(displayPortfolio?.cash || 10000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: "var(--fg)" },
              { label: "Return", glossary: "Total Return", value: `${(displayPortfolio?.total_return_pct || 0) >= 0 ? "+" : ""}${(displayPortfolio?.total_return_pct || 0).toFixed(2)}%`, color: (displayPortfolio?.total_return_pct || 0) >= 0 ? "#4ade80" : "#f87171" },
            ].map(s => (
              <div key={s.label} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="text-xs text-gray-500 mb-1">
                  {s.glossary ? <GlossaryTooltip term={s.glossary}>{s.label}</GlossaryTooltip> : s.label}
                </div>
                <div className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</div>
              </div>
            ))}
          </div>

          {/* Scan with Edge */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h3 className="mb-4 font-semibold" style={{ color: "var(--fg)" }}>
              Scan with {activeBasket ? `"${activeBasket.name}"` : "My Strategy"}
            </h3>
            <div className="flex gap-3 mb-4 flex-wrap">
              <div>
                <label className="mb-1 block text-xs text-gray-500">Strategy</label>
                {strategies.length === 0 ? (
                  <Link href="/edge" className="text-sm text-blue-400 hover:underline">Build a Strategy first →</Link>
                ) : (
                  <select
                    value={activeStrategyForBasket?.id || ""}
                    onChange={e => setSelectedStrategy(strategies.find(s => s.id === e.target.value))}
                    className="rounded-lg bg-[var(--card)] px-3 py-2 text-sm border border-[var(--border)] focus:border-blue-500 focus:outline-none"
                    style={{ color: "var(--fg)" }}
                    disabled={!!activeBasket?.strategy_id}
                  >
                    {strategies.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Ticker</label>
                <input
                  value={scanTicker}
                  onChange={e => setScanTicker(e.target.value.toUpperCase())}
                  className="w-24 rounded-lg bg-[var(--card)] px-3 py-2 text-sm font-mono border border-[var(--border)] focus:border-blue-500 focus:outline-none"
                  style={{ color: "var(--fg)" }}
                />
              </div>
              <div className="flex items-end">
                <button
                  onClick={handleScan}
                  disabled={scanning || !activeStrategyForBasket}
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-500 disabled:opacity-40"
                >
                  {scanning ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                  Scan
                </button>
              </div>
            </div>

            {scanResult && (
              <div className={`rounded-lg border p-4 ${
                scanResult.recommendation === "BUY" ? "border-green-500/30 bg-green-500/10" :
                scanResult.recommendation === "SELL" ? "border-red-500/30 bg-red-500/10" :
                "border-[var(--border)] bg-[var(--card)]"
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <span className="text-lg font-bold" style={{ color: "var(--fg)" }}>{scanResult.ticker}</span>
                    <span className={`rounded px-2 py-0.5 text-sm font-bold ${
                      scanResult.recommendation === "BUY" ? "bg-green-500/20 text-green-400" :
                      scanResult.recommendation === "SELL" ? "bg-red-500/20 text-red-400" :
                      "bg-gray-500/20 text-gray-400"
                    }`}>{scanResult.recommendation}</span>
                  </div>
                  {scanResult.recommendation !== "HOLD" && (
                    <button
                      onClick={handleExecuteTrade}
                      disabled={executing}
                      className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition ${
                        scanResult.recommendation === "BUY" ? "bg-green-600 hover:bg-green-500" : "bg-red-600 hover:bg-red-500"
                      } disabled:opacity-40`}
                    >
                      {executing ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                      Execute
                    </button>
                  )}
                </div>
                <p className="text-sm text-gray-400">{scanResult.reason}</p>
                {scanResult.indicators && (
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-gray-500">
                    {scanResult.indicators.rsi != null && <span>RSI: <strong className="text-gray-300">{scanResult.indicators.rsi}</strong></span>}
                    {scanResult.indicators.stoch_k != null && <span>Stoch: <strong className="text-gray-300">{scanResult.indicators.stoch_k}</strong></span>}
                    {scanResult.indicators.williams_r != null && <span>%R: <strong className="text-gray-300">{scanResult.indicators.williams_r}</strong></span>}
                    {scanResult.indicators.atr != null && <span>ATR: <strong className="text-gray-300">{scanResult.indicators.atr}</strong></span>}
                    {scanResult.indicators.close != null && <span>Price: <strong className="text-gray-300">${scanResult.indicators.close}</strong></span>}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Holdings */}
          {(displayPortfolio?.positions || []).length > 0 && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <h3 className="mb-4 font-semibold" style={{ color: "var(--fg)" }}>Holdings</h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-xs text-gray-500">
                    <th className="pb-2 text-left">Ticker</th>
                    <th className="pb-2 text-right">Shares</th>
                    <th className="pb-2 text-right">Avg Cost</th>
                    <th className="pb-2 text-right">Current</th>
                    <th className="pb-2 text-right">P&L</th>
                  </tr>
                </thead>
                <tbody>
                  {displayPortfolio.positions.map((p: Position) => (
                    <tr key={p.ticker} className="border-b border-[var(--border)]">
                      <td className="py-2 font-bold" style={{ color: "var(--fg)" }}>{p.ticker}</td>
                      <td className="py-2 text-right text-gray-400">{p.shares}</td>
                      <td className="py-2 text-right font-mono text-gray-400">${p.avg_cost}</td>
                      <td className="py-2 text-right font-mono" style={{ color: "var(--fg)" }}>${p.current_price}</td>
                      <td className={`py-2 text-right font-mono font-semibold ${p.pnl >= 0 ? "text-green-400" : "text-red-400"}`}>
                        {p.pnl >= 0 ? "+" : ""}${p.pnl.toFixed(2)} ({p.pnl_pct >= 0 ? "+" : ""}{p.pnl_pct.toFixed(1)}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Equity curve */}
          {(displayPortfolio?.equity_curve || []).length > 1 && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-semibold" style={{ color: "var(--fg)" }}>Portfolio Value</h3>
                <button
                  onClick={() => setNormalizeChart(n => !n)}
                  className={`rounded-lg border px-3 py-1 text-xs font-medium transition ${normalizeChart ? "border-blue-500 bg-blue-600/20 text-blue-400" : "border-[var(--border)] text-gray-500 hover:text-[var(--fg)]"}`}
                >
                  {normalizeChart ? "Normalized (base 100)" : "Normalize"}
                </button>
              </div>
              <PortfolioChart
                equityCurve={displayPortfolio.equity_curve}
                spyCurve={displayPortfolio.spy_curve}
                normalize={normalizeChart}
              />
            </div>
          )}

          {/* Trade history */}
          {(displayPortfolio?.trades || []).length > 0 && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <h3 className="mb-4 font-semibold" style={{ color: "var(--fg)" }}>Trade History</h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-xs text-gray-500">
                    <th className="pb-2 text-left">Date</th>
                    <th className="pb-2 text-left">Ticker</th>
                    <th className="pb-2 text-left">Action</th>
                    <th className="pb-2 text-right">Shares</th>
                    <th className="pb-2 text-right">Price</th>
                    <th className="pb-2 text-right">P&L</th>
                  </tr>
                </thead>
                <tbody>
                  {displayPortfolio.trades.slice(0, 20).map((t: Trade, i: number) => (
                    <tr key={i} className="border-b border-[var(--border)] text-xs">
                      <td className="py-1.5 text-gray-500">{t.executed_at.split("T")[0]}</td>
                      <td className="py-1.5 font-bold" style={{ color: "var(--fg)" }}>{t.ticker}</td>
                      <td className="py-1.5">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${t.action === "BUY" ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                          {t.action}
                        </span>
                      </td>
                      <td className="py-1.5 text-right text-gray-400">{t.shares}</td>
                      <td className="py-1.5 text-right font-mono" style={{ color: "var(--fg)" }}>${t.price}</td>
                      <td className={`py-1.5 text-right font-mono ${t.pnl > 0 ? "text-green-400" : t.pnl < 0 ? "text-red-400" : "text-gray-500"}`}>
                        {t.pnl ? `${t.pnl > 0 ? "+" : ""}$${t.pnl.toFixed(2)}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right sidebar */}
        <div className="space-y-4">
          {/* Coach */}
          <div className="rounded-xl border border-blue-500/20 bg-[var(--surface)] p-5">
            <div className="mb-3 flex items-center gap-2">
              <Bot size={16} className="text-blue-400" />
              <h3 className="font-semibold" style={{ color: "var(--fg)" }}>Coach Review</h3>
            </div>
            <button
              onClick={handleCoachReview}
              disabled={coachLoading}
              className="mb-3 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600/20 border border-blue-500/30 py-2 text-sm font-medium text-blue-400 transition hover:bg-blue-600/30"
            >
              {coachLoading ? <Loader2 size={14} className="animate-spin" /> : "Get Coach Review"}
            </button>
            {coachReview && (
              <div className="text-xs text-gray-400 leading-relaxed"><MarkdownText text={coachReview} /></div>
            )}
          </div>

          {/* Stats */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs text-gray-500">
            <div className="font-medium text-gray-400 mb-2">Starting Capital</div>
            <div className="text-xl font-bold" style={{ color: "var(--fg)" }}>$10,000</div>
            <div className="mt-3 font-medium text-gray-400 mb-1">Invested</div>
            <div style={{ color: "var(--fg)" }}>${(displayPortfolio?.positions_value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            {activeBasket && (
              <>
                <div className="mt-3 font-medium text-gray-400 mb-1">Strategy</div>
                <div className="text-blue-400">{activeBasket.strategy_name || "None assigned"}</div>
              </>
            )}
          </div>

          {/* News widget */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-center gap-2 mb-3">
              <Newspaper size={14} className="text-blue-400" />
              <h3 className="text-sm font-semibold" style={{ color: "var(--fg)" }}>News</h3>
            </div>
            <div className="flex gap-2 mb-3">
              <input
                value={newsTicker}
                onChange={e => setNewsTicker(e.target.value.toUpperCase())}
                className="w-20 rounded-lg bg-[var(--card)] px-2 py-1 text-sm font-mono border border-[var(--border)] focus:border-blue-500 focus:outline-none"
                style={{ color: "var(--fg)" }}
              />
              <button
                onClick={handleFetchNews}
                disabled={newsLoading}
                className="flex-1 rounded-lg bg-[var(--card)] border border-[var(--border)] py-1 text-xs text-gray-400 hover:text-[var(--fg)] transition"
              >
                {newsLoading ? <Loader2 size={12} className="animate-spin mx-auto" /> : "Fetch"}
              </button>
            </div>
            {news.length > 0 ? (
              <div className="space-y-3">
                {news.slice(0, 5).map((n, i) => (
                  <div key={i} className="border-b border-[var(--border)] pb-2 last:border-0">
                    <a href={n.link} target="_blank" rel="noopener noreferrer" className="flex items-start gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 leading-snug">
                      {n.title}
                      <ExternalLink size={10} className="shrink-0 mt-0.5" />
                    </a>
                    {n.summary && <p className="mt-0.5 text-[10px] text-gray-500 leading-relaxed line-clamp-2">{n.summary}</p>}
                    <div className="mt-0.5 flex gap-2 text-[10px] text-gray-600">
                      {n.publisher && <span>{n.publisher}</span>}
                      {n.published && <span>{timeAgo(n.published)}</span>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-600">Enter a ticker and fetch news.</p>
            )}
          </div>
        </div>
      </div>

      <CoachChat context={{ portfolio_return: displayPortfolio?.total_return_pct, strategy: activeStrategyForBasket }} />
    </div>
  );
}

function PortfolioChart({ equityCurve, spyCurve, normalize }: {
  equityCurve: { date: string; value: number }[];
  spyCurve?: { date: string; value: number }[];
  normalize: boolean;
}) {
  // Merge portfolio + SPY onto the same date axis
  const portBase = equityCurve[0]?.value || 10000;
  const spyBase = spyCurve?.[0]?.value || 1;

  // Build a date-keyed map for SPY
  const spyByDate = new Map((spyCurve || []).map(d => [d.date, d.value]));

  const data = equityCurve.map(p => {
    const portVal = normalize ? (p.value / portBase) * 100 : p.value;
    const spyRaw = spyByDate.get(p.date);
    const spyVal = spyRaw != null ? (normalize ? (spyRaw / spyBase) * 100 : spyRaw) : null;
    return { date: p.date, portfolio: portVal, spy: spyVal };
  });

  const yFormatter = normalize
    ? (v: number) => `${v.toFixed(1)}`
    : (v: number) => `$${(v / 1000).toFixed(1)}k`;

  const tooltipFormatter = (v: unknown, name?: unknown) => {
    const n = Number(v);
    const label = name === "portfolio" ? "Portfolio" : "S&P 500";
    return normalize ? [`${n.toFixed(2)}`, label] : [`$${n.toLocaleString()}`, label];
  };

  const hasSpy = data.some(d => d.spy != null);

  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="port_grad2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.15} />
              <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="date" tick={{ fill: "#6b7280", fontSize: 10 }} tickLine={false} interval="preserveStartEnd" />
          <YAxis tick={{ fill: "#6b7280", fontSize: 10 }} width={normalize ? 40 : 60} tickFormatter={yFormatter} tickLine={false} domain={["auto", "auto"]} />
          <Tooltip
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "12px" }}
            formatter={tooltipFormatter}
            cursor={{ stroke: "#10b981", strokeWidth: 1, strokeDasharray: "4 2" }}
          />
          {hasSpy && <Legend formatter={v => v === "portfolio" ? "Portfolio" : "S&P 500"} wrapperStyle={{ fontSize: 11, paddingTop: 4 }} />}
          <Line type="monotone" dataKey="portfolio" stroke="#10b981" strokeWidth={2} dot={false} name="portfolio" />
          {hasSpy && <Line type="monotone" dataKey="spy" stroke="#6366f1" strokeWidth={1.5} dot={false} strokeDasharray="4 2" name="spy" />}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}


function MarkdownText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((line, i) => {
        if (line.startsWith("### ") || line.startsWith("## ") || line.startsWith("# "))
          return <p key={i} className="font-bold" style={{ color: "var(--fg)" }}>{line.replace(/^#+\s/, "")}</p>;
        if (line.startsWith("- ") || line.startsWith("* "))
          return <div key={i} className="flex gap-1.5"><span className="text-blue-400 shrink-0">•</span><span>{renderInline(line.slice(2))}</span></div>;
        if (/^\d+\.\s/.test(line)) {
          const m = line.match(/^(\d+)\.\s(.+)/);
          return m ? <div key={i} className="flex gap-1.5"><span className="text-blue-400 shrink-0 font-semibold">{m[1]}.</span><span>{renderInline(m[2])}</span></div> : <p key={i}>{line}</p>;
        }
        if (line === "") return <div key={i} className="h-1" />;
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i} className="font-semibold" style={{ color: "var(--fg)" }}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={i} className="italic">{part.slice(1, -1)}</em>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={i} className="rounded bg-[var(--card)] px-1 font-mono text-xs text-blue-300">{part.slice(1, -1)}</code>;
    return part;
  });
}
