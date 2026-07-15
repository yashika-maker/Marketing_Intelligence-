import type { PersistedClient } from "@/lib/types";

// Remembers which persisted client (by real backend id) the browser is
// currently working with, so a page refresh on /sources doesn't lose
// context. Sources themselves are NOT cached here — they're fetched live
// from drishti-engine on every /sources visit, since that's the source of
// truth now that the backend is real.
const CLIENT_KEY = "drishti:client";

export function getStoredClient(): PersistedClient | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CLIENT_KEY);
    return raw ? (JSON.parse(raw) as PersistedClient) : null;
  } catch {
    return null;
  }
}

export function setStoredClient(client: PersistedClient) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CLIENT_KEY, JSON.stringify(client));
}

export function clearStoredClient() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(CLIENT_KEY);
}
