"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Shield, Grid3X3, Crosshair, Sigma, ArrowRight, Sparkles, Save } from "lucide-react";
import { PROFILE_COLORS } from "@/lib/user";
import { awardXP, createSavedProfile } from "@/lib/api";
import { getUserId } from "@/lib/user";

const PROFILE_ICONS: Record<string, React.ReactNode> = {
  guardian: <Shield size={64} />,
  architect: <Grid3X3 size={64} />,
  hunter: <Crosshair size={64} />,
  quant: <Sigma size={64} />,
};

const PROFILE_DESCRIPTIONS: Record<string, string> = {
  guardian:
    "You approach markets the way a chess player approaches the board — deliberately. You don't chase, you don't panic, and you don't gamble. You build positions you believe in and hold them with conviction. Your greatest edge isn't a fancy indicator; it's patience while others overreact.",
  architect:
    "You're a systems thinker. You want a framework — a set of rules you can trust and execute without second-guessing yourself. You believe discipline beats talent, and your edge comes from following the plan when others abandon theirs. Data is your compass.",
  hunter:
    "You're in it for the hunt. You're drawn to momentum, opportunity, and the satisfaction of catching a move early. Your instincts are real, but they need structure to be repeatable. Your edge is speed — combined with just enough discipline to know when you're wrong.",
  quant:
    "You want to understand the machinery. You're not satisfied knowing that RSI works — you want to know *why*, under *what conditions*, with *what edge*. You'll over-engineer before you under-engineer. Your edge is rigor and the willingness to dig deep where others skim.",
};

export default function ProfileRevealPage() {
  const router = useRouter();
  const [result, setResult] = useState<any>(null);
  const [revealed, setRevealed] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const raw = localStorage.getItem("ql_profile_result");
    if (!raw) { router.push("/quiz"); return; }
    const data = JSON.parse(raw);
    setResult(data);
    setTimeout(() => setRevealed(true), 300);
    const userId = getUserId();
    awardXP(userId, "profile_reveal").catch(() => {});
  }, []);

  const handleSaveProfile = async () => {
    if (!profileName.trim() || !result) return;
    setSaving(true);
    try {
      const userId = getUserId();
      await createSavedProfile(userId, {
        name: profileName.trim(),
        profile_type: result.profile_type,
        quiz_answers: result.quiz_answers,
      });
      setSaved(true);
    } catch (e) {
      console.error(e);
    }
    setSaving(false);
  };

  if (!result) return null;

  const profileType = result.profile_type;
  const profile = result.profile;
  const color = PROFILE_COLORS[profileType] || "#3b82f6";

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-4 py-16 text-center"
      style={{ background: `radial-gradient(ellipse at center, ${color}15 0%, var(--bg) 70%)` }}
    >
      <div className={`transition-all duration-700 ${revealed ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"}`}>
        <div
          className="mx-auto mb-6 flex h-28 w-28 items-center justify-center rounded-full border-2"
          style={{ borderColor: color, color, backgroundColor: `${color}20` }}
        >
          {PROFILE_ICONS[profileType]}
        </div>

        <div className="mb-2 text-sm font-medium uppercase tracking-widest" style={{ color }}>
          Your Trader Profile
        </div>

        <h1 className="mb-6 text-5xl font-bold" style={{ color: "var(--fg)" }}>{profile?.name || profileType}</h1>

        <p className="mb-8 max-w-xl text-lg leading-relaxed text-gray-300">
          {PROFILE_DESCRIPTIONS[profileType] || profile?.description}
        </p>

        <div
          className="mx-auto mb-8 max-w-md rounded-xl border p-5"
          style={{ borderColor: `${color}40`, backgroundColor: `${color}10` }}
        >
          <div className="mb-1 flex items-center gap-2 justify-center">
            <Sparkles size={16} style={{ color }} />
            <span className="text-sm font-semibold" style={{ color }}>Your Suggested Starting Edge</span>
          </div>
          <p className="text-gray-300 text-sm mt-2">{profile?.starter_edge_hint}</p>
        </div>

        {/* Save profile with name */}
        <div className="mx-auto mb-8 max-w-sm">
          {saved ? (
            <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-5 py-3 text-sm text-green-400">
              ✓ Saved as <strong>&quot;{profileName}&quot;</strong> — find it under Your Profile
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
              <p className="text-xs text-gray-500 mb-3">Give this profile a name so you can save and switch between profiles later.</p>
              <div className="flex gap-2">
                <input
                  value={profileName}
                  onChange={e => setProfileName(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleSaveProfile()}
                  placeholder={`e.g. "My ${profile?.name || profileType} Mode"`}
                  className="flex-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  style={{ color: "var(--fg)" }}
                />
                <button
                  onClick={handleSaveProfile}
                  disabled={saving || !profileName.trim()}
                  className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-500 disabled:opacity-40"
                >
                  <Save size={14} /> {saving ? "…" : "Save"}
                </button>
              </div>
            </div>
          )}
        </div>

        {result.xp_result && (
          <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-yellow-400/10 px-4 py-2 text-sm font-medium text-yellow-400">
            +{result.xp_result.xp_awarded} XP earned
            {result.xp_result.leveled_up && " • Level Up!"}
          </div>
        )}

        <div>
          <Link
            href="/lab"
            className="inline-flex items-center gap-2 rounded-lg px-8 py-4 text-lg font-semibold text-white transition"
            style={{ backgroundColor: color }}
          >
            Start Building Your Strategy <ArrowRight size={20} />
          </Link>
          <p className="mt-4 text-sm text-gray-500">
            Explore the Lab → Build an Edge Strategy → Backtest it
          </p>
        </div>
      </div>
    </div>
  );
}
