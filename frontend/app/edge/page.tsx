"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Plus, Trash2, AlertTriangle, ArrowRight, Lock, Bot, Loader2, Save } from "lucide-react";
import { getUserId, PROFILE_COLORS } from "@/lib/user";
import { getUser, saveStrategy, updateStrategy, getStrategies, awardXP } from "@/lib/api";
import { apiStream, readStream } from "@/lib/api";
import CoachChat from "@/components/CoachChat";
import XPToast, { LevelUpOverlay } from "@/components/XPToast";
import GlossaryTooltip from "@/components/GlossaryTooltip";
import NextStep from "@/components/NextStep";

type BuyRuleType = "rsi_below" | "price_touches_lower_bb" | "volume_spike" | "macd_cross_above" | "ma_cross_above" | "stoch_oversold" | "williams_r_oversold" | "atr_breakout" | "obv_rising";
type SellRuleType = "rsi_above" | "price_touches_upper_bb" | "macd_cross_below" | "ma_cross_below" | "take_profit" | "stoch_overbought" | "williams_r_overbought";

interface Rule {
  id: string;
  type: string;
  params: Record<string, number>;
  label: string;
}

const BUY_RULE_OPTIONS: { type: BuyRuleType; label: string; defaultParams: Record<string, number>; minLevel?: number }[] = [
  { type: "rsi_below", label: "RSI below threshold", defaultParams: { threshold: 30 } },
  { type: "price_touches_lower_bb", label: "Price touches lower Bollinger Band", defaultParams: {} },
  { type: "volume_spike", label: "Volume spike above average", defaultParams: { multiplier: 2.0 }, minLevel: 3 },
  { type: "macd_cross_above", label: "MACD crosses above signal line", defaultParams: {}, minLevel: 2 },
  { type: "ma_cross_above", label: "Short MA crosses above long MA", defaultParams: {}, minLevel: 2 },
  { type: "stoch_oversold", label: "Stochastic %K oversold", defaultParams: { threshold: 20 }, minLevel: 3 },
  { type: "williams_r_oversold", label: "Williams %R oversold", defaultParams: { threshold: -80 }, minLevel: 3 },
  { type: "atr_breakout", label: "ATR breakout (volatility burst)", defaultParams: { multiplier: 1.5 }, minLevel: 4 },
  { type: "obv_rising", label: "OBV rising above its SMA", defaultParams: {}, minLevel: 4 },
];

const SELL_RULE_OPTIONS: { type: SellRuleType; label: string; defaultParams: Record<string, number>; minLevel?: number }[] = [
  { type: "rsi_above", label: "RSI above threshold", defaultParams: { threshold: 70 } },
  { type: "price_touches_upper_bb", label: "Price touches upper Bollinger Band", defaultParams: {} },
  { type: "macd_cross_below", label: "MACD crosses below signal line", defaultParams: {}, minLevel: 2 },
  { type: "ma_cross_below", label: "Short MA crosses below long MA", defaultParams: {}, minLevel: 2 },
  { type: "take_profit", label: "Price up X% from entry (take profit)", defaultParams: { pct: 10 } },
  { type: "stoch_overbought", label: "Stochastic %K overbought", defaultParams: { threshold: 80 }, minLevel: 3 },
  { type: "williams_r_overbought", label: "Williams %R overbought", defaultParams: { threshold: -20 }, minLevel: 3 },
];

function ruleLabel(type: string, params: Record<string, number>): string {
  switch (type) {
    case "rsi_below": return `RSI < ${params.threshold}`;
    case "rsi_above": return `RSI > ${params.threshold}`;
    case "price_touches_lower_bb": return "Price ≤ Lower BB";
    case "price_touches_upper_bb": return "Price ≥ Upper BB";
    case "volume_spike": return `Volume ≥ ${params.multiplier}× avg`;
    case "macd_cross_above": return "MACD ↑ Signal";
    case "macd_cross_below": return "MACD ↓ Signal";
    case "ma_cross_above": return "Short MA ↑ Long MA";
    case "ma_cross_below": return "Short MA ↓ Long MA";
    case "take_profit": return `Take Profit +${params.pct}%`;
    case "stoch_oversold": return `Stoch %K < ${params.threshold}`;
    case "stoch_overbought": return `Stoch %K > ${params.threshold}`;
    case "williams_r_oversold": return `Williams %R < ${params.threshold}`;
    case "williams_r_overbought": return `Williams %R > ${params.threshold}`;
    case "atr_breakout": return `ATR breakout ×${params.multiplier}`;
    case "obv_rising": return "OBV rising";
    default: return type;
  }
}

function complexityScore(buyRules: Rule[], sellRules: Rule[]): number {
  const total = buyRules.length + sellRules.length;
  if (total <= 1) return 1;
  if (total <= 2) return 2;
  if (total <= 4) return 3;
  if (total <= 6) return 4;
  return 5;
}

function riskLevel(stopLoss: number, takeProfit: number, buyRules: Rule[]): { label: string; color: string } {
  if (stopLoss >= 7 || takeProfit >= 20) return { label: "Aggressive", color: "#f43f5e" };
  if (stopLoss <= 3 && takeProfit <= 8) return { label: "Conservative", color: "#14b8a6" };
  return { label: "Balanced", color: "#3b82f6" };
}

export default function EdgePage() {
  const [user, setUser] = useState<any>(null);
  const [allStrategies, setAllStrategies] = useState<any[]>([]);
  const [edgeName, setEdgeName] = useState("My Strategy");
  const [buyRules, setBuyRules] = useState<Rule[]>([]);
  const [sellRules, setSellRules] = useState<Rule[]>([]);
  const [buyLogic, setBuyLogic] = useState<"AND" | "OR">("AND");
  const [stopLoss, setStopLoss] = useState(5);
  const [takeProfit, setTakeProfit] = useState(10);
  const [maxPositions, setMaxPositions] = useState(3);
  const [positionSize, setPositionSize] = useState(20);
  const [savedStrategyId, setSavedStrategyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState("");
  const [coachText, setCoachText] = useState("");
  const [coachLoading, setCoachLoading] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [xpToast, setXpToast] = useState<number | null>(null);
  const [levelUpInfo, setLevelUpInfo] = useState<{ level: number; name: string } | null>(null);

  const loadStrategy = useCallback((s: any) => {
    setSavedStrategyId(s.id);
    setEdgeName(s.name);
    setBuyRules(s.buy_rules.map((r: any) => ({ ...r, id: Math.random().toString(), label: ruleLabel(r.type, r.params) })));
    setSellRules(s.sell_rules.map((r: any) => ({ ...r, id: Math.random().toString(), label: ruleLabel(r.type, r.params) })));
    if (s.risk_settings) {
      setStopLoss(s.risk_settings.stop_loss_pct || 5);
      setTakeProfit(s.risk_settings.take_profit_pct || 10);
      setMaxPositions(s.risk_settings.max_positions || 3);
      setPositionSize(s.risk_settings.position_size_pct || 20);
    }
    setBuyLogic("AND");
    setCoachText("");
    setSaveStatus("idle");
  }, []);

  const clearForm = useCallback(() => {
    setSavedStrategyId(null);
    setEdgeName("My Strategy");
    setBuyRules([]);
    setSellRules([]);
    setStopLoss(5);
    setTakeProfit(10);
    setMaxPositions(3);
    setPositionSize(20);
    setBuyLogic("AND");
    setCoachText("");
    setSaveStatus("idle");
  }, []);

  useEffect(() => {
    const id = getUserId();
    getUser(id).then((u) => {
      setUser(u);
      getStrategies(id).then((strategies) => {
        setAllStrategies(strategies);
        if (strategies.length > 0) loadStrategy(strategies[0]);
      });
    }).catch(() => {});
  }, []);

  // Validate warnings
  useEffect(() => {
    const w: string[] = [];
    const profile = user?.profile_type;

    if (stopLoss > 0 && takeProfit <= stopLoss) w.push("Take profit is less than or equal to stop loss — bad risk/reward.");

    setWarnings(w);
  }, [buyRules, sellRules, stopLoss, takeProfit, user]);

  const fetchCoachAssessment = async () => {
    if (!user || (buyRules.length === 0 && sellRules.length === 0)) return;
    setCoachLoading(true);
    setCoachText("");
    try {
      const stream = await apiStream("/coach/edge-assessment", {
        user_id: getUserId(),
        strategy: {
          buy_rules: buyRules,
          sell_rules: sellRules,
          risk_settings: { stop_loss_pct: stopLoss, take_profit_pct: takeProfit, position_size_pct: positionSize },
        },
      });
      let text = "";
      await readStream(stream, (chunk) => {
        text += chunk;
        setCoachText(text);
      });
    } catch {}
    setCoachLoading(false);
  };

  const addBuyRule = (type: BuyRuleType, defaultParams: Record<string, number>) => {
    setBuyRules((prev) => [...prev, { id: Math.random().toString(), type, params: { ...defaultParams }, label: ruleLabel(type, defaultParams) }]);
  };

  const addSellRule = (type: SellRuleType, defaultParams: Record<string, number>) => {
    setSellRules((prev) => [...prev, { id: Math.random().toString(), type, params: { ...defaultParams }, label: ruleLabel(type, defaultParams) }]);
  };

  const updateRuleParam = (id: string, key: string, value: number, isSell: boolean) => {
    const updater = (rules: Rule[]) =>
      rules.map((r) => r.id === id ? { ...r, params: { ...r.params, [key]: value }, label: ruleLabel(r.type, { ...r.params, [key]: value }) } : r);
    if (isSell) { setSellRules(updater); } else { setBuyRules(updater); }
  };

  const handleSave = async () => {
    if (buyRules.length === 0) { alert("Add at least one buy rule before saving."); return; }
    setSaving(true);
    try {
      const userId = getUserId();
      const strategyData = {
        name: edgeName,
        buy_rules: buyRules.map(({ id, label, ...r }) => r),
        sell_rules: sellRules.map(({ id, label, ...r }) => r),
        risk_settings: { stop_loss_pct: stopLoss, take_profit_pct: takeProfit, max_positions: maxPositions, position_size_pct: positionSize },
      };

      let result;
      if (savedStrategyId) {
        await updateStrategy(savedStrategyId, strategyData);
        result = { strategy_id: savedStrategyId, xp_result: null };
      } else {
        result = await saveStrategy(userId, strategyData);
        setSavedStrategyId(result.strategy_id);
      }

      if (result.xp_result?.xp_awarded) {
        setXpToast(result.xp_result.xp_awarded);
        if (result.xp_result.leveled_up) {
          setLevelUpInfo({ level: result.xp_result.level, name: result.xp_result.level_name });
        }
      }

      // Refresh strategy list
      const updated = await getStrategies(getUserId());
      setAllStrategies(updated);

      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 3000);
    } catch (e: any) {
      setSaveStatus("error");
      setSaveError(e.message || "Backend not reachable — is the server running?");
    }
    setSaving(false);
  };

  const userLevel = user?.level || 1;
  const complexity = complexityScore(buyRules, sellRules);
  const risk = riskLevel(stopLoss, takeProfit, buyRules);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      {xpToast && <XPToast amount={xpToast} onDone={() => setXpToast(null)} />}
      {levelUpInfo && <LevelUpOverlay level={levelUpInfo.level} levelName={levelUpInfo.name} onDone={() => setLevelUpInfo(null)} />}

      <div className="mb-4">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h1 className="text-2xl font-bold text-white">
              <GlossaryTooltip term="Edge Strategy">Strategy Builder</GlossaryTooltip>
            </h1>
            <p className="mt-1 text-gray-400">Build and save named strategies. Pick any in Backtest and Portfolio.</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={clearForm}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium text-gray-400 transition hover:text-[var(--fg)] hover:border-blue-500/50"
            >
              <Plus size={14} /> New Strategy
            </button>
          </div>
        </div>

        {/* Strategy selector + name + save row */}
        <div className="flex items-center gap-2 flex-wrap">
          {allStrategies.length > 0 && (
            <select
              value={savedStrategyId || ""}
              onChange={e => {
                const s = allStrategies.find(x => x.id === e.target.value);
                if (s) loadStrategy(s);
              }}
              className="rounded-lg bg-[var(--card)] border border-[var(--border)] px-3 py-2 text-sm focus:border-blue-500 focus:outline-none max-w-[180px]"
              style={{ color: "var(--fg)" }}
            >
              {!savedStrategyId && <option value="">— new strategy —</option>}
              {allStrategies.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          <input
            value={edgeName}
            onChange={e => setEdgeName(e.target.value)}
            placeholder="Strategy name…"
            className="rounded-lg bg-[var(--card)] px-3 py-2 text-sm font-semibold border border-[var(--border)] focus:border-blue-500 focus:outline-none w-44"
            style={{ color: "var(--fg)" }}
          />
          <button
            onClick={handleSave}
            disabled={saving || buyRules.length === 0}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-500 disabled:opacity-40"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {saving ? "Saving…" : savedStrategyId ? "Update" : "Save as New"}
          </button>
          {saveStatus === "saved" && <span className="text-xs text-green-400 font-medium">✓ Saved</span>}
          {saveStatus === "error" && <span className="text-xs text-red-400 font-medium" title={saveError}>✗ Save failed</span>}
          {savedStrategyId && (
            <Link href={`/backtest?strategy=${savedStrategyId}`} className="flex items-center gap-1.5 rounded-lg border border-blue-500/30 px-4 py-2 text-sm font-medium text-blue-400 transition hover:bg-blue-600/10">
              Backtest it <ArrowRight size={14} />
            </Link>
          )}
        </div>
      </div>

      <NextStep page="edge" hasStrategy={!!savedStrategyId} hasBacktest={typeof window !== "undefined" && localStorage.getItem("ql_backtest_run") === "true"} hasPortfolio={typeof window !== "undefined" && localStorage.getItem("ql_has_traded") === "true"} />

      <div className="grid grid-cols-3 gap-6">
        {/* Left: Rules builder */}
        <div className="col-span-2 space-y-6">
          {/* Buy conditions */}
          <RuleSection
            title="Buy Conditions"
            rules={buyRules}
            logic={buyLogic}
            onLogicChange={setBuyLogic}
            onRemove={(id) => setBuyRules((r) => r.filter((x) => x.id !== id))}
            onUpdateParam={(id, key, val) => updateRuleParam(id, key, val, false)}
            addOptions={BUY_RULE_OPTIONS}
            onAdd={(type, params) => addBuyRule(type as BuyRuleType, params)}
            userLevel={userLevel}
            color="green"
          />

          {/* Sell conditions */}
          <RuleSection
            title="Sell Conditions"
            rules={sellRules}
            logic="OR"
            onRemove={(id) => setSellRules((r) => r.filter((x) => x.id !== id))}
            onUpdateParam={(id, key, val) => updateRuleParam(id, key, val, true)}
            addOptions={SELL_RULE_OPTIONS}
            onAdd={(type, params) => addSellRule(type as SellRuleType, params)}
            userLevel={userLevel}
            color="red"
          />

          {/* Risk controls */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h3 className="mb-4 font-semibold text-white">Risk Controls</h3>
            <div className="grid grid-cols-2 gap-x-8 gap-y-4">
              <SliderField label="Stop Loss" value={stopLoss} min={0} max={50} unit="%" onChange={setStopLoss} />
              <SliderField label="Take Profit" value={takeProfit} min={1} max={200} unit="%" onChange={setTakeProfit} />
              <SliderField label="Max Open Positions" value={maxPositions} min={1} max={20} onChange={setMaxPositions} />
              <SliderField label="Position Size" value={positionSize} min={1} max={100} unit="% of portfolio" onChange={setPositionSize} />
            </div>
          </div>

          {/* Warnings */}
          {warnings.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-1">
              {warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2 text-sm text-amber-300">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {w}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Summary card */}
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sticky top-20">
            <div className="mb-4 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-gray-500">Complexity</span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <div key={n} className={`h-2 w-5 rounded-sm ${n <= complexity ? "bg-blue-500" : "bg-[#2a3045]"}`} />
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-500">Risk Level</span>
                <span className="font-medium" style={{ color: risk.color }}>{risk.label}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-500">Buy rules</span>
                <span className="text-white">{buyRules.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-500">Sell rules</span>
                <span className="text-white">{sellRules.length}</span>
              </div>
            </div>

            {/* Coach assessment — on demand */}
            <div className="mb-4">
              {!coachText && !coachLoading && (
                <button
                  onClick={fetchCoachAssessment}
                  disabled={buyRules.length === 0 && sellRules.length === 0}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600/10 border border-blue-500/20 py-2 text-xs font-medium text-blue-400 transition hover:bg-blue-600/20 disabled:opacity-40"
                >
                  <Bot size={12} /> Get Coach Assessment
                </button>
              )}
              {(coachText || coachLoading) && (
                <div className="rounded-lg bg-blue-600/10 border border-blue-500/20 px-3 py-2.5 text-xs text-blue-200 leading-relaxed">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5">
                      <Bot size={12} className="text-blue-400" />
                      <span className="font-medium text-blue-400">Coach</span>
                    </div>
                    {coachText && <button onClick={() => setCoachText("")} className="text-[10px] text-gray-600 hover:text-gray-400">Clear</button>}
                  </div>
                  {coachLoading ? <span className="animate-pulse">Thinking...</span> : coachText}
                </div>
              )}
            </div>

            <div className="pt-2">
              <p className="text-xs text-gray-600">Use the name field and Save button at the top to save your strategy.</p>
            </div>
          </div>
        </div>
      </div>

      <CoachChat context={{ strategy: { buy_rules: buyRules, sell_rules: sellRules } }} />
    </div>
  );
}

function RuleSection({
  title, rules, logic, onLogicChange, onRemove, onUpdateParam, addOptions, onAdd, userLevel, color,
}: {
  title: string; rules: Rule[]; logic?: string; onLogicChange?: (v: "AND" | "OR") => void;
  onRemove: (id: string) => void; onUpdateParam: (id: string, key: string, val: number) => void;
  addOptions: { type: string; label: string; defaultParams: Record<string, number>; minLevel?: number }[];
  onAdd: (type: string, params: Record<string, number>) => void;
  userLevel: number; color: "green" | "red";
}) {
  const borderColor = color === "green" ? "border-green-500/30" : "border-red-500/30";
  const titleColor = color === "green" ? "text-green-400" : "text-red-400";

  return (
    <div className={`rounded-xl border ${borderColor} bg-[var(--surface)] p-5`}>
      <div className="mb-4 flex items-center justify-between">
        <h3 className={`font-semibold ${titleColor}`}>{title}</h3>
        {onLogicChange && rules.length > 1 && (
          <div className="flex items-center gap-1 rounded-lg bg-[var(--card)] p-0.5">
            {(["AND", "OR"] as const).map((l) => (
              <button
                key={l}
                onClick={() => onLogicChange(l)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${logic === l ? "bg-blue-600 text-white" : "text-gray-400 hover:text-[var(--fg)]"}`}
              >
                {l}
              </button>
            ))}
          </div>
        )}
      </div>

      {rules.length === 0 && (
        <p className="mb-3 text-sm text-gray-600">No conditions set. Add one below.</p>
      )}

      <div className="space-y-2 mb-4">
        {rules.map((rule) => (
          <div key={rule.id} className="flex items-center justify-between rounded-lg bg-[var(--card)] px-3 py-2.5">
            <span className="text-sm font-medium text-white">{rule.label}</span>
            <div className="flex items-center gap-2">
              {/* Inline param editors */}
              {rule.type === "rsi_below" && (
                <input type="number" value={rule.params.threshold} min={20} max={50}
                  onChange={(e) => onUpdateParam(rule.id, "threshold", +e.target.value)}
                  className="w-14 rounded bg-[var(--bg)] px-2 py-1 text-xs text-white border border-[var(--border)]" />
              )}
              {rule.type === "rsi_above" && (
                <input type="number" value={rule.params.threshold} min={50} max={85}
                  onChange={(e) => onUpdateParam(rule.id, "threshold", +e.target.value)}
                  className="w-14 rounded bg-[var(--bg)] px-2 py-1 text-xs text-white border border-[var(--border)]" />
              )}
              {rule.type === "volume_spike" && (
                <input type="number" value={rule.params.multiplier} min={1.5} max={4} step={0.5}
                  onChange={(e) => onUpdateParam(rule.id, "multiplier", +e.target.value)}
                  className="w-16 rounded bg-[var(--bg)] px-2 py-1 text-xs text-white border border-[var(--border)]" />
              )}
              {rule.type === "take_profit" && (
                <input type="number" value={rule.params.pct} min={2} max={50}
                  onChange={(e) => onUpdateParam(rule.id, "pct", +e.target.value)}
                  className="w-14 rounded bg-[var(--bg)] px-2 py-1 text-xs text-white border border-[var(--border)]" />
              )}
              <button onClick={() => onRemove(rule.id)} className="text-gray-600 hover:text-red-400 transition">
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add rule dropdown */}
      <div className="flex flex-wrap gap-2">
        {addOptions.map((opt) => {
          const locked = opt.minLevel && userLevel < opt.minLevel;
          return (
            <button
              key={opt.type}
              onClick={() => !locked && onAdd(opt.type, opt.defaultParams)}
              disabled={!!locked}
              title={locked ? `Unlock at Level ${opt.minLevel}` : undefined}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                locked
                  ? "border border-dashed border-[var(--border)] text-gray-600 cursor-not-allowed"
                  : "border border-[var(--border)] text-gray-400 hover:border-blue-500/50 hover:text-[var(--fg)]"
              }`}
            >
              {locked ? <Lock size={10} /> : <Plus size={10} />}
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const SLIDER_GLOSSARY: Record<string, string> = {
  "Stop Loss": "Stop Loss",
  "Take Profit": "Take Profit",
  "Position Size": "Position Size",
};

function SliderField({ label, value, min, max, unit = "", onChange }: { label: string; value: number; min: number; max: number; unit?: string; onChange: (v: number) => void }) {
  const glossaryTerm = SLIDER_GLOSSARY[label];
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-gray-400">
          {glossaryTerm ? <GlossaryTooltip term={glossaryTerm}>{label}</GlossaryTooltip> : label}
        </span>
        <span className="font-semibold text-white">{value}{unit}</span>
      </div>
      <input type="range" min={min} max={max} value={value}
        onChange={(e) => onChange(+e.target.value)}
        className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-[var(--border)] accent-blue-500" />
    </div>
  );
}
