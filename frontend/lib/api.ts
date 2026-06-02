const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export async function apiFetch(path: string, opts?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `Request failed: ${res.status}`);
  }
  return res.json();
}

export async function apiStream(path: string, body: object): Promise<ReadableStream<Uint8Array>> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) throw new Error("Stream failed");
  return res.body;
}

export async function readStream(stream: ReadableStream<Uint8Array>, onChunk: (text: string) => void) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    onChunk(decoder.decode(value));
  }
}

// User
export const createUser = (userId?: string) =>
  apiFetch("/user/create", { method: "POST", body: JSON.stringify({ user_id: userId }) });

export const getUser = (userId: string) => apiFetch(`/user/${userId}`);
export const getDashboard = (userId: string) => apiFetch(`/user/${userId}/dashboard`);

export const submitQuiz = (userId: string, answers: string[]) =>
  apiFetch(`/user/${userId}/quiz`, { method: "POST", body: JSON.stringify({ answers }) });

export const awardXP = (userId: string, event: string, extra?: object) =>
  apiFetch(`/user/${userId}/xp`, { method: "POST", body: JSON.stringify({ event, extra }) });

// Market
export const getQuote = (ticker: string) => apiFetch(`/market/quote/${ticker}`);
export const getChart = (ticker: string, params?: Record<string, string | number>) => {
  const qs = params ? "?" + new URLSearchParams(params as Record<string, string>).toString() : "";
  return apiFetch(`/market/chart/${ticker}${qs}`);
};
export const getLabStats = (ticker: string, indicator: string, params: object) =>
  apiFetch("/market/lab-stats", { method: "POST", body: JSON.stringify({ ticker, indicator, params }) });

// Strategy
export const saveStrategy = (userId: string, strategy: object) =>
  apiFetch(`/strategy?user_id=${userId}`, { method: "POST", body: JSON.stringify(strategy) });
export const updateStrategy = (strategyId: string, strategy: object) =>
  apiFetch(`/strategy/${strategyId}`, { method: "PUT", body: JSON.stringify(strategy) });
export const getStrategies = (userId: string) => apiFetch(`/strategy/${userId}`);

// Backtest
export const runBacktest = (body: object) =>
  apiFetch("/backtest", { method: "POST", body: JSON.stringify(body) });

// Portfolio
export const getPortfolio = (userId: string) => apiFetch(`/portfolio/${userId}`);
export const scanPortfolio = (userId: string, ticker: string, strategyId: string) =>
  apiFetch(`/portfolio/scan?user_id=${userId}`, { method: "POST", body: JSON.stringify({ ticker, strategy_id: strategyId }) });
export const executeTrade = (userId: string, trade: object) =>
  apiFetch(`/portfolio/trade?user_id=${userId}`, { method: "POST", body: JSON.stringify(trade) });
