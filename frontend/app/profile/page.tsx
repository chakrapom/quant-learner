"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Shield, Grid3X3, Crosshair, Sigma, RefreshCw, Check, Pencil, Trash2, Plus, Loader2 } from "lucide-react";
import { getUserId, PROFILE_COLORS, getLevelProgress } from "@/lib/user";
import { getUser, getSavedProfiles, activateSavedProfile, renameSavedProfile, deleteSavedProfile } from "@/lib/api";
import { BADGES_META } from "@/lib/badges";

const PROFILE_ICONS: Record<string, React.ReactNode> = {
  guardian: <Shield size={32} />,
  architect: <Grid3X3 size={32} />,
  hunter: <Crosshair size={32} />,
  quant: <Sigma size={32} />,
};

const PROFILE_NAMES: Record<string, string> = {
  guardian: "The Guardian",
  architect: "The Architect",
  hunter: "The Hunter",
  quant: "The Quant",
};

const LEVELS = [
  { level: 1, name: "Learner", min: 0 },
  { level: 2, name: "Analyst", min: 201 },
  { level: 3, name: "Strategist", min: 501 },
  { level: 4, name: "Portfolio Manager", min: 1001 },
  { level: 5, name: "Quant", min: 2001 },
];

export default function ProfilePage() {
  const [user, setUser] = useState<any>(null);
  const [savedProfiles, setSavedProfiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [activating, setActivating] = useState<string | null>(null);

  const userId = getUserId();

  const loadAll = async () => {
    const [u, profiles] = await Promise.all([
      getUser(userId).catch(() => null),
      getSavedProfiles(userId).catch(() => []),
    ]);
    setUser(u);
    setSavedProfiles(profiles);
    setLoading(false);
  };

  useEffect(() => { loadAll(); }, []);

  const handleActivate = async (profileId: string) => {
    setActivating(profileId);
    try {
      await activateSavedProfile(userId, profileId);
      await loadAll();
    } catch {}
    setActivating(null);
  };

  const handleRename = async (profileId: string) => {
    if (!editingName.trim()) return;
    await renameSavedProfile(userId, profileId, editingName.trim());
    setEditingId(null);
    await loadAll();
  };

  const handleDelete = async (profileId: string) => {
    if (!confirm("Delete this saved profile?")) return;
    await deleteSavedProfile(userId, profileId);
    await loadAll();
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-gray-500"><Loader2 size={20} className="animate-spin" /></div>;
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center text-gray-500">
        <p>No profile found.</p>
        <Link href="/quiz" className="mt-4 text-blue-400 hover:underline">Take the quiz →</Link>
      </div>
    );
  }

  const lvl = getLevelProgress(user.xp);
  const profileColor = PROFILE_COLORS[user.profile_type] || "#3b82f6";
  const badges: string[] = user.badges || [];
  const labCompletions: string[] = user.lab_completions || [];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold" style={{ color: "var(--fg)" }}>Your Profile</h1>

      <div className="grid grid-cols-3 gap-6">
        {/* Left */}
        <div className="col-span-1 space-y-4">
          {/* Active profile card */}
          <div
            className="rounded-xl border p-6 text-center"
            style={{ borderColor: `${profileColor}40`, background: `${profileColor}10` }}
          >
            <div
              className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full border-2"
              style={{ borderColor: profileColor, color: profileColor, background: `${profileColor}20` }}
            >
              {user.profile_type ? PROFILE_ICONS[user.profile_type] : "?"}
            </div>
            <div className="text-lg font-bold" style={{ color: "var(--fg)" }}>
              {user.profile_type ? PROFILE_NAMES[user.profile_type] : "No Profile"}
            </div>
            <div className="mt-1 text-sm" style={{ color: profileColor }}>
              Level {lvl.level} — {lvl.levelName}
            </div>
            <div className="mt-3 text-2xl font-bold text-yellow-400">{user.xp} XP</div>
            <div className="mt-1 text-xs text-gray-500">{user.xp_to_next ? `${user.xp_to_next} XP to next level` : "Max level"}</div>
            <Link
              href="/quiz"
              className="mt-4 flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] py-2 text-xs text-gray-400 transition hover:text-[var(--fg)] hover:border-blue-500/50"
            >
              <Plus size={12} /> New Profile (retake quiz)
            </Link>
          </div>

          {/* Saved profiles */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-3 text-xs font-medium uppercase tracking-wide text-gray-500">Saved Profiles</div>
            {savedProfiles.length === 0 ? (
              <p className="text-xs text-gray-600">No saved profiles yet. Retake the quiz to create one.</p>
            ) : (
              <div className="space-y-2">
                {savedProfiles.map(p => {
                  const c = PROFILE_COLORS[p.profile_type] || "#3b82f6";
                  const isEditing = editingId === p.id;
                  return (
                    <div
                      key={p.id}
                      className={`rounded-lg border p-3 transition ${p.is_active ? "border-blue-500/40 bg-blue-500/5" : "border-[var(--border)]"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span style={{ color: c }}>{PROFILE_ICONS[p.profile_type]}</span>
                          {isEditing ? (
                            <input
                              autoFocus
                              value={editingName}
                              onChange={e => setEditingName(e.target.value)}
                              onKeyDown={e => { if (e.key === "Enter") handleRename(p.id); if (e.key === "Escape") setEditingId(null); }}
                              onBlur={() => handleRename(p.id)}
                              className="min-w-0 flex-1 rounded bg-[var(--card)] border border-blue-500 px-2 py-0.5 text-xs focus:outline-none"
                              style={{ color: "var(--fg)" }}
                            />
                          ) : (
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate" style={{ color: "var(--fg)" }}>{p.name}</div>
                              <div className="text-[10px] text-gray-500">{PROFILE_NAMES[p.profile_type]}</div>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {p.is_active ? (
                            <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-[10px] font-medium text-blue-400">Active</span>
                          ) : (
                            <button
                              onClick={() => handleActivate(p.id)}
                              disabled={activating === p.id}
                              className="rounded p-1 text-gray-500 hover:text-green-400 transition"
                              title="Set as active"
                            >
                              {activating === p.id ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                            </button>
                          )}
                          <button
                            onClick={() => { setEditingId(p.id); setEditingName(p.name); }}
                            className="rounded p-1 text-gray-500 hover:text-blue-400 transition"
                            title="Rename"
                          >
                            <Pencil size={12} />
                          </button>
                          {!p.is_active && (
                            <button
                              onClick={() => handleDelete(p.id)}
                              className="rounded p-1 text-gray-500 hover:text-red-400 transition"
                              title="Delete"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Level progress */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-3 text-xs font-medium uppercase tracking-wide text-gray-500">Level Progress</div>
            <div className="space-y-2">
              {LEVELS.map((l) => (
                <div key={l.level} className={`flex items-center gap-3 ${l.level === lvl.level ? "opacity-100" : "opacity-40"}`}>
                  <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${l.level <= lvl.level ? "bg-yellow-400 text-black" : "bg-[var(--card)] text-gray-500"}`}>
                    {l.level}
                  </div>
                  <div className="flex-1">
                    <div className="text-xs font-medium" style={{ color: "var(--fg)" }}>{l.name}</div>
                    <div className="text-[10px] text-gray-600">{l.min} XP</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right */}
        <div className="col-span-2 space-y-5">
          {/* Badges */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-4 text-xs font-medium uppercase tracking-wide text-gray-500">
              Badges — {badges.length} earned
            </div>
            <div className="grid grid-cols-3 gap-3">
              {Object.entries(BADGES_META).map(([key, meta]) => {
                const earned = badges.includes(key);
                return (
                  <div
                    key={key}
                    className={`rounded-xl border p-3 text-center transition ${
                      earned ? "border-yellow-400/30 bg-yellow-400/10" : "border-[var(--border)] bg-[var(--card)] opacity-40"
                    }`}
                  >
                    <div className="text-2xl mb-1">{meta.icon}</div>
                    <div className="text-xs font-semibold" style={{ color: "var(--fg)" }}>{meta.name}</div>
                    <div className="mt-0.5 text-[10px] text-gray-500">{meta.description}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Stats */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-4 text-xs font-medium uppercase tracking-wide text-gray-500">Stats</div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-gray-500">Login Streak</div>
                <div className="text-xl font-bold" style={{ color: "var(--fg)" }}>{user.streak_days || 0} days</div>
              </div>
              <div>
                <div className="text-gray-500">Lab Metrics Explored</div>
                <div className="text-xl font-bold" style={{ color: "var(--fg)" }}>{labCompletions.length} / 5</div>
              </div>
              <div>
                <div className="text-gray-500">Badges Earned</div>
                <div className="text-xl font-bold" style={{ color: "var(--fg)" }}>{badges.length}</div>
              </div>
              <div>
                <div className="text-gray-500">Total XP</div>
                <div className="text-xl font-bold text-yellow-400">{user.xp}</div>
              </div>
            </div>
          </div>

          {/* Lab progress */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-4 text-xs font-medium uppercase tracking-wide text-gray-500">Lab Progress</div>
            <div className="space-y-2">
              {[
                { id: "rsi", label: "RSI", level: 1 },
                { id: "bb", label: "Bollinger Bands", level: 1 },
                { id: "macd", label: "MACD", level: 2 },
                { id: "ma_cross", label: "Moving Average Crossover", level: 2 },
                { id: "volume", label: "Volume Spike", level: 3 },
              ].map((m) => {
                const done = labCompletions.includes(m.id);
                const unlocked = lvl.level >= m.level;
                return (
                  <div key={m.id} className="flex items-center justify-between text-sm">
                    <span className={done ? "" : unlocked ? "text-gray-400" : "text-gray-600"} style={done ? { color: "var(--fg)" } : {}}>
                      {m.label}
                    </span>
                    <span className={`rounded px-2 py-0.5 text-xs ${done ? "bg-green-500/20 text-green-400" : unlocked ? "bg-[var(--card)] text-gray-500" : "bg-[var(--card)] text-gray-600"}`}>
                      {done ? "✓ Explored" : unlocked ? "Available" : `Lv.${m.level}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
