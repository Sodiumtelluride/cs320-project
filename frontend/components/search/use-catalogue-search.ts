"use client";

import { useEffect, useState } from "react";
import { getSearchResults, type SearchDish, type SearchMode } from "@/lib/search/catalogue";

type Reply = { status: "ready"; dishes: SearchDish[] } | { status: "error" };
type State = Reply | { status: "loading" } | { status: "idle" };

export function useCatalogueSearch(url: string | null, mode: SearchMode) {
  const [attempt, setAttempt] = useState(0);
  const [last, setLast] = useState<{ url: string; attempt: number; reply: Reply } | null>(null);

  useEffect(() => {
    if (!url) return;
    const request = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const dishes = await getSearchResults(url, mode, request.signal);
        if (!request.signal.aborted) setLast({ url, attempt, reply: { status: "ready", dishes } });
      } catch {
        if (!request.signal.aborted) setLast({ url, attempt, reply: { status: "error" } });
      }
    }, mode === "partial" ? 200 : 0);
    return () => { window.clearTimeout(timer); request.abort(); };
  }, [url, mode, attempt]);

  // An older list must never remain selectable under a different query or filter.
  const state: State = !url ? { status: "idle" } : (last?.url === url && last.attempt === attempt)
    ? last.reply : { status: "loading" };
  return { state, retry: () => setAttempt(n => n + 1) };
}
