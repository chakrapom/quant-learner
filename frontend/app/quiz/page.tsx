"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowLeft } from "lucide-react";
import { getUserId } from "@/lib/user";
import { submitQuiz } from "@/lib/api";

const QUESTIONS = [
  {
    id: "risk",
    question: 'You have $1,000 invested. The market drops 20% overnight. What do you do?',
    options: [
      { key: "A", label: "Sell — protect what's left" },
      { key: "B", label: "Hold — it'll recover" },
      { key: "C", label: "Buy more — this is an opportunity" },
    ],
  },
  {
    id: "horizon",
    question: "You prefer investments that pay off...",
    options: [
      { key: "A", label: "This week" },
      { key: "B", label: "This month" },
      { key: "C", label: "This year" },
      { key: "D", label: "5+ years from now" },
    ],
  },
  {
    id: "decision",
    question: "When making a big financial decision you...",
    options: [
      { key: "A", label: "Go with your gut" },
      { key: "B", label: "Research everything first" },
      { key: "C", label: "Ask someone you trust" },
    ],
  },
  {
    id: "loss",
    question: "Which would you choose?",
    options: [
      { key: "A", label: "70% chance to gain $200" },
      { key: "B", label: "Guaranteed $100" },
    ],
  },
  {
    id: "complexity",
    question: "Which sounds more interesting to you?",
    options: [
      { key: "A", label: "Simple rules that just work" },
      { key: "B", label: "Complex systems with a real edge" },
    ],
  },
  {
    id: "win",
    question: "Your stock jumps 40% in a week. You...",
    options: [
      { key: "A", label: "Sell immediately and lock in gains" },
      { key: "B", label: "Hold — it might go higher" },
      { key: "C", label: "Sell half, let the rest ride" },
    ],
  },
  {
    id: "engagement",
    question: "Ideally you'd check your portfolio...",
    options: [
      { key: "A", label: "Multiple times a day" },
      { key: "B", label: "Once a day" },
      { key: "C", label: "Once a week or less" },
    ],
  },
];

export default function QuizPage() {
  const router = useRouter();
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const question = QUESTIONS[current];
  const progress = ((current) / QUESTIONS.length) * 100;

  const handleSelect = (key: string) => {
    setSelected(key);
  };

  const handleNext = async () => {
    if (!selected) return;
    const newAnswers = [...answers, selected];
    setAnswers(newAnswers);

    if (current < QUESTIONS.length - 1) {
      setCurrent((c) => c + 1);
      setSelected(null);
    } else {
      // Submit
      setSubmitting(true);
      try {
        const userId = getUserId();
        const result = await submitQuiz(userId, newAnswers);
        localStorage.setItem("ql_profile_result", JSON.stringify(result));
        router.push("/profile-reveal");
      } catch (e) {
        console.error(e);
        setSubmitting(false);
      }
    }
  };

  const handleBack = () => {
    if (current > 0) {
      const prevAnswers = [...answers];
      prevAnswers.pop();
      setAnswers(prevAnswers);
      setCurrent((c) => c - 1);
      setSelected(answers[current - 1] || null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0a0d14] px-4">
      {/* Progress bar */}
      <div className="fixed top-0 left-0 right-0 h-1 bg-[#2a3045]">
        <div
          className="h-full bg-blue-500 transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="w-full max-w-lg animate-fade-in">
        {/* Question counter */}
        <div className="mb-6 text-center">
          <span className="text-sm text-gray-500">
            {current + 1} of {QUESTIONS.length}
          </span>
        </div>

        {/* Question */}
        <h2 className="mb-8 text-center text-2xl font-bold leading-snug text-white">
          {question.question}
        </h2>

        {/* Options */}
        <div className="space-y-3">
          {question.options.map((opt) => (
            <button
              key={opt.key}
              onClick={() => handleSelect(opt.key)}
              className={`w-full rounded-xl border px-5 py-4 text-left text-base font-medium transition-all duration-200 ${
                selected === opt.key
                  ? "border-blue-500 bg-blue-600/20 text-white"
                  : "border-[#2a3045] bg-[#131720] text-gray-300 hover:border-blue-500/50 hover:text-white"
              }`}
            >
              <span className="mr-3 font-bold text-gray-500">{opt.key}.</span>
              {opt.label}
            </button>
          ))}
        </div>

        {/* Navigation */}
        <div className="mt-8 flex items-center justify-between">
          <button
            onClick={handleBack}
            disabled={current === 0}
            className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm text-gray-500 transition hover:text-white disabled:opacity-30"
          >
            <ArrowLeft size={16} /> Back
          </button>

          <button
            onClick={handleNext}
            disabled={!selected || submitting}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 font-medium text-white transition hover:bg-blue-500 disabled:opacity-40"
          >
            {submitting
              ? "Analyzing..."
              : current === QUESTIONS.length - 1
              ? "See My Profile"
              : "Next"}
            {!submitting && <ArrowRight size={16} />}
          </button>
        </div>
      </div>
    </div>
  );
}
