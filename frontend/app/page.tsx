"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getUserId, PROFILE_COLORS } from "@/lib/user";
import { createUser, getDashboard } from "@/lib/api";
import { Shield, Grid3X3, Crosshair, Sigma, ArrowRight, TrendingUp, Activity, Calendar } from "lucide-react";

const PROFILE_ICONS: Record<string, React.ReactNode> = {
  guardian: <Shield size={16} />,
  architect: <Grid3X3 size={16} />,
  hunter: <Crosshair size={16} />,
  quant: <Sigma size={16} />,
};

export default function Home() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      const id = getUserId();
      try {
        await createUser(id);
        const data = await getDashboard(id);
        setDashboard(data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[80vh] items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  if (!dashboard?.profile_type) return <LandingPage />;
  return <Dashboard dashboard={dashboard} />;
}

function LandingPage() {
  return (
    <div className="flex min-h-[90vh] flex-col items-center justify-center px-4 text-center">
      <div className="animate-fade-in max-w-2xl">
        <div className="mb-6 inline-block rounded-full bg-blue-600/20 px-4 py-1.5 text-sm font-medium text-blue-400">
          Gamified Trading Coach
        </div>
        <h1 className="mb-4 text-5xl font-bold leading-tight text-white">
          Learn the game.<br />
          <span className="text-blue-500">Build your edge.</span>
        </h1>
        <p className="mb-8 text-lg text-gray-400">
          Get assessed, build a real trading strategy using live market metrics,
          backtest it against historical data, and run a paper portfolio — guided by AI.
        </p>

        <div className="mb-10 grid grid-cols-3 gap-4 text-sm text-gray-400">
          {[
            { emoji: "🎯", title: "ASSESS", desc: "Discover your trader profile" },
            { emoji: "🔨", title: "BUILD", desc: "Create your personal Strategy" },
            { emoji: "📈", title: "TRADE", desc: "Run a paper portfolio" },
          ].map((s) => (
            <div key={s.title} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="mb-1 text-2xl">{s.emoji}</div>
              <div className="font-medium text-white">{s.title}</div>
              <div>{s.desc}</div>
            </div>
          ))}
        </div>

        <Link
          href="/quiz"
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-8 py-4 text-lg font-semibold text-white transition hover:bg-blue-500"
        >
          Find Your Trader Profile <ArrowRight size={20} />
        </Link>
        <p className="mt-4 text-sm text-gray-500">No signup required. Data stays in your browser.</p>

      </div>
    </div>
  );
}

function Dashboard({ dashboard }: { dashboard: any }) {
  const profileColor = PROFILE_COLORS[dashboard.profile_type] || "#3b82f6";
  const xpToNext = dashboard.xp_to_next || 0;
  const nextLevelXp = dashboard.next_level_xp;
  const lvlPct = nextLevelXp ? Math.min(100, ((dashboard.xp - (nextLevelXp - xpToNext)) / xpToNext) * 100) : 100;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Welcome back</h1>
          <div className="mt-1 flex items-center gap-2 text-gray-400">
            <span style={{ color: profileColor }}>{PROFILE_ICONS[dashboard.profile_type]}</span>
            <span>{dashboard.profile?.name || ""}</span>
          </div>
        </div>
        <div className="text-right">
          <div className="flex items-center gap-2 justify-end">
            <span className="text-yellow-400 font-bold text-lg">Lv.{dashboard.level}</span>
            <span className="text-gray-400">{dashboard.level_name}</span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <div className="h-2 w-32 overflow-hidden rounded-full bg-[#2a3045]">
              <div className="h-full rounded-full bg-yellow-400 transition-all" style={{ width: `${lvlPct}%` }} />
            </div>
            <span className="text-xs text-gray-500">{dashboard.xp} XP</span>
          </div>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-3 gap-4">
        <StatCard icon={<TrendingUp size={18} className="text-green-400" />} label="Edge Win Rate"
          value={dashboard.edge_win_rate != null ? `${dashboard.edge_win_rate}%` : "—"} />
        <StatCard icon={<Activity size={18} className="text-blue-400" />} label="Portfolio Return"
          value={dashboard.portfolio_return ? `${dashboard.portfolio_return > 0 ? "+" : ""}${dashboard.portfolio_return}%` : "—"}
          positive={dashboard.portfolio_return > 0} />
        <StatCard icon={<Calendar size={18} className="text-yellow-400" />} label="Day Streak"
          value={`${dashboard.streak_days || 0} days`} />
      </div>

      {dashboard.next_action && (
        <div className="mb-6 rounded-xl border border-blue-500/30 bg-blue-500/10 p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-blue-400 uppercase tracking-wide">Continue Your Journey</div>
              <div className="mt-1 text-white font-medium">{dashboard.next_action.label}</div>
            </div>
            <Link
              href={dashboard.next_action.href}
              className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-500"
            >
              {dashboard.next_action.cta} <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Daily Market Mood</div>
          <div className={`text-lg font-semibold ${dashboard.sp500_change >= 0 ? "text-green-400" : "text-red-400"}`}>
            {dashboard.sp500_label}
          </div>
          <div className="mt-2 text-sm text-gray-400">
            Open the Lab to see how your indicators respond to today&apos;s market.
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Quick Access</div>
          <div className="space-y-2">
            {[
              { href: "/lab", label: "📊 Lab" },
              { href: "/edge", label: "⚔️ Strategy Builder" },
              { href: "/backtest", label: "⏱ Backtest" },
              { href: "/portfolio", label: "💼 Portfolio" },
            ].map((l) => (
              <Link key={l.href} href={l.href}
                className="flex items-center justify-between rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-gray-300 transition hover:border-blue-500/50 hover:text-[var(--fg)]">
                {l.label}
                <ArrowRight size={12} className="text-gray-500" />
              </Link>
            ))}
          </div>
        </div>
      </div>

      {(dashboard.badges || []).length > 0 && (
        <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Badges</div>
          <div className="flex flex-wrap gap-2">
            {(dashboard.badges || []).map((b: string) => (
              <BadgePill key={b} badgeKey={b} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon, label, value, positive }: { icon: React.ReactNode; label: string; value: string; positive?: boolean }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex items-center gap-2 mb-1">{icon}<span className="text-xs text-gray-500">{label}</span></div>
      <div className={`text-2xl font-bold ${positive === undefined ? "text-white" : positive ? "text-green-400" : "text-red-400"}`}>
        {value}
      </div>
    </div>
  );
}

function BadgePill({ badgeKey }: { badgeKey: string }) {
  const names: Record<string, string> = {
    first_signal: "🔦 First Signal", edge_forged: "⚔️ Edge Forged", time_traveler: "⏱ Time Traveler",
    optimizer: "⚙️ Optimizer", market_beater: "📈 Market Beater", goes_live: "🚀 Goes Live",
    risk_manager: "🛡 Risk Manager", consistent: "🔥 Consistent", all_rounder: "⭐ All-Rounder",
    level_2: "🏆 Analyst", level_3: "🏆 Strategist", level_4: "🏆 Portfolio Mgr", level_5: "🏆 Quant",
  };
  return (
    <span className="rounded-full bg-[var(--card)] px-3 py-1 text-xs font-medium text-gray-300 border border-[var(--border)]">
      {names[badgeKey] || badgeKey}
    </span>
  );
}
