"use client";

import { useCallback, type RefObject } from "react";
import { ExternalLink, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogClose, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { formatUpdatedAt } from "@/lib/menus/date";
import { parseFoodDetails } from "@/lib/menus/validation";
import { FavoriteFoodToggle } from "@/components/menus/favorite-food-toggle";
import { MenuTags } from "@/components/menus/menu-tags";
import { NutritionFacts } from "@/components/menus/nutrition-facts";
import { useMenuResource } from "@/components/menus/use-menu-resource";
import { locationLine, type SearchDish } from "@/lib/search/catalogue";

async function fetchDishDetails(id: number, signal: AbortSignal) {
  const response = await fetch(`/api/search-nutrition/${id}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Request failed (${response.status}).`);
  return parseFoodDetails(await response.json());
}

function ItemNutrition({ id }: { id: number }) {
  const load = useCallback((signal: AbortSignal) => fetchDishDetails(id, signal), [id]);
  const { state, retry } = useMenuResource(load);

  if (state.status === "loading") {
    return <div role="status" className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><LoaderCircle aria-hidden="true" className="size-4 animate-spin" />Loading food details…</div>;
  }
  if (state.status === "error") {
    return <div role="alert" className="space-y-3 p-6"><p>Food details could not be loaded.</p><Button variant="outline" onClick={retry}>Try again</Button></div>;
  }

  const details = state.data;
  return (
    <div className="p-6 pt-0">
      <div className="mb-4"><FavoriteFoodToggle food={details} /></div>
      <div className="grid items-start gap-6 sm:grid-cols-2">
        <NutritionFacts nutrition={details.nutrition} />
        <div className="space-y-6 text-sm">
          <section aria-label="Healthfulness indicator">
            <div className="flex justify-between gap-3 font-semibold"><h3>Healthfulness indicator</h3><span>{details.healthfulnessScore == null ? "Not provided" : `${details.healthfulnessScore}/7`}</span></div>
            {details.healthfulnessScore != null && <div role="progressbar" aria-label="Healthfulness score" aria-valuemin={0} aria-valuemax={7} aria-valuenow={details.healthfulnessScore} className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-emerald-600" style={{ width: `${details.healthfulnessScore / 7 * 100}%` }} />
            </div>}
          </section>
          <section><h3 className="font-semibold">Carbon footprint rating</h3><p className="mt-1 text-muted-foreground">{details.carbonRating ?? "Not provided"}</p></section>
          <section><h3 className="font-semibold">Diet</h3>
            <div className="mt-2"><MenuTags dietaryTags={details.dietaryTags} carbonRating={null} /></div>
            <p className="mt-2 text-muted-foreground">{details.dietaryTags.length ? details.dietaryTags.map((tag) => ({ halal: "Halal", local: "Local", vegetarian: "Vegetarian", "plant-based": "Plant Based" })[tag]).join(", ") : "No dietary tags provided"}</p>
          </section>
          <section><h3 className="font-semibold">Reported allergens</h3><p className="mt-1 leading-relaxed text-muted-foreground">{details.allergens == null ? "Allergen information has not been provided." : details.allergens.length ? details.allergens.join(", ") : "No allergens reported."}</p></section>
        </div>
      </div>
      <section className="mt-6 border-t pt-5"><h3 className="text-sm font-semibold">Ingredients</h3><p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{details.ingredients ?? "Ingredients have not been provided."}</p></section>
      {(details.updatedAt || details.sourceUrl) && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        {details.updatedAt && <p>Updated {formatUpdatedAt(details.updatedAt)} ET</p>}
        {details.sourceUrl && <a href={details.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">View source<ExternalLink aria-hidden="true" className="size-3" /></a>}
      </div>}
    </div>
  );
}

export function SearchNutritionDialog({ dish, onClose, returnFocusRef }: {
  dish: SearchDish | null; onClose: () => void; returnFocusRef: RefObject<HTMLInputElement | null>;
}) {
  const locations = dish ? locationLine(dish) : "";
  return <Dialog open={dish !== null} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[85svh] gap-0 overflow-y-auto p-0 sm:max-w-3xl"
      onCloseAutoFocus={event => { event.preventDefault(); returnFocusRef.current?.focus(); }}>
      <DialogHeader className="p-6 text-left">
        <div className="flex items-start justify-between gap-4">
          <DialogTitle className="pt-1 text-xl">{dish?.name}</DialogTitle>
          <DialogClose asChild><Button size="sm" variant="outline" aria-label="Close food details">Close</Button></DialogClose>
        </div>
        <DialogDescription className={locations ? undefined : "sr-only"}>
          {locations || "Nutrition facts for the selected dish."}
        </DialogDescription>
      </DialogHeader>
      {dish && <ItemNutrition key={dish.id} id={dish.id} />}
    </DialogContent>
  </Dialog>;
}
