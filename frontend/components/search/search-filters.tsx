"use client";

import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ALLERGENS, DIETS, type SearchFilter } from "@/lib/search/catalogue";

export function SearchFilters({ filters, unsupported, onChange, onOpen, onReturn }: {
  unsupported: string[];
  filters: SearchFilter[]; onChange: (next: SearchFilter[]) => void; onOpen: () => void; onReturn: () => void;
}) {
  function choice(value: SearchFilter, label: string) {
    return <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border p-3 text-sm hover:bg-accent">
      <input type="checkbox" checked={filters.includes(value)} className="size-4 accent-primary"
        onChange={e => onChange(e.target.checked ? [...filters, value] : filters.filter(item => item !== value))} />
      {label}
    </label>;
  }
  return <Dialog>
    <DialogTrigger asChild><Button type="button" variant={filters.length ? "default" : "outline"} className="h-10 px-3"
      aria-label={filters.length ? `Search filters, ${filters.length} selected` : "Search filters"} onClick={onOpen}>
      <SlidersHorizontal aria-hidden="true" />{filters.length > 0 && <span>{filters.length}</span>}
    </Button></DialogTrigger>
    <DialogContent className="max-h-[85dvh] overflow-y-auto"
      onCloseAutoFocus={event => { event.preventDefault(); onReturn(); }}>
      <DialogHeader><DialogTitle>Search filters</DialogTitle>
        <DialogDescription>Apply these choices to this food search.</DialogDescription>
      </DialogHeader>
      {unsupported.length > 0 && <p className="text-sm">Saved allergies without a matching search filter: {unsupported.join(", ")}.</p>}
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="mb-2 font-semibold">Exclude reported allergens</legend>
        {ALLERGENS.map(value => choice(value, value))}
      </fieldset>
      <p className="text-sm text-muted-foreground">Dishes with no reported allergen information can still appear. Confirm ingredients with dining staff.</p>
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="mb-2 font-semibold">Require dietary tags</legend>
        {DIETS.map(({ label, value }) => choice(value, label))}
      </fieldset>
      <DialogFooter className="gap-2">
        <Button variant="ghost" onClick={() => onChange([])}>Clear filters</Button>
        <DialogClose asChild><Button>Done</Button></DialogClose>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
