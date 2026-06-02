"use client";

const KEY = "ql_user_id";

export function getUserId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
  }
  return id;
}

export function setUserId(id: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, id);
}

export const PROFILE_COLORS: Record<string, string> = {
  guardian: "#14b8a6",
  architect: "#3b82f6",
  hunter: "#f97316",
  quant: "#a855f7",
};

export const LEVEL_COLORS: Record<number, string> = {
  1: "#64748b",
  2: "#3b82f6",
  3: "#8b5cf6",
  4: "#f59e0b",
  5: "#facc15",
};

export function getLevelProgress(xp: number): { level: number; levelName: string; progress: number; current: number; next: number } {
  const levels = [
    { level: 1, name: "Learner", min: 0, max: 200 },
    { level: 2, name: "Analyst", min: 201, max: 500 },
    { level: 3, name: "Strategist", min: 501, max: 1000 },
    { level: 4, name: "Portfolio Manager", min: 1001, max: 2000 },
    { level: 5, name: "Quant", min: 2001, max: 99999 },
  ];

  for (let i = levels.length - 1; i >= 0; i--) {
    if (xp >= levels[i].min) {
      const lvl = levels[i];
      const next = levels[i + 1];
      if (!next) return { level: 5, levelName: "Quant", progress: 100, current: xp, next: xp };
      const progress = ((xp - lvl.min) / (next.min - lvl.min)) * 100;
      return { level: lvl.level, levelName: lvl.name, progress: Math.min(progress, 100), current: xp, next: next.min };
    }
  }
  return { level: 1, levelName: "Learner", progress: (xp / 201) * 100, current: xp, next: 201 };
}
