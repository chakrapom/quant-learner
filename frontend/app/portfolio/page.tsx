"use client";

import { useState, useEffect } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Search, Play, TrendingUp, TrendingDown, Bot, Loader2, DollarSign } from "lucide-react";
import { getUserId } from "@/lib/user";
import { getPortfolio, getStrategies, scanPortfolio, executeTrade, getQuote } from "@/lib/api";
import { apiStream, readStream } from "@/lib/api";
import CoachChat from "@/components/CoachChat";
import XPToast, { LevelUpOverlay } from "@/components/XPToast";
import Link from "next/link";

export default function PortfolioPage() {
  const [portfolio, setPortfolio] = useState<any>(null);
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

  const userId = getUserId();

  const loadData = async () => {
    try {
      const [port, strats] = await Promise.all([
        getPortfolio(userId),
        getStrategies(userId),
      ]);
      setPortfolio(port);
      setStrategies(strats);
      if (strats.length > 0) setSelectedStrategy(strats[0]);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  useEffect(() => { loadData(); }, []);

  const handleScan = async () => {
    if (!selectedStrategy || !scanTicker) return;
    setScanning(true);
    setScanResult(null);
    try {
      const result = await scanPortfolio(userId, scanTicker, selectedStrategy.id);
      setScanResult(result);
    } catch (e: any) {
      alert("Scan error: " + e.message);
    }
    setScanning(false);
  };

  const handleExecuteTrade = async () => {
    if (!scanResult) return;
    setExecuting(true);
    try {
      const quote = await getQuote(scanResult.ticker);
      const tradeShares = Math.floor(
        (portfolio.cash * (selectedStrategy?.risk_settings?.position_size_pct || 20) / 100) / quote.price
      );
      if (tradeShares < 1) {
        alert("Insufficient cash for this trade.");
        setExecuting(false);
        return;
      }

      const result = await executeTrade(userId, {
        ticker: scanResult.ticker,
        action: scanResult.recommendation,
        shares: tradeShares,
        price: quote.price,
        reason: scanResult.reason,
      });

      if (result.xp_result?.xp_awarded) {
        setXpToast(result.xp_result.xp_awarded);
        if (result.xp_result.leveled_up) {
          setLevelUpInfo({ level: result.xp_result.level, name: result.xp_result.level_name });
        }
      }

      setScanResult(null);
      await loadData();
    } catch (e: any) {
      alert("Trade error: " + e.message);
    }
    setExecuting(false);
  };

  const handleCoachReview = async () => {
    setCoachLoading(true);
    setCoachReview("");
    try {
      const stream = await apiStream("/coach/review", {
        user_id: userId,
        portfolio: {
          positions: portfolio?.positions || [],
          cash: portfolio?.cash || 0,
          total_return_pct: portfolio?.total_return_pct || 0,
        },
        strategy: selectedStrategy || {},
      });
      let text = "";
      await readStream(stream, (chunk) => {
        text += chunk;
        setCoachReview(text);
      });
    } catch {}
    setCoachLoading(false);
  };

  if (loading) {
    return (
      <div className="flex min-h-[80vh] items-center justify-center">
        <Loader2 size={24} className="animate-spin text-blue-500" />
      </div>
    );
  }

  // Check if user has run a backtest (required to unlock)
  const hasBacktest = localStorage.getItem("ql_backtest_run") === "true" || portfolio?.exists;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      {xpToast && <XPToast amount={xpToast} onDone={() => setXpToast(null)} />}
      {levelUpInfo && <LevelUpOverlay level={levelUpInfo.level} levelName={levelUpInfo.name} onDone={() => setLevelUpInfo(null)} />}

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Paper Portfolio</h1>
        <p className="mt-1 text-gray-400">Trade with virtual $10,000 using your Edge strategy.</p>
      </div>

      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 space-y-6">
          {/* Portfolio stats */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#2a3045] bg-[#131720] p-4">
              <div className="text-xs text-gray-500 mb-1">Total Value</div>
              <div className="text-2xl font-bold text-white">
                ${(portfolio?.total_value || 10000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="rounded-xl border border-[#2a3045] bg-[#131720] p-4">
              <div className="text-xs text-gray-500 mb-1">Cash</div>
              <div className="text-2xl font-bold text-white">
                ${(portfolio?.cash || 10000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="rounded-xl border border-[#2a3045] bg-[#131720] p-4">
              <div className="text-xs text-gray-500 mb-1">Return</div>
              <div className={`text-2xl font-bold ${(portfolio?.total_return_pct || 0) >= 0 ? "text-green-400" : "text-red-400"}`}>
                {(portfolio?.total_return_pct || 0) >= 0 ? "+" : ""}{(portfolio?.total_return_pct || 0).toFixed(2)}%
              </div>
            </div>
          </div>

          {/* Scan with Edge */}
          <div className="rounded-xl border border-[#2a3045] bg-[#131720] p-5">
            <h3 className="mb-4 font-semibold text-white">Scan with My Edge</h3>
            <div className="flex gap-3 mb-4">
              <div>
                <label className="mb-1 block text-xs text-gray-500">Strategy</label>
                {strategies.length === 0 ? (
                  <div className="text-sm text-gray-500">
                    <Link href="/edge" className="text-blue-400 hover:underline">Build an Edge first →</Link>
                  </div>
                ) : (
                  <select
                    value={selectedStrategy?.id || ""}
                    onChange={(e) => setSelectedStrategy(strategies.find((s) => s.id === e.target.value))}
                    className="rounded-lg bg-[#1c2132] px-3 py-2 text-sm text-white border border-[#2a3045] focus:border-blue-500 focus:outline-none"
                  >
                    {strategies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Ticker</label>
                <input
                  value={scanTicker}
                  onChange={(e) => setScanTicker(e.target.value.toUpperCase())}
                  className="w-24 rounded-lg bg-[#1c2132] px-3 py-2 text-sm font-mono text-white border border-[#2a3045] focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="flex items-end">
                <button
                  onClick={handleScan}
                  disabled={scanning || !selectedStrategy}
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
                "border-[#2a3045] bg-[#1c2132]"
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <span className="text-lg font-bold text-white">{scanResult.ticker}</span>
                    <span className={`rounded px-2 py-0.5 text-sm font-bold ${
                      scanResult.recommendation === "BUY" ? "bg-green-500/20 text-green-400" :
                      scanResult.recommendation === "SELL" ? "bg-red-500/20 text-red-400" :
                      "bg-gray-500/20 text-gray-400"
                    }`}>
                      {scanResult.recommendation}
                    </span>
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
                      Execute Paper Trade
                    </button>
                  )}
                </div>
                <p className="text-sm text-gray-300">{scanResult.reason}</p>
                {scanResult.indicators && (
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-gray-500">
                    {scanResult.indicators.rsi && <span>RSI: <strong className="text-gray-300">{scanResult.indicators.rsi}</strong></span>}
                    {scanResult.indicators.close && <span>Price: <strong className="text-gray-300">${scanResult.indicators.close}</strong></span>}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Holdings table */}
          {(portfolio?.positions || []).length > 0 && (
            <div className="rounded-xl border border-[#2a3045] bg-[#131720] p-5">
              <h3 className="mb-4 font-semibold text-white">Holdings</h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#2a3045] text-xs text-gray-500">
                    <th className="pb-2 text-left">Ticker</th>
                    <th className="pb-2 text-right">Shares</th>
                    <th className="pb-2 text-right">Avg Cost</th>
                    <th className="pb-2 text-right">Current</th>
                    <th className="pb-2 text-right">P&L</th>
                  </tr>
                </thead>
                <tbody>
                  {portfolio.positions.map((p: any) => (
                    <tr key={p.ticker} className="border-b border-[#1c2132]">
                      <td className="py-2 font-bold text-white">{p.ticker}</td>
                      <td className="py-2 text-right text-gray-300">{p.shares}</td>
                      <td className="py-2 text-right font-mono text-gray-400">${p.avg_cost}</td>
                      <td className="py-2 text-right font-mono text-white">${p.current_price}</td>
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
          {(portfolio?.equity_curve || []).length > 1 && (
            <div className="rounded-xl border border-[#2a3045] bg-[#131720] p-5">
              <h3 className="mb-4 font-semibold text-white">Portfolio Value Over Time</h3>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={portfolio.equity_curve}>
                    <defs>
                      <linearGradient id="port_grad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3045" />
                    <XAxis dataKey="date" tick={{ fill: "#6b7280", fontSize: 10 }} />
                    <YAxis tick={{ fill: "#6b7280", fontSize: 10 }} width={60} tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`} />
                    <Tooltip contentStyle={{ background: "#1c2132", border: "1px solid #2a3045", borderRadius: "8px", fontSize: "12px" }}
                      formatter={(v) => [`$${Number(v).toLocaleString()}`, "Value"]} />
                    <Area type="monotone" dataKey="value" stroke="#10b981" fill="url(#port_grad)" strokeWidth={2} dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Trade history */}
          {(portfolio?.trades || []).length > 0 && (
            <div className="rounded-xl border border-[#2a3045] bg-[#131720] p-5">
              <h3 className="mb-4 font-semibold text-white">Trade History</h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#2a3045] text-xs text-gray-500">
                    <th className="pb-2 text-left">Date</th>
                    <th className="pb-2 text-left">Ticker</th>
                    <th className="pb-2 text-left">Action</th>
                    <th className="pb-2 text-right">Shares</th>
                    <th className="pb-2 text-right">Price</th>
                    <th className="pb-2 text-right">P&L</th>
                  </tr>
                </thead>
                <tbody>
                  {portfolio.trades.slice(0, 20).map((t: any, i: number) => (
                    <tr key={i} className="border-b border-[#1c2132] text-xs">
                      <td className="py-1.5 text-gray-500">{t.executed_at.split("T")[0]}</td>
                      <td className="py-1.5 font-bold text-white">{t.ticker}</td>
                      <td className="py-1.5">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${t.action === "BUY" ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                          {t.action}
                        </span>
                      </td>
                      <td className="py-1.5 text-right text-gray-300">{t.shares}</td>
                      <td className="py-1.5 text-right font-mono text-white">${t.price}</td>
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

        {/* Right: Coach panel */}
        <div className="space-y-4">
          <div className="rounded-xl border border-blue-500/20 bg-[#131720] p-5">
            <div className="mb-3 flex items-center gap-2">
              <Bot size={16} className="text-blue-400" />
              <h3 className="font-semibold text-white">Coach Review</h3>
            </div>
            <button
              onClick={handleCoachReview}
              disabled={coachLoading}
              className="mb-3 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600/20 border border-blue-500/30 py-2 text-sm font-medium text-blue-400 transition hover:bg-blue-600/30"
            >
              {coachLoading ? <Loader2 size={14} className="animate-spin" /> : "Get Coach Review"}
            </button>
            {coachReview && (
              <div className="text-xs text-gray-300 leading-relaxed"><MarkdownText text={coachReview} /></div>
            )}
          </div>

          <div className="rounded-xl border border-[#2a3045] bg-[#131720] p-4 text-xs text-gray-500">
            <div className="font-medium text-gray-400 mb-2">Starting Capital</div>
            <div className="text-xl font-bold text-white">$10,000</div>
            <div className="mt-3 font-medium text-gray-400 mb-2">Positions Value</div>
            <div className="text-white">${(portfolio?.positions_value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          </div>
        </div>
      </div>

      <CoachChat context={{ portfolio_return: portfolio?.total_return_pct, strategy: selectedStrategy }} />
    </div>
  );
}

function MarkdownText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((line, i) => {
        if (line.startsWith("### ") || line.startsWith("## ") || line.startsWith("# "))
          return <p key={i} className="font-bold text-white">{line.replace(/^#+\s/, "")}</p>;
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
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i} className="font-semibold text-white">{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={i} className="italic">{part.slice(1, -1)}</em>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={i} className="rounded bg-[#2a3045] px-1 font-mono text-xs text-blue-300">{part.slice(1, -1)}</code>;
    return part;
  });
}
