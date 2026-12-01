"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Star } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { menuHref } from "@/lib/menus/links";
import { MEALS } from "@/lib/menus/types";

type Result = { message: string; href?: string; action?: string };

async function recommendation(signal: AbortSignal): Promise<Result> {
  const response = await fetch("/api/search/best-dining-hall", { credentials: "include", cache: "no-store", signal });
  const data = await response.json();
  if (response.status === 404) {
    if (data.error === "no favorite foods on this profile") {
      return { message: "Add a food by name in your profile to get a recommendation.", href: "/profile", action: "Edit favorites" };
    }
    if (typeof data.error === "string" && data.error.startsWith("every dining commons is closed")) {
      return { message: data.error.replace(/^every/, "Every") + "." };
    }
    return { message: "No recommendation for this meal. Explore the menus below." };
  }
  if (!response.ok) throw new Error("Recommendation unavailable");
  const meal = MEALS.find(entry => entry.id === (data.meal === "brunch" ? "lunch" : data.meal));
  if (!meal || typeof data.diningHall?.id !== "string" || typeof data.diningHall.name !== "string" || typeof data.date !== "string") {
    throw new Error("Invalid recommendation");
  }
  const hall = data.diningHall;
  return {
    message: hall.name + " Dining Commons · " + (data.meal === "brunch" ? "Brunch" : meal.label),
    href: menuHref(hall.id, { date: data.date, meal: meal.id }),
    action: "View " + hall.name + " menu",
  };
}

function PersonalPick() {
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (attempt === 0) return;
    const controller = new AbortController();
    recommendation(controller.signal).then(value => {
      if (!controller.signal.aborted) setResult(value);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [attempt]);

  if (attempt === 0) return <>
    <p className="text-sm">Find an open dining hall serving your favorite foods.</p>
    <Button onClick={() => setAttempt(1)}>Find my dining hall<ArrowRight aria-hidden="true" /></Button>
  </>;

  return <>
    <p role="status" className="text-sm">{result?.message ?? (failed ? "Your recommendation is unavailable right now." : "Checking the current menus…")}</p>
    {result?.href && <Button asChild><Link href={result.href}>{result.action}<ArrowRight aria-hidden="true" /></Link></Button>}
    {failed && <Button variant="outline" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>Try again</Button>}
  </>;
}

export function BestDiningHallCard() {
  const { user, loading, openAuth } = useAuth();
  return <section aria-labelledby="best-hall-title" className="mb-5 rounded-xl border border-primary/25 border-l-4 border-l-primary bg-accent/60 p-5 sm:p-6">
    <h3 id="best-hall-title" className="mb-3 flex items-center gap-2 text-xl font-semibold"><Star className="size-5 text-primary" aria-hidden="true" />Best dining hall for you</h3>
    <div className="flex flex-wrap items-center justify-between gap-3">
      {loading ? <p role="status">Checking your account…</p> : user ? <PersonalPick key={user.id ?? user.email} /> : <>
        <p className="text-sm">Find an open dining hall serving your favorite foods.</p>
        <Button onClick={() => openAuth("login")}>Log in for your pick<ArrowRight aria-hidden="true" /></Button>
      </>}
    </div>
  </section>;
}
