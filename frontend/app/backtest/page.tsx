"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, ReferenceLine,
} from "recharts";
import { Play, TrendingUp, TrendingDown, Activity, AlertTriangle, Bot, Loader2 } from "lucide-react";
import { getUserId } from "@/lib/user";
import { getStrategies, runBacktest, awardXP } from "@/lib/api";
import { apiStream, readStream } from "@/lib/api";
import CoachChat from "@/components/CoachChat";
import XPToast, { LevelUpOverlay } from "@/components/XPToast";
import GlossaryTooltip from "@/components/GlossaryTooltip";
import NextStep from "@/components/NextStep";
import Link from "next/link";
import { Suspense } from "react";

function BacktestContent() {
  const searchParams = useSearchParams();
  const [strategies, setStrategies] = useState<any[]>([]);
  const [selectedStrategy, setSelectedStrategy] = useState<any>(null);
  const [ticker, setTicker] = useState("AAPL");
  const [dateRange, setDateRange] = useState("1y");
  const [results, setResults] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [coachDebrief, setCoachDebrief] = useState("");
  const [coachLoading, setCoachLoading] = useState(false);
  const [xpToast, setXpToast] = useState<number | null>(null);
  const [levelUpInfo, setLevelUpInfo] = useState<{ level: number; name: string } | null>(null);
  const [normalizeChart, setNormalizeChart] = useState(false);

  useEffect(() => {
    const id = getUserId();
    getStrategies(id).then((strats) => {
      setStrategies(strats);
      const stratId = searchParams.get("strategy");
      if (stratId) {
        const found = strats.find((s: any) => s.id === stratId);
        if (found) setSelectedStrategy(found);
      } else if (strats.length > 0) {
        setSelectedStrategy(strats[0]);
      }
    });
  }, []);

  const handleRun = async () => {
    if (!selectedStrategy) return;
    setRunning(true);
    setResults(null);
    setCoachDebrief("");

    try {
      const userId = getUserId();
      const res = await runBacktest({
        user_id: userId,
        ticker,
        date_range: dateRange,
        buy_rules: selectedStrategy.buy_rules,
        sell_rules: selectedStrategy.sell_rules,
        stop_loss_pct: selectedStrategy.risk_settings?.stop_loss_pct || 5,
        take_profit_pct: selectedStrategy.risk_settings?.take_profit_pct || 10,
        position_size_pct: selectedStrategy.risk_settings?.position_size_pct || 20,
        strategy_id: selectedStrategy.id,
      });

      setResults(res.results);

      if (res.xp_result?.xp_awarded) {
        setXpToast(res.xp_result.xp_awarded);
        if (res.xp_result.leveled_up) {
          setLevelUpInfo({ level: res.xp_result.level, name: res.xp_result.level_name });
        }
      }
    } catch (e: any) {
      alert("Backtest error: " + e.message);
    }
    setRunning(false);
  };

  const handleCoachDebrief = async () => {
    if (!results || !selectedStrategy) return;
    setCoachLoading(true);
    setCoachDebrief("");
    try {
      const stream = await apiStream("/coach/debrief", {
        user_id: getUserId(),
        results,
        strategy: selectedStrategy,
      });
      let text = "";
      await readStream(stream, (chunk) => {
        text += chunk;
        setCoachDebrief(text);
      });
    } catch {}
    setCoachLoading(false);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      {xpToast && <XPToast amount={xpToast} onDone={() => setXpToast(null)} />}
      {levelUpInfo && <LevelUpOverlay level={levelUpInfo.level} levelName={levelUpInfo.name} onDone={() => setLevelUpInfo(null)} />}

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Backtest Engine</h1>
        <p className="mt-1 text-gray-400">Test your Strategy against historical market data.</p>
      </div>

      <NextStep page="backtest" hasBacktest={results != null} hasPortfolio={typeof window !== "undefined" && localStorage.getItem("ql_has_traded") === "true"} />

      {/* Config */}
      <div className="mb-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="grid grid-cols-3 gap-4 mb-4">
          <div>
            <label className="mb-1 block text-xs text-gray-500">Strategy</label>
            {strategies.length === 0 ? (
              <div className="text-sm text-gray-500">
                No Strategy saved. <Link href="/edge" className="text-blue-400 hover:underline">Build one first →</Link>
              </div>
            ) : (
              <select
                value={selectedStrategy?.id || ""}
                onChange={(e) => setSelectedStrategy(strategies.find((s) => s.id === e.target.value))}
                className="w-full rounded-lg bg-[var(--card)] px-3 py-2 text-sm text-white border border-[var(--border)] focus:border-blue-500 focus:outline-none"
              >
                {strategies.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs text-gray-500">Ticker</label>
            <input
              value={ticker}
              onChange={(e) => setTicker(e.target.value.toUpperCase())}
              className="w-full rounded-lg bg-[var(--card)] px-3 py-2 text-sm font-mono text-white border border-[var(--border)] focus:border-blue-500 focus:outline-none"
              placeholder="AAPL"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-gray-500">Date Range</label>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="w-full rounded-lg bg-[var(--card)] px-3 py-2 text-sm text-white border border-[var(--border)] focus:border-blue-500 focus:outline-none"
            >
              <option value="3mo">3 Months</option>
              <option value="6mo">6 Months</option>
              <option value="1y">1 Year</option>
              <option value="2y">2 Years</option>
            </select>
          </div>
        </div>

        {selectedStrategy && (
          <div className="mb-4 rounded-lg bg-[var(--card)] px-3 py-2 text-xs text-gray-400">
            <span className="font-medium text-gray-300">{selectedStrategy.name}</span>
            {" · "}{selectedStrategy.buy_rules?.length || 0} buy rules
            {" · "}{selectedStrategy.sell_rules?.length || 0} sell rules
            {" · "}SL {selectedStrategy.risk_settings?.stop_loss_pct || 5}%
            {" · "}TP {selectedStrategy.risk_settings?.take_profit_pct || 10}%
          </div>
        )}

        <button
          onClick={handleRun}
          disabled={running || !selectedStrategy}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 font-medium text-white transition hover:bg-blue-500 disabled:opacity-40"
        >
          {running ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
          {running ? "Running..." : "Run Backtest"}
        </button>
      </div>

      {/* Results */}
      {results && (
        <div className="animate-fade-in space-y-6">
          {/* Stat cards */}
          <div className="grid grid-cols-3 gap-4">
            <StatCard
              label="Total Return" glossaryTerm="Total Return"
              value={`${results.total_return > 0 ? "+" : ""}${results.total_return}%`}
              positive={results.total_return > 0}
              icon={results.total_return > 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
            />
            <StatCard
              label="Max Drawdown" glossaryTerm="Max Drawdown"
              value={`-${results.max_drawdown}%`}
              positive={false}
              icon={<AlertTriangle size={16} />}
            />
            <StatCard
              label="Win Rate" glossaryTerm="Win Rate"
              value={`${results.win_rate}%`}
              positive={results.win_rate >= 50}
              icon={<TrendingUp size={16} />}
            />
          </div>
          <div className="grid grid-cols-3 gap-4 mt-4">
            <StatCard label="Sharpe Ratio" glossaryTerm="Sharpe Ratio" value={results.sharpe_ratio.toFixed(2)} icon={<Activity size={16} />} />
            <StatCard label="Sortino Ratio" glossaryTerm="Sortino Ratio" value={(results.sortino_ratio ?? 0).toFixed(2)} icon={<Activity size={16} />} />
            <StatCard label="Total Trades" glossaryTerm="Total Trades" value={String(results.total_trades)} icon={<Activity size={16} />} />
          </div>

          {/* S&P 500 comparison */}
          <div className={`rounded-xl border p-4 ${results.total_return > results.vs_sp500 ? "border-green-500/30 bg-green-500/10" : "border-red-500/30 bg-red-500/10"}`}>
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-300">
                Your Strategy: <strong className={results.total_return > 0 ? "text-green-400" : "text-red-400"}>
                  {results.total_return > 0 ? "+" : ""}{results.total_return}%
                </strong>
              </span>
              <span className="text-lg">{results.total_return > results.vs_sp500 ? "✓ Beat S&P 500" : "✗ Below S&P 500"}</span>
              <span className="text-gray-300">
                S&P 500: <strong className={results.vs_sp500 > 0 ? "text-green-400" : "text-red-400"}>
                  {results.vs_sp500 > 0 ? "+" : ""}{results.vs_sp500}%
                </strong>
              </span>
            </div>
          </div>

          {/* Equity curve */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold text-white">Portfolio Value</h3>
              <button
                onClick={() => setNormalizeChart(n => !n)}
                className={`rounded-lg border px-3 py-1 text-xs font-medium transition ${normalizeChart ? "border-blue-500 bg-blue-600/20 text-blue-400" : "border-[var(--border)] text-gray-500 hover:text-[var(--fg)]"}`}
              >
                {normalizeChart ? "Normalized (base 100)" : "Normalize"}
              </button>
            </div>
            <BacktestChart equityCurve={results.equity_curve} priceCurve={results.price_curve} spyReturn={results.vs_sp500} trades={results.trades || []} normalize={normalizeChart} ticker={ticker} />
          </div>

          {/* AI Coach Debrief — on demand */}
          <div className="rounded-xl border border-blue-500/20 bg-[var(--surface)] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot size={18} className="text-blue-400" />
                <h3 className="font-semibold text-white">Coach Debrief</h3>
              </div>
              {coachDebrief && <button onClick={() => setCoachDebrief("")} className="text-xs text-gray-500 hover:text-gray-300 transition">Clear</button>}
            </div>
            {!coachDebrief && !coachLoading && (
              <button
                onClick={handleCoachDebrief}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600/20 border border-blue-500/30 py-2.5 text-sm font-medium text-blue-400 transition hover:bg-blue-600/30"
              >
                <Bot size={14} /> Get Coach Debrief
              </button>
            )}
            {coachLoading && !coachDebrief && (
              <div className="flex items-center gap-2 text-sm text-blue-400">
                <Loader2 size={14} className="animate-spin" /> Analyzing results...
              </div>
            )}
            {coachDebrief && <div className="text-sm text-gray-300 leading-relaxed"><MarkdownText text={coachDebrief} /></div>}
          </div>

          {/* Trade log */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold text-white">Trade Log</h3>
              <span className="text-sm text-gray-500">{results.total_trades} trades</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-xs text-gray-500">
                    <th className="pb-2 text-left">Date</th>
                    <th className="pb-2 text-left">Action</th>
                    <th className="pb-2 text-right">Price</th>
                    <th className="pb-2 text-right">P&L</th>
                    <th className="pb-2 text-left pl-4">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {(results.trades || []).slice(0, 30).map((t: any, i: number) => (
                    <tr key={i} className="border-b border-[#1c2132] text-xs">
                      <td className="py-1.5 text-gray-400">{t.date}</td>
                      <td className="py-1.5">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${t.action === "BUY" ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                          {t.action}
                        </span>
                      </td>
                      <td className="py-1.5 text-right font-mono text-white">${t.price}</td>
                      <td className={`py-1.5 text-right font-mono ${t.pnl > 0 ? "text-green-400" : t.pnl < 0 ? "text-red-400" : "text-gray-500"}`}>
                        {t.pnl !== 0 ? `${t.pnl > 0 ? "+" : ""}$${t.pnl.toFixed(2)}` : "—"}
                      </td>
                      <td className="py-1.5 pl-4 text-gray-500">{t.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <CoachChat context={{ strategy: selectedStrategy }} />
    </div>
  );
}

function BuyDot(props: any) {
  const { cx, cy, value } = props;
  if (value == null) return null;
  return <polygon points={`${cx},${cy - 8} ${cx - 5},${cy + 3} ${cx + 5},${cy + 3}`} fill="#10b981" opacity={0.9} />;
}

function SellDot(props: any) {
  const { cx, cy, value } = props;
  if (value == null) return null;
  return <polygon points={`${cx},${cy + 8} ${cx - 5},${cy - 3} ${cx + 5},${cy - 3}`} fill="#f43f5e" opacity={0.9} />;
}

function BacktestChart({ equityCurve, priceCurve, spyReturn, trades, normalize, ticker }: {
  equityCurve: { date: string; value: number }[];
  priceCurve?: { date: string; price: number }[];
  spyReturn: number;
  trades: { date: string; action: string; price: number; pnl: number }[];
  normalize: boolean;
  ticker: string;
}) {
  const portBase = equityCurve[0]?.value || 10000;
  const priceBase = priceCurve?.[0]?.price || 1;
  const n = equityCurve.length;

  const tradeMap = new Map<string, string>();
  trades.forEach(t => tradeMap.set(t.date, t.action));

  const priceByDate = new Map((priceCurve || []).map(p => [p.date, p.price]));

  const data = equityCurve.map((p, i) => {
    const portVal = normalize ? (p.value / portBase) * 100 : p.value;
    const spyNorm = 100 + (spyReturn / 100) * 100 * (i / Math.max(n - 1, 1));
    const spyVal = normalize ? spyNorm : portBase * (spyNorm / 100);
    const rawPrice = priceByDate.get(p.date);
    const priceVal = rawPrice != null ? (normalize ? (rawPrice / priceBase) * 100 : rawPrice) : null;
    const action = tradeMap.get(p.date);
    return {
      date: p.date,
      portfolio: portVal,
      spy: Math.round(spyVal * 100) / 100,
      price: priceVal != null ? Math.round(priceVal * 100) / 100 : null,
      buySignal: action === "BUY" ? portVal : null,
      sellSignal: action === "SELL" ? portVal : null,
    };
  });

  const leftFmt = normalize
    ? (v: number) => `${v.toFixed(0)}`
    : (v: number) => `$${(v / 1000).toFixed(1)}k`;
  const rightFmt = normalize
    ? (v: number) => `${v.toFixed(0)}`
    : (v: number) => `$${v.toFixed(0)}`;

  const ttFmt = (v: unknown, name?: unknown) => {
    const num = Number(v);
    if (name === "buySignal") return [`${normalize ? num.toFixed(2) : `$${num.toLocaleString()}`}`, "BUY"];
    if (name === "sellSignal") return [`${normalize ? num.toFixed(2) : `$${num.toLocaleString()}`}`, "SELL"];
    if (name === "price") return [`$${num.toLocaleString()}`, ticker.toUpperCase()];
    const label = name === "portfolio" ? "Portfolio" : "S&P 500";
    return normalize ? [`${num.toFixed(2)}`, label] : [`$${num.toLocaleString()}`, label];
  };

  const buyCount = trades.filter(t => t.action === "BUY").length;
  const sellCount = trades.filter(t => t.action === "SELL").length;
  const hasPrice = data.some(d => d.price != null);

  return (
    <div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: hasPrice ? 56 : 8, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="date" tick={{ fill: "#6b7280", fontSize: 10 }} tickLine={false} interval={Math.floor(n / 6)} />
            <YAxis yAxisId="left" tick={{ fill: "#6b7280", fontSize: 10 }} tickLine={false} width={normalize ? 40 : 60} tickFormatter={leftFmt} domain={["auto", "auto"]} />
            {hasPrice && (
              <YAxis yAxisId="right" orientation="right" tick={{ fill: "#f59e0b", fontSize: 10 }} tickLine={false} width={50} tickFormatter={rightFmt} domain={["auto", "auto"]} />
            )}
            <Tooltip
              contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "12px" }}
              formatter={ttFmt}
              cursor={{ stroke: "#3b82f6", strokeWidth: 1, strokeDasharray: "4 2" }}
              filterNull
            />
            <Legend
              formatter={v => v === "portfolio" ? "Portfolio" : v === "spy" ? "S&P 500" : v === "price" ? ticker.toUpperCase() : v === "buySignal" ? `Buy (${buyCount})` : `Sell (${sellCount})`}
              wrapperStyle={{ fontSize: 11, paddingTop: 4 }}
            />
            <Line yAxisId="left" type="monotone" dataKey="portfolio" stroke="#3b82f6" strokeWidth={2} dot={false} name="portfolio" />
            <Line yAxisId="left" type="monotone" dataKey="spy" stroke="#6366f1" strokeWidth={1.5} dot={false} strokeDasharray="4 2" name="spy" />
            {hasPrice && <Line yAxisId="right" type="monotone" dataKey="price" stroke="#f59e0b" strokeWidth={1.5} dot={false} strokeDasharray="6 3" name="price" opacity={0.7} />}
            <Line yAxisId="left" type="monotone" dataKey="buySignal" stroke="#10b981" strokeWidth={0} dot={<BuyDot />} activeDot={false} name="buySignal" legendType="triangle" />
            <Line yAxisId="left" type="monotone" dataKey="sellSignal" stroke="#f43f5e" strokeWidth={0} dot={<SellDot />} activeDot={false} name="sellSignal" legendType="triangle" />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex items-center gap-4 text-xs text-gray-500">
        <span className="flex items-center gap-1"><span className="inline-block w-0 h-0 border-l-[5px] border-r-[5px] border-b-[8px] border-l-transparent border-r-transparent border-b-green-500" />Buy</span>
        <span className="flex items-center gap-1"><span className="inline-block w-0 h-0 border-l-[5px] border-r-[5px] border-t-[8px] border-l-transparent border-r-transparent border-t-red-500" />Sell</span>
        {hasPrice && <span className="flex items-center gap-1"><span className="inline-block w-6 border-t-2 border-dashed border-yellow-400" />{ticker.toUpperCase()} price (right axis)</span>}
      </div>
    </div>
  );
}


function StatCard({ label, value, positive, icon, glossaryTerm }: { label: string; value: string; positive?: boolean; icon?: React.ReactNode; glossaryTerm?: string }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="mb-1 flex items-center gap-2">
        <span className={positive === undefined ? "text-gray-400" : positive ? "text-green-400" : "text-red-400"}>
          {icon}
        </span>
        <span className="text-xs text-gray-500">
          {glossaryTerm ? <GlossaryTooltip term={glossaryTerm}>{label}</GlossaryTooltip> : label}
        </span>
      </div>
      <div className={`text-2xl font-bold ${positive === undefined ? "text-white" : positive ? "text-green-400" : "text-red-400"}`}>
        {value}
      </div>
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

export default function BacktestPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-gray-500">Loading...</div>}>
      <BacktestContent />
    </Suspense>
  );
}
