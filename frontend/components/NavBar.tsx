"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { getUserId, getLevelProgress, PROFILE_COLORS } from "@/lib/user";
import { getUser } from "@/lib/api";
import { Shield, Grid3X3, Crosshair, Sigma, User, Sun, Moon } from "lucide-react";

const PROFILE_ICONS: Record<string, React.ReactNode> = {
  guardian: <Shield size={14} />,
  architect: <Grid3X3 size={14} />,
  hunter: <Crosshair size={14} />,
  quant: <Sigma size={14} />,
};

export default function NavBar() {
  const pathname = usePathname();
  const [userData, setUserData] = useState<any>(null);
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const id = getUserId();
    if (id) {
      getUser(id).then(setUserData).catch(() => {});
    }
  }, [pathname]);

  const lvl = userData ? getLevelProgress(userData.xp) : null;
  const profileColor = userData?.profile_type ? PROFILE_COLORS[userData.profile_type] : "#3b82f6";

  const navLinks = [
    { href: "/lab", label: "Lab" },
    { href: "/edge", label: "Strategy" },
    { href: "/backtest", label: "Backtest" },
    { href: "/portfolio", label: "Portfolio" },
  ];

  const isHidden = pathname === "/quiz" || pathname === "/profile-reveal";
  if (isHidden) return null;

  return (
    <nav className="sticky top-0 z-50 border-b backdrop-blur-sm" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}>
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <span className="text-lg font-bold tracking-tight" style={{ color: "var(--fg)" }}>Quant<span className="text-blue-500">Learner</span></span>
        </Link>

        <div className="flex items-center gap-1">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                pathname.startsWith(link.href)
                  ? "bg-[var(--card)] text-[var(--fg)]"
                  : "text-gray-400 hover:text-[var(--fg)]"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-3">
          {lvl && (
            <div className="flex items-center gap-2">
              <div className="flex flex-col items-end">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-yellow-400">Lv.{lvl.level}</span>
                  <span className="text-xs text-gray-400">{lvl.levelName}</span>
                </div>
                <div className="mt-0.5 h-1.5 w-24 overflow-hidden rounded-full bg-[var(--border)]">
                  <div
                    className="h-full rounded-full bg-yellow-400 transition-all duration-500"
                    style={{ width: `${lvl.progress}%` }}
                  />
                </div>
              </div>
              <span className="text-xs text-gray-500">{userData.xp} XP</span>
            </div>
          )}

          {mounted && (
            <button
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--card)]"
              aria-label="Toggle theme"
            >
              {resolvedTheme === "dark"
                ? <Sun size={16} className="text-gray-400 hover:text-yellow-400" />
                : <Moon size={16} className="text-gray-500 hover:text-blue-500" />}
            </button>
          )}

          <Link href="/profile">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-full border-2 transition-all hover:scale-110"
              style={{ borderColor: profileColor, backgroundColor: profileColor + "22" }}
            >
              {userData?.profile_type ? (
                <span style={{ color: profileColor }}>{PROFILE_ICONS[userData.profile_type]}</span>
              ) : (
                <User size={14} className="text-gray-400" />
              )}
            </div>
          </Link>
        </div>
      </div>
    </nav>
  );
}
