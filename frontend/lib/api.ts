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

// Baskets
export const getBaskets = (userId: string) => apiFetch(`/baskets/${userId}`);
export const createBasket = (body: { user_id: string; name: string; strategy_id?: string; initial_cash?: number }) =>
  apiFetch("/basket", { method: "POST", body: JSON.stringify(body) });
export const deleteBasket = (basketId: string) => apiFetch(`/basket/${basketId}`, { method: "DELETE" });
export const scanBasket = (basketId: string, userId: string, ticker: string, strategyId: string) =>
  apiFetch(`/basket/${basketId}/scan?user_id=${userId}`, { method: "POST", body: JSON.stringify({ ticker, strategy_id: strategyId }) });
export const basketTrade = (basketId: string, userId: string, trade: object) =>
  apiFetch(`/basket/${basketId}/trade?user_id=${userId}`, { method: "POST", body: JSON.stringify(trade) });

// News
export const getNews = (ticker: string) => apiFetch(`/market/news/${ticker}`);

// Saved profiles
export const getSavedProfiles = (userId: string) => apiFetch(`/user/${userId}/saved-profiles`);
export const createSavedProfile = (userId: string, body: { name: string; profile_type: string; quiz_answers?: string[] }) =>
  apiFetch(`/user/${userId}/saved-profiles`, { method: "POST", body: JSON.stringify(body) });
export const activateSavedProfile = (userId: string, profileId: string) =>
  apiFetch(`/user/${userId}/saved-profiles/${profileId}/activate`, { method: "PUT", body: JSON.stringify({}) });
export const renameSavedProfile = (userId: string, profileId: string, name: string) =>
  apiFetch(`/user/${userId}/saved-profiles/${profileId}`, { method: "PUT", body: JSON.stringify({ name }) });
export const deleteSavedProfile = (userId: string, profileId: string) =>
  apiFetch(`/user/${userId}/saved-profiles/${profileId}`, { method: "DELETE" });
