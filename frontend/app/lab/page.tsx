"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ReferenceLine, AreaChart, Area, BarChart, Bar, ComposedChart,
} from "recharts";
import { getChart, getLabStats, awardXP } from "@/lib/api";
import { apiStream, readStream } from "@/lib/api";
import { getUserId, PROFILE_COLORS } from "@/lib/user";
import { Lock, Plus, Bot, Loader2, RefreshCw } from "lucide-react";
import CoachChat from "@/components/CoachChat";
import XPToast, { LevelUpOverlay } from "@/components/XPToast";
import GlossaryTooltip from "@/components/GlossaryTooltip";
import NextStep from "@/components/NextStep";

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}

function Slider({ label, value, min, max, step = 1, onChange }: SliderProps) {
  return (
    <div className="mb-4">
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-gray-400">{label}</span>
        <span className="font-semibold text-white">{value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-[var(--border)] accent-blue-500"
      />
      <div className="mt-0.5 flex justify-between text-[10px] text-gray-600">
        <span>{min}</span><span>{max}</span>
      </div>
    </div>
  );
}

function StatBar({ signalCount, winRate, avgReturn }: { signalCount: number; winRate: number; avgReturn: number }) {
  return (
    <div className="flex gap-6 rounded-lg bg-[var(--card)] px-4 py-2.5 text-sm">
      <div><span className="text-gray-500">Signals: </span><span className="font-semibold text-white">{signalCount}</span></div>
      <div><span className="text-gray-500">Win Rate: </span>
        <span className={`font-semibold ${winRate >= 50 ? "text-green-400" : "text-red-400"}`}>{winRate}%</span>
      </div>
      <div><span className="text-gray-500">Avg Return: </span>
        <span className={`font-semibold ${avgReturn >= 0 ? "text-green-400" : "text-red-400"}`}>{avgReturn > 0 ? "+" : ""}{avgReturn}%</span>
      </div>
    </div>
  );
}

function CoachHint({ text, loading }: { text: string; loading: boolean }) {
  if (!text && !loading) return null;
  return (
    <div className="mt-3 flex items-start gap-2 rounded-lg bg-blue-600/10 border border-blue-500/20 px-3 py-2.5 text-sm text-blue-200">
      <Bot size={15} className="mt-0.5 shrink-0 text-blue-400" />
      <span className="leading-relaxed">
        {loading ? <span className="animate-pulse text-blue-400">Coach is thinking...</span> : text}
      </span>
    </div>
  );
}

export default function LabPage() {
  const [userLevel, setUserLevel] = useState(1);
  const [hasStrategy, setHasStrategy] = useState(false);
  const [hasBacktest, setHasBacktest] = useState(false);
  const [xpToast, setXpToast] = useState<number | null>(null);
  const [levelUpInfo, setLevelUpInfo] = useState<{ level: number; name: string } | null>(null);

  useEffect(() => {
    const id = getUserId();
    import("@/lib/api").then(({ getUser, getStrategies }) => {
      getUser(id).then((u) => setUserLevel(u.level)).catch(() => {});
      getStrategies(id).then((s) => setHasStrategy(s.length > 0)).catch(() => {});
    });
    setHasBacktest(localStorage.getItem("ql_backtest_run") === "true");
  }, []);

  const handleAddToEdge = (indicator: string, params: object) => {
    const stored = localStorage.getItem("ql_edge_rules") || "[]";
    const rules = JSON.parse(stored);
    rules.push({ indicator, params, source: "lab" });
    localStorage.setItem("ql_edge_rules", JSON.stringify(rules));
    alert(`Added ${indicator.toUpperCase()} to your Strategy draft. Visit the Strategy Builder to configure.`);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      {xpToast && <XPToast amount={xpToast} onDone={() => setXpToast(null)} />}
      {levelUpInfo && (
        <LevelUpOverlay level={levelUpInfo.level} levelName={levelUpInfo.name} onDone={() => setLevelUpInfo(null)} />
      )}

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">The Lab</h1>
        <p className="mt-1 text-gray-400">Tune indicators live and see the effect on real market data. Learn by doing.</p>
      </div>

      <NextStep page="lab" hasStrategy={hasStrategy} hasBacktest={hasBacktest} />

      <div className="mb-8" />

      <div className="space-y-8">
        <MetricCard title="RSI — Relative Strength Index" glossaryTerm="RSI" indicator="rsi" level={1} userLevel={userLevel} onAddToStrategy={handleAddToEdge} onXP={(amt, lvl) => { setXpToast(amt); if (lvl) setLevelUpInfo(lvl); }} />
        <MetricCard title="Bollinger Bands" glossaryTerm="Bollinger Bands" indicator="bb" level={1} userLevel={userLevel} onAddToStrategy={handleAddToEdge} onXP={(amt, lvl) => { setXpToast(amt); if (lvl) setLevelUpInfo(lvl); }} />
        <MetricCard title="MACD" glossaryTerm="MACD" indicator="macd" level={2} userLevel={userLevel} onAddToStrategy={handleAddToEdge} onXP={(amt, lvl) => { setXpToast(amt); if (lvl) setLevelUpInfo(lvl); }} />
        <MetricCard title="Moving Average Crossover" indicator="ma_cross" level={2} userLevel={userLevel} onAddToStrategy={handleAddToEdge} onXP={(amt, lvl) => { setXpToast(amt); if (lvl) setLevelUpInfo(lvl); }} />
        <MetricCard title="Volume Spike" indicator="volume" level={3} userLevel={userLevel} onAddToStrategy={handleAddToEdge} onXP={(amt, lvl) => { setXpToast(amt); if (lvl) setLevelUpInfo(lvl); }} />
      </div>

      <CoachChat />
    </div>
  );
}

function MetricCard({
  title, glossaryTerm, indicator, level, userLevel, onAddToStrategy, onXP,
}: {
  title: string; glossaryTerm?: string; indicator: string; level: number; userLevel: number;
  onAddToStrategy: (ind: string, params: object) => void;
  onXP: (amt: number, lvlUp?: { level: number; name: string } | null) => void;
}) {
  const locked = userLevel < level;
  const [ticker, setTicker] = useState("AAPL");
  const [tickerInput, setTickerInput] = useState("AAPL");
  const [chartData, setChartData] = useState<any[]>([]);
  const [stats, setStats] = useState({ signal_count: 0, win_rate: 0, avg_return: 0, buy_signals: [], sell_signals: [] });
  const [coachHint, setCoachHint] = useState("");
  const [coachLoading, setCoachLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  // Indicator-specific params
  const [rsiOversold, setRsiOversold] = useState(30);
  const [rsiOverbought, setRsiOverbought] = useState(70);
  const [bbPeriod, setBbPeriod] = useState(20);
  const [bbStd, setBbStd] = useState(2.0);
  const [macdFast, setMacdFast] = useState(12);
  const [macdSlow, setMacdSlow] = useState(26);
  const [macdSignal, setMacdSignal] = useState(9);
  const [volMultiplier, setVolMultiplier] = useState(2.0);
  const [shortMa, setShortMa] = useState(10);
  const [longMa, setLongMa] = useState(50);

  const getParams = useCallback(() => {
    switch (indicator) {
      case "rsi": return { oversold: rsiOversold, overbought: rsiOverbought, rsi_period: 14 };
      case "bb": return { bb_period: bbPeriod, bb_std: bbStd };
      case "macd": return { macd_fast: macdFast, macd_slow: macdSlow, macd_signal: macdSignal };
      case "volume": return { multiplier: volMultiplier };
      case "ma_cross": return { short_ma: shortMa, long_ma: longMa };
      default: return {};
    }
  }, [indicator, rsiOversold, rsiOverbought, bbPeriod, bbStd, macdFast, macdSlow, macdSignal, volMultiplier, shortMa, longMa]);

  const fetchData = useCallback(async (t: string) => {
    if (locked) return;
    setLoading(true);
    const params = getParams();
    const chartParams: Record<string, string | number> = {};
    if (indicator === "rsi") { chartParams.rsi_period = 14; }
    if (indicator === "bb") { chartParams.bb_period = bbPeriod; chartParams.bb_std = bbStd; }
    if (indicator === "macd") { chartParams.macd_fast = macdFast; chartParams.macd_slow = macdSlow; chartParams.macd_signal = macdSignal; }
    if (indicator === "ma_cross") { chartParams.short_ma = shortMa; chartParams.long_ma = longMa; }

    try {
      const [chartResult, statsResult] = await Promise.all([
        getChart(t, chartParams),
        getLabStats(t, indicator, params),
      ]);
      setChartData(chartResult.data || []);
      setStats(statsResult);

      // Award XP on first use
      if (!hasInteracted) {
        setHasInteracted(true);
        const userId = getUserId();
        const xpResult = await awardXP(userId, "lab_first_use", { metric: indicator });
        if (xpResult.xp_awarded > 0) {
          onXP(xpResult.xp_awarded, xpResult.leveled_up ? { level: xpResult.level, name: xpResult.level_name } : null);
        }
        // Award first signal badge check
        awardXP(userId, "lab_first_use", { metric: "first_signal_check" }).catch(() => {});
      }

    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  }, [locked, indicator, getParams, hasInteracted, bbPeriod, bbStd, macdFast, macdSlow, macdSignal, shortMa, longMa]);

  const fetchCoachHint = useCallback(async () => {
    setCoachLoading(true);
    setCoachHint("");
    try {
      const stream = await apiStream("/coach/hint", {
        user_id: getUserId(),
        indicator,
        params: getParams(),
        stats,
      });
      let hint = "";
      await readStream(stream, (chunk) => { hint += chunk; setCoachHint(hint); });
    } catch {}
    setCoachLoading(false);
  }, [indicator, getParams, stats]);

  useEffect(() => {
    if (!locked) fetchData(ticker);
  }, [ticker, rsiOversold, rsiOverbought, bbPeriod, bbStd, macdFast, macdSlow, macdSignal, volMultiplier, shortMa, longMa]);

  const signalDates = new Set([
    ...(stats.buy_signals || []).map((s: any) => s.date),
    ...(stats.sell_signals || []).map((s: any) => s.date),
  ]);

  // Mark signals on chart data
  const chartWithSignals = chartData.map((d: any) => {
    const isBuy = (stats.buy_signals || []).some((s: any) => s.date === d.date);
    const isSell = (stats.sell_signals || []).some((s: any) => s.date === d.date);
    return { ...d, buySignal: isBuy ? d.close : null, sellSignal: isSell ? d.close : null };
  });

  if (locked) {
    return (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-lg font-semibold text-white">
            {glossaryTerm ? <GlossaryTooltip term={glossaryTerm}>{title}</GlossaryTooltip> : title}
          </h3>
          <div className="flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-400 border border-amber-500/20">
            <Lock size={12} /> Unlock at Level {level}
          </div>
        </div>
        <div className="mt-4 flex items-center justify-center h-32 rounded-lg bg-[var(--card)] border border-dashed border-[var(--border)]">
          <div className="text-center text-gray-500">
            <Lock size={24} className="mx-auto mb-2 opacity-50" />
            <p className="text-sm">Reach Level {level} to unlock this playground</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white">
          {glossaryTerm ? <GlossaryTooltip term={glossaryTerm}>{title}</GlossaryTooltip> : title}
        </h3>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            <input
              value={tickerInput}
              onChange={(e) => setTickerInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === "Enter" && setTicker(tickerInput)}
              className="w-20 rounded-lg bg-[var(--card)] px-2 py-1 text-sm font-mono text-white border border-[var(--border)] focus:border-blue-500 focus:outline-none"
              placeholder="AAPL"
            />
            <button
              onClick={() => setTicker(tickerInput)}
              className="rounded-lg bg-[var(--card)] px-2 py-1 text-gray-400 hover:text-[var(--fg)] border border-[var(--border)] hover:border-blue-500/50 transition"
            >
              <RefreshCw size={13} />
            </button>
          </div>
          <button
            onClick={() => onAddToStrategy(indicator, getParams())}
            className="flex items-center gap-1 rounded-lg bg-blue-600/20 border border-blue-500/30 px-3 py-1.5 text-xs font-medium text-blue-400 hover:bg-blue-600/30 transition"
          >
            <Plus size={12} /> Add to Strategy
          </button>
        </div>
      </div>

      {/* Sliders */}
      <div className="mb-4 grid grid-cols-2 gap-x-6">
        {indicator === "rsi" && (
          <>
            <Slider label="Oversold Threshold" value={rsiOversold} min={20} max={45} onChange={setRsiOversold} />
            <Slider label="Overbought Threshold" value={rsiOverbought} min={55} max={80} onChange={setRsiOverbought} />
          </>
        )}
        {indicator === "bb" && (
          <>
            <Slider label="Period (days)" value={bbPeriod} min={10} max={30} onChange={setBbPeriod} />
            <Slider label="Std Dev Width" value={bbStd} min={1.0} max={3.0} step={0.1} onChange={setBbStd} />
          </>
        )}
        {indicator === "macd" && (
          <>
            <Slider label="Fast Period" value={macdFast} min={8} max={15} onChange={setMacdFast} />
            <Slider label="Slow Period" value={macdSlow} min={20} max={30} onChange={setMacdSlow} />
            <Slider label="Signal Period" value={macdSignal} min={7} max={12} onChange={setMacdSignal} />
          </>
        )}
        {indicator === "volume" && (
          <Slider label="Spike Multiplier (vs 20d avg)" value={volMultiplier} min={1.5} max={4.0} step={0.1} onChange={setVolMultiplier} />
        )}
        {indicator === "ma_cross" && (
          <>
            <Slider label="Short MA Period" value={shortMa} min={5} max={20} onChange={setShortMa} />
            <Slider label="Long MA Period" value={longMa} min={30} max={100} onChange={setLongMa} />
          </>
        )}
      </div>

      {/* Stats bar */}
      <div className="mb-4">
        <StatBar signalCount={stats.signal_count} winRate={stats.win_rate} avgReturn={stats.avg_return} />
      </div>

      {/* Chart */}
      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 size={24} className="animate-spin text-blue-500" />
        </div>
      ) : chartData.length > 0 ? (
        <div>
          <PriceChart data={chartWithSignals} indicator={indicator} />
          {(indicator === "rsi" || indicator === "macd") && (
            <SubChart data={chartData} indicator={indicator} params={getParams()} />
          )}
        </div>
      ) : (
        <div className="flex h-48 items-center justify-center text-gray-500">
          Enter a ticker and press Enter to load data
        </div>
      )}

      {/* Coach hint — on demand only */}
      <div className="mt-3">
        {!coachHint && !coachLoading && (
          <button
            onClick={fetchCoachHint}
            disabled={chartData.length === 0}
            className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 transition disabled:opacity-40"
          >
            <Bot size={13} /> Ask Coach about this indicator
          </button>
        )}
        <CoachHint text={coachHint} loading={coachLoading} />
        {coachHint && (
          <button onClick={() => setCoachHint("")} className="mt-1 text-[10px] text-gray-600 hover:text-gray-400 transition">
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

function PriceChart({ data, indicator }: { data: any[]; indicator: string }) {
  const last = data.length > 0 ? data.slice(-60) : [];
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={last} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#2a3045" />
          <XAxis dataKey="date" hide />
          <YAxis domain={["auto", "auto"]} tick={{ fill: "#6b7280", fontSize: 10 }} width={50} />
          <Tooltip
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "12px" }}
            labelStyle={{ color: "#9ca3af" }}
            cursor={{ stroke: "#3b82f6", strokeWidth: 1, strokeDasharray: "4 2" }}
          />
          <Line type="monotone" dataKey="close" stroke="#3b82f6" dot={false} strokeWidth={1.5} name="Price" />
          {(indicator === "bb") && (
            <>
              <Line type="monotone" dataKey="bb_upper" stroke="#a855f7" dot={false} strokeWidth={1} strokeDasharray="4 2" name="BB Upper" />
              <Line type="monotone" dataKey="bb_lower" stroke="#a855f7" dot={false} strokeWidth={1} strokeDasharray="4 2" name="BB Lower" />
            </>
          )}
          {indicator === "ma_cross" && (
            <>
              <Line type="monotone" dataKey="ma_short" stroke="#f97316" dot={false} strokeWidth={1.5} name="Short MA" />
              <Line type="monotone" dataKey="ma_long" stroke="#14b8a6" dot={false} strokeWidth={1.5} name="Long MA" />
            </>
          )}
          {/* Buy/sell signals as scatter dots */}
          <Line type="monotone" dataKey="buySignal" stroke="#10b981" dot={{ fill: "#10b981", r: 4 }} activeDot={false} strokeWidth={0} name="Buy" />
          <Line type="monotone" dataKey="sellSignal" stroke="#f43f5e" dot={{ fill: "#f43f5e", r: 4 }} activeDot={false} strokeWidth={0} name="Sell" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function SubChart({ data, indicator, params }: { data: any[]; indicator: string; params: any }) {
  const last = data.slice(-60);
  if (indicator === "rsi") {
    return (
      <div className="mt-2 h-24 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={last} margin={{ top: 0, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a3045" />
            <XAxis dataKey="date" hide />
            <YAxis domain={[0, 100]} tick={{ fill: "#6b7280", fontSize: 10 }} width={30} />
            <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "11px" }} cursor={{ stroke: "#3b82f6", strokeWidth: 1, strokeDasharray: "4 2" }} />
            <ReferenceLine y={params.oversold || 30} stroke="#10b981" strokeDasharray="4 2" />
            <ReferenceLine y={params.overbought || 70} stroke="#f43f5e" strokeDasharray="4 2" />
            <Line type="monotone" dataKey="rsi" stroke="#facc15" dot={false} strokeWidth={1.5} name="RSI" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    );
  }
  if (indicator === "macd") {
    return (
      <div className="mt-2 h-24 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={last} margin={{ top: 0, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a3045" />
            <XAxis dataKey="date" hide />
            <YAxis tick={{ fill: "#6b7280", fontSize: 10 }} width={40} />
            <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "11px" }} cursor={{ stroke: "#3b82f6", strokeWidth: 1, strokeDasharray: "4 2" }} />
            <Bar dataKey="macd_hist" fill="#3b82f6" opacity={0.6} name="Histogram" />
            <Line type="monotone" dataKey="macd" stroke="#3b82f6" dot={false} strokeWidth={1.5} name="MACD" />
            <Line type="monotone" dataKey="macd_signal" stroke="#f97316" dot={false} strokeWidth={1.5} name="Signal" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    );
  }
  return null;
}
