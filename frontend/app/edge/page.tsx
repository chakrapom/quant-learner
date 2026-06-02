"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Plus, Trash2, AlertTriangle, ArrowRight, Lock, Bot, Loader2, Save } from "lucide-react";
import { getUserId, PROFILE_COLORS } from "@/lib/user";
import { getUser, saveStrategy, updateStrategy, getStrategies, awardXP } from "@/lib/api";
import { apiStream, readStream } from "@/lib/api";
import CoachChat from "@/components/CoachChat";
import XPToast, { LevelUpOverlay } from "@/components/XPToast";

type BuyRuleType = "rsi_below" | "price_touches_lower_bb" | "volume_spike" | "macd_cross_above" | "ma_cross_above";
type SellRuleType = "rsi_above" | "price_touches_upper_bb" | "macd_cross_below" | "ma_cross_below" | "take_profit";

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
];

const SELL_RULE_OPTIONS: { type: SellRuleType; label: string; defaultParams: Record<string, number>; minLevel?: number }[] = [
  { type: "rsi_above", label: "RSI above threshold", defaultParams: { threshold: 70 } },
  { type: "price_touches_upper_bb", label: "Price touches upper Bollinger Band", defaultParams: {} },
  { type: "macd_cross_below", label: "MACD crosses below signal line", defaultParams: {}, minLevel: 2 },
  { type: "ma_cross_below", label: "Short MA crosses below long MA", defaultParams: {}, minLevel: 2 },
  { type: "take_profit", label: "Price up X% from entry (take profit)", defaultParams: { pct: 10 } },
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
  const [edgeName, setEdgeName] = useState("My Edge");
  const [buyRules, setBuyRules] = useState<Rule[]>([]);
  const [sellRules, setSellRules] = useState<Rule[]>([]);
  const [buyLogic, setBuyLogic] = useState<"AND" | "OR">("AND");
  const [stopLoss, setStopLoss] = useState(5);
  const [takeProfit, setTakeProfit] = useState(10);
  const [maxPositions, setMaxPositions] = useState(3);
  const [positionSize, setPositionSize] = useState(20);
  const [savedStrategyId, setSavedStrategyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [coachText, setCoachText] = useState("");
  const [coachLoading, setCoachLoading] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [xpToast, setXpToast] = useState<number | null>(null);
  const [levelUpInfo, setLevelUpInfo] = useState<{ level: number; name: string } | null>(null);

  useEffect(() => {
    const id = getUserId();
    getUser(id).then((u) => {
      setUser(u);
      // Load existing strategies
      getStrategies(id).then((strategies) => {
        if (strategies.length > 0) {
          const s = strategies[0];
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
        }
      });
    }).catch(() => {});
  }, []);

  // Validate warnings
  useEffect(() => {
    const w: string[] = [];
    const profile = user?.profile_type;

    if (takeProfit <= stopLoss) w.push("Take profit is less than or equal to stop loss — bad risk/reward.");
    if (profile === "guardian" && stopLoss < 3) w.push("Guardian profile: stop loss below 3% is risky. Consider widening.");
    if (profile === "architect" && stopLoss === 0) w.push("Architect profile: no stop loss set. Your system needs a floor.");
    if (profile === "hunter" && buyRules.length > 3 && stopLoss === 0) w.push("Hunter profile: 3+ open conditions without a stop loss — risky.");

    setWarnings(w);
  }, [buyRules, sellRules, stopLoss, takeProfit, user]);

  // Coach assessment on rule change
  useEffect(() => {
    if (buyRules.length === 0 && sellRules.length === 0) return;
    const timer = setTimeout(async () => {
      if (!user) return;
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
    }, 1500);
    return () => clearTimeout(timer);
  }, [buyRules, sellRules, stopLoss, takeProfit]);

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

      alert("Edge saved!");
    } catch (e: any) {
      alert("Error saving: " + e.message);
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

      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Edge Builder</h1>
          <p className="mt-1 text-gray-400">Build your personal trading strategy — called your Edge.</p>
        </div>
      </div>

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
          <div className="rounded-xl border border-[#2a3045] bg-[#131720] p-5">
            <h3 className="mb-4 font-semibold text-white">Risk Controls</h3>
            <div className="grid grid-cols-2 gap-x-8 gap-y-4">
              <SliderField label="Stop Loss" value={stopLoss} min={1} max={15} unit="%" onChange={setStopLoss} />
              <SliderField label="Take Profit" value={takeProfit} min={2} max={30} unit="%" onChange={setTakeProfit} />
              <SliderField label="Max Open Positions" value={maxPositions} min={1} max={5} onChange={setMaxPositions} />
              <SliderField label="Position Size" value={positionSize} min={5} max={50} unit="% of portfolio" onChange={setPositionSize} />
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
          <div className="rounded-xl border border-[#2a3045] bg-[#131720] p-5 sticky top-20">
            <div className="mb-4">
              <label className="mb-1 block text-xs text-gray-500">Edge Name</label>
              <input
                value={edgeName}
                onChange={(e) => setEdgeName(e.target.value)}
                className="w-full rounded-lg bg-[#1c2132] px-3 py-2 text-sm font-semibold text-white border border-[#2a3045] focus:border-blue-500 focus:outline-none"
              />
            </div>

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

            {/* Coach assessment */}
            {(coachText || coachLoading) && (
              <div className="mb-4 rounded-lg bg-blue-600/10 border border-blue-500/20 px-3 py-2.5 text-xs text-blue-200 leading-relaxed">
                <div className="flex items-center gap-1.5 mb-1">
                  <Bot size={12} className="text-blue-400" />
                  <span className="font-medium text-blue-400">Coach</span>
                </div>
                {coachLoading ? <span className="animate-pulse">Thinking...</span> : coachText}
              </div>
            )}

            <div className="space-y-2">
              <button
                onClick={handleSave}
                disabled={saving || buyRules.length === 0}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500 disabled:opacity-40"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                {savedStrategyId ? "Update Edge" : "Save Edge"}
              </button>

              {savedStrategyId && (
                <Link
                  href={`/backtest?strategy=${savedStrategyId}`}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-500/30 py-2.5 text-sm font-medium text-blue-400 transition hover:bg-blue-600/10"
                >
                  Run Backtest <ArrowRight size={14} />
                </Link>
              )}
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
    <div className={`rounded-xl border ${borderColor} bg-[#131720] p-5`}>
      <div className="mb-4 flex items-center justify-between">
        <h3 className={`font-semibold ${titleColor}`}>{title}</h3>
        {onLogicChange && rules.length > 1 && (
          <div className="flex items-center gap-1 rounded-lg bg-[#1c2132] p-0.5">
            {(["AND", "OR"] as const).map((l) => (
              <button
                key={l}
                onClick={() => onLogicChange(l)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${logic === l ? "bg-blue-600 text-white" : "text-gray-400 hover:text-white"}`}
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
          <div key={rule.id} className="flex items-center justify-between rounded-lg bg-[#1c2132] px-3 py-2.5">
            <span className="text-sm font-medium text-white">{rule.label}</span>
            <div className="flex items-center gap-2">
              {/* Inline param editors */}
              {rule.type === "rsi_below" && (
                <input type="number" value={rule.params.threshold} min={20} max={50}
                  onChange={(e) => onUpdateParam(rule.id, "threshold", +e.target.value)}
                  className="w-14 rounded bg-[#0a0d14] px-2 py-1 text-xs text-white border border-[#2a3045]" />
              )}
              {rule.type === "rsi_above" && (
                <input type="number" value={rule.params.threshold} min={50} max={85}
                  onChange={(e) => onUpdateParam(rule.id, "threshold", +e.target.value)}
                  className="w-14 rounded bg-[#0a0d14] px-2 py-1 text-xs text-white border border-[#2a3045]" />
              )}
              {rule.type === "volume_spike" && (
                <input type="number" value={rule.params.multiplier} min={1.5} max={4} step={0.5}
                  onChange={(e) => onUpdateParam(rule.id, "multiplier", +e.target.value)}
                  className="w-16 rounded bg-[#0a0d14] px-2 py-1 text-xs text-white border border-[#2a3045]" />
              )}
              {rule.type === "take_profit" && (
                <input type="number" value={rule.params.pct} min={2} max={50}
                  onChange={(e) => onUpdateParam(rule.id, "pct", +e.target.value)}
                  className="w-14 rounded bg-[#0a0d14] px-2 py-1 text-xs text-white border border-[#2a3045]" />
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
                  ? "border border-dashed border-[#2a3045] text-gray-600 cursor-not-allowed"
                  : "border border-[#2a3045] text-gray-400 hover:border-blue-500/50 hover:text-white"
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

function SliderField({ label, value, min, max, unit = "", onChange }: { label: string; value: number; min: number; max: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-gray-400">{label}</span>
        <span className="font-semibold text-white">{value}{unit}</span>
      </div>
      <input type="range" min={min} max={max} value={value}
        onChange={(e) => onChange(+e.target.value)}
        className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-[#2a3045] accent-blue-500" />
    </div>
  );
}
