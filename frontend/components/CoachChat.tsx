"use client";

import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, Send, Bot } from "lucide-react";
import { getUserId } from "@/lib/user";
import { apiStream, readStream } from "@/lib/api";

interface Message {
  role: "user" | "coach";
  content: string;
}

export default function CoachChat({ context = {} }: { context?: object }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;
    const userId = getUserId();
    const userMsg = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMsg }]);
    setLoading(true);

    try {
      const stream = await apiStream("/coach/chat", {
        user_id: userId,
        message: userMsg,
        context,
      });

      let coachMsg = "";
      setMessages((prev) => [...prev, { role: "coach", content: "" }]);

      await readStream(stream, (chunk) => {
        coachMsg += chunk;
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { role: "coach", content: coachMsg };
          return updated;
        });
      });
    } catch {
      setMessages((prev) => [...prev, { role: "coach", content: "Sorry, I'm having trouble connecting. Try again in a moment." }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-40 flex items-center gap-2 rounded-full bg-blue-600 px-4 py-3 text-sm font-medium text-white shadow-lg transition hover:bg-blue-500"
      >
        <MessageCircle size={18} />
        Coach
      </button>

      {open && (
        <div className="fixed bottom-20 right-6 z-40 flex h-[450px] w-[340px] flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <div className="flex items-center gap-2">
              <Bot size={18} className="text-blue-400" />
              <span className="text-sm font-semibold text-white">AI Coach</span>
            </div>
            <button onClick={() => setOpen(false)} className="text-gray-500 hover:text-white">
              <X size={16} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {messages.length === 0 && (
              <p className="text-center text-xs text-gray-500 mt-8">
                Ask me anything about your strategy, metrics, or trading concepts.
              </p>
            )}
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] rounded-xl px-3 py-2 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-blue-600 text-white"
                      : "bg-[var(--card)] text-gray-200"
                  }`}
                >
                  {msg.role === "coach" ? (
                    <MarkdownText text={msg.content} />
                  ) : (
                    msg.content
                  )}
                  {msg.role === "coach" && loading && i === messages.length - 1 && msg.content === "" && (
                    <span className="inline-flex gap-1">
                      <span className="animate-bounce">●</span>
                      <span className="animate-bounce [animation-delay:0.1s]">●</span>
                      <span className="animate-bounce [animation-delay:0.2s]">●</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <div className="border-t border-[var(--border)] p-3">
            <form
              onSubmit={(e) => { e.preventDefault(); sendMessage(); }}
              className="flex gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask your coach..."
                className="flex-1 rounded-lg bg-[var(--card)] px-3 py-2 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="rounded-lg bg-blue-600 px-3 py-2 text-white transition hover:bg-blue-500 disabled:opacity-40"
              >
                <Send size={14} />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

function MarkdownText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((line, i) => {
        if (line.startsWith("### ")) return <p key={i} className="font-bold text-white">{line.slice(4)}</p>;
        if (line.startsWith("## ")) return <p key={i} className="font-bold text-white">{line.slice(3)}</p>;
        if (line.startsWith("# ")) return <p key={i} className="font-bold text-white text-base">{line.slice(2)}</p>;
        if (line.startsWith("- ") || line.startsWith("* ")) {
          return <div key={i} className="flex gap-1.5"><span className="text-blue-400 shrink-0">•</span><span>{renderInline(line.slice(2))}</span></div>;
        }
        if (/^\d+\.\s/.test(line)) {
          const [num, ...rest] = line.split(/\.\s(.+)/);
          return <div key={i} className="flex gap-1.5"><span className="text-blue-400 shrink-0 font-semibold">{num}.</span><span>{renderInline(rest[0] || "")}</span></div>;
        }
        if (line === "") return <div key={i} className="h-1" />;
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i} className="font-semibold text-white">{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={i} className="italic text-gray-300">{part.slice(1, -1)}</em>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={i} className="rounded bg-[#2a3045] px-1 font-mono text-xs text-blue-300">{part.slice(1, -1)}</code>;
    return part;
  });
}
