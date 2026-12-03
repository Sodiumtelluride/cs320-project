"use client";

import { useCallback, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogClose, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { NutritionFacts } from "@/components/menus/nutrition-facts";
import { useMenuResource } from "@/components/menus/use-menu-resource";
import { getItemNutrition, locationLine, type SearchDish } from "@/lib/search/catalogue";

function ItemNutrition({ id }: { id: number }) {
  const load = useCallback((signal: AbortSignal) => getItemNutrition(id, signal), [id]);
  const { state, retry } = useMenuResource(load);
  if (state.status === "loading") return <p role="status">Loading nutrition facts…</p>;
  if (state.status === "error") return <div role="alert" className="space-y-2">
    <p>Nutrition facts could not be loaded.</p><Button variant="outline" onClick={retry}>Try again</Button>
  </div>;
  return <NutritionFacts nutrition={state.data} />;
}

export function SearchNutritionDialog({ dish, onClose, returnFocusRef }: {
  dish: SearchDish | null; onClose: () => void; returnFocusRef: RefObject<HTMLInputElement | null>;
}) {
  const locations = dish ? locationLine(dish) : "";
  return <Dialog open={dish !== null} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[85svh] overflow-y-auto"
      onCloseAutoFocus={event => { event.preventDefault(); returnFocusRef.current?.focus(); }}>
      <DialogHeader>
        <div className="flex items-start justify-between gap-4">
          <DialogTitle className="pt-1 text-xl">{dish?.name}</DialogTitle>
          <DialogClose asChild><Button size="sm" variant="outline" aria-label="Close food details">Close</Button></DialogClose>
        </div>
        <DialogDescription className={locations ? undefined : "sr-only"}>
          {locations || "Nutrition facts for the selected dish."}
        </DialogDescription>
      </DialogHeader>
      {dish && (process.env.NEXT_PUBLIC_SEARCH_NUTRITION_ENABLED === "1"
        ? <ItemNutrition key={dish.id} id={dish.id} />
        : <section aria-label="Nutrition facts" className="rounded-md border p-5">
          <h3 className="text-lg font-semibold">Nutrition Facts</h3>
          <p className="mt-2 text-sm text-muted-foreground">Nutrition facts aren’t available in search yet.</p>
        </section>)}
    </DialogContent>
  </Dialog>;
}
