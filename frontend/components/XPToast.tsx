"use client";

import { useEffect, useState } from "react";

interface XPToastProps {
  amount: number;
  onDone?: () => void;
}

export default function XPToast({ amount, onDone }: XPToastProps) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
      onDone?.();
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div className="animate-xp-pop pointer-events-none fixed bottom-8 right-8 z-50 flex items-center gap-1.5 rounded-full bg-yellow-400 px-4 py-2 text-sm font-bold text-black shadow-lg">
      +{amount} XP ✓
    </div>
  );
}

interface LevelUpOverlayProps {
  level: number;
  levelName: string;
  onDone: () => void;
}

export function LevelUpOverlay({ level, levelName, onDone }: LevelUpOverlayProps) {
  useEffect(() => {
    const timer = setTimeout(onDone, 3000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="animate-bounce-in text-center">
        <div className="text-6xl">🏆</div>
        <div className="mt-4 text-4xl font-bold text-yellow-400">Level Up!</div>
        <div className="mt-2 text-2xl font-semibold text-white">Level {level} — {levelName}</div>
        <div className="mt-4 text-gray-400">New content unlocked</div>
      </div>
    </div>
  );
}
