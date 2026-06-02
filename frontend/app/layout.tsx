import type { Metadata } from "next";
import "./globals.css";
import NavBar from "@/components/NavBar";

export const metadata: Metadata = {
  title: "QuantLearner — Learn the game. Build your edge.",
  description: "A gamified trading strategy coach. Assess your profile, build your Edge, backtest it, and run a paper portfolio.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0a0d14] antialiased">
        <NavBar />
        <main>{children}</main>
      </body>
    </html>
  );
}
