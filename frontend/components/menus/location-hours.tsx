"use client";

import { useEffect, useState } from "react";
import { getCampusDate } from "@/lib/menus/date";

export function formatTime(value: unknown): string | null {
  if (typeof value !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)) return null;
  const [hour, minute] = value.split(":");
  const hours = Number(hour);
  return `${hours % 12 || 12}:${minute} ${hours < 12 ? "AM" : "PM"}`;
}

async function fetchLocationData(url: string, signal: AbortSignal): Promise<Record<string, unknown>> {
  const response = await fetch(url, { cache: "no-store", signal });
  if (!response.ok) throw new Error("Location data unavailable");
  const data: unknown = await response.json();
  if (!data || typeof data !== "object") throw new Error("Invalid location data");
  return data as Record<string, unknown>;
}

export function LocationHours({ locationId }: { locationId: string }) {
  const [isOpen, setIsOpen] = useState<boolean | null | undefined>();
  const [hours, setHours] = useState<string | undefined>();

  useEffect(() => {
    const base = `/api/locations/${encodeURIComponent(locationId)}`;
    let request: AbortController | undefined;

    function refresh() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      const { signal } = controller;

      void fetchLocationData(`${base}/is-open`, signal).then(({ isOpen }) => {
        if (!signal.aborted) setIsOpen(typeof isOpen === "boolean" ? isOpen : null);
      }).catch(() => {
        if (!signal.aborted) setIsOpen(null);
      });

      void fetchLocationData(`${base}/hours`, signal).then(({ hours_date, opens_at, closes_at }) => {
        if (signal.aborted) return;
        const opens = formatTime(opens_at);
        const closes = formatTime(closes_at);
        if (hours_date !== getCampusDate()) setHours("Unavailable");
        else if (opens_at === null && closes_at === null) setHours("Closed all day");
        else setHours(opens && closes ? `${opens} – ${closes}` : "Unavailable");
      }).catch(() => {
        if (!signal.aborted) setHours("Unavailable");
      });
    }

    refresh();
    const interval = window.setInterval(refresh, 60_000);
    return () => {
      window.clearInterval(interval);
      request?.abort();
    };
  }, [locationId]);

  const statusColor = isOpen === true ? "bg-green-100 text-green-900" : isOpen === false ? "bg-red-100 text-red-900" : "bg-muted text-muted-foreground";

  return (
    <div className="mt-2 space-y-2 text-sm" aria-live="polite">
      <p className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-base font-semibold ${statusColor}`}>
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-current" />
        {isOpen === true ? "Open now" : isOpen === false ? "Closed now" : isOpen === null ? "Status unavailable" : "Checking status…"}
      </p>
      <p className="font-bold">Today’s hours · <span>{hours ?? "Loading…"}</span></p>
    </div>
  );
}
