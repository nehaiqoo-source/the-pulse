"use client";

// Personal watchlist, stored only in the browser (localStorage). No account,
// no backend - just a set of saved basket ids. Uses useSyncExternalStore so the
// server-rendered HTML (always empty) matches the client's first paint, then
// swaps in the real saved set right after hydration - no manual effect needed.
import { useCallback, useSyncExternalStore } from "react";

const KEY = "the-pulse:watchlist";
const EMPTY = new Set<string>();

let cache: Set<string> | null = null;
const listeners = new Set<() => void>();

function readFromStorage(): Set<string> {
  try {
    const raw = window.localStorage.getItem(KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function getSnapshot(): Set<string> {
  if (typeof window === "undefined") return EMPTY;
  if (cache == null) cache = readFromStorage();
  return cache;
}

function getServerSnapshot(): Set<string> {
  return EMPTY;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function mutate(id: string) {
  const next = new Set(getSnapshot());
  if (next.has(id)) next.delete(id);
  else next.add(id);
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(Array.from(next)));
  } catch {
    // localStorage unavailable (private mode, storage full) - fail silently, it's cosmetic.
  }
  listeners.forEach((l) => l());
}

export function useWatchlist() {
  const ids = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const toggle = useCallback((id: string) => mutate(id), []);
  const isSaved = useCallback((id: string) => ids.has(id), [ids]);

  return { ids, toggle, isSaved, hydrated: typeof window !== "undefined" };
}
