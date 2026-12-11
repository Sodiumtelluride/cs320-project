"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { MapPin, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ALLERGENS, locationLine, searchUrl, type SearchDish, type SearchFilter, type SearchMode } from "@/lib/search/catalogue";
import { SearchFilters } from "./search-filters";
import { SearchNutritionDialog } from "./search-nutrition-dialog";
import { useCatalogueSearch } from "./use-catalogue-search";

// The backend replies to a search with every match it has, so the list is revealed in pages
// instead of painting the whole reply at once.
const PAGE_SIZE = 25;      // results rendered at a time
const LOAD_FROM_ROW = 18;  // 1-based row of the shown page that pulls in the next one
const NO_RESULTS: SearchDish[] = [];

function ServingLocations({ dish }: { dish: SearchDish }) {
  const text = locationLine(dish);
  return text ? <>{" "}<span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
    <MapPin aria-hidden="true" className="size-3 shrink-0" />{text}
  </span></> : null;
}
type Highlight = {
  results: SearchDish[];
  index: number;
}

export function FoodSearch({ savedAllergies = [], accountLoading = false }: {
  savedAllergies?: readonly string[];
  accountLoading?: boolean;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<SearchMode>("partial");
  const [extraFilters, setExtraFilters] = useState<SearchFilter[]>([]);
  const [omittedFilters, setOmittedFilters] = useState<(typeof ALLERGENS)[number][]>([]);
  const savedNames = savedAllergies.map(name => name.trim().toLowerCase());
  const defaults = ALLERGENS.filter(name => savedNames.includes(name.toLowerCase()));
  // An omission applies only while that allergy is saved on the profile.
  const stillOmitted = omittedFilters.filter(name => defaults.includes(name));
  if (stillOmitted.length !== omittedFilters.length) setOmittedFilters(stillOmitted);
  const unsupported = savedAllergies.filter((_, index) => !ALLERGENS.some(name => name.toLowerCase() === savedNames[index]));
  const filters = [...new Set([...defaults.filter(name => !omittedFilters.includes(name)), ...extraFilters])];

  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState<Highlight|null> (null);
  const [selected, setSelected] = useState<SearchDish | null>(null);
  const [pages, setPages] = useState(1);
  
  const partialUrl = searchUrl(query, filters, "partial");
  const partial = useCatalogueSearch(partialUrl, "partial");

  const fullUrl = mode === "full" ? searchUrl(query, filters, "full") : null;
  const full = useCatalogueSearch(fullUrl, "full");

  const { state, retry } = mode === "full" ? full : partial;
  const visible = open && partialUrl !== null;
  const displayed = state.status === "loading" ? partial.state: state
  const results = displayed.status === "ready" ? displayed.dishes : NO_RESULTS;
  const total = results.length;
  const maxPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const shown = Math.min(total, pages * PAGE_SIZE);
  const activeIndex = highlighted?.results === results ? highlighted.index : -1;
  const active = results[activeIndex];
  const paged = shown >= total ? results : results.slice(0, shown);
  const optionId = (dish: SearchDish) => `${id}-item-${dish.id}`;

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  // A new reply is a different search, so the list starts at its top again. Whoever starts the
  // search also resets pages, which keeps this effect free of state changes.
  useEffect(() => { if (list.current) list.current.scrollTop = 0; }, [results]);

  useEffect(() => {
    if (visible && active) document.getElementById(`${id}-item-${active.id}`)?.scrollIntoView?.({ block: "nearest" });
  }, [active, id, shown, visible]);

  // Arrowing onto LOAD_FROM_ROW has to ask for the next page just like scrolling onto it does.
  function pagesNeededFor(index: number) {
    return Math.min(Math.floor((index + 1 - LOAD_FROM_ROW) / PAGE_SIZE) + 2, maxPages);
  }
  function highlight(index: number) {
    setHighlighted({results, index});
    setPages(current => Math.max(current, pagesNeededFor(index)));
  }

  function revealMore() {
    const element = list.current;
    if (!element || shown >= total) return;
    const row = element.firstElementChild?.getBoundingClientRect().height ?? 0;
    // Row LOAD_FROM_ROW of the shown page sits PAGE_SIZE - LOAD_FROM_ROW rows above the bottom edge.
    const below = element.scrollHeight - element.scrollTop - element.clientHeight;
    if (below <= (shown - LOAD_FROM_ROW) * row) setPages(current => Math.min(current + 1, maxPages));
  }

  function edit(value: string) {
    setQuery(value);
    setMode(value.trim().length>4 || value.trimStart().includes(" ") ? "full": "partial");
    setHighlighted(null);
    setPages(1);
    setOpen(true);
  }
  function choose(dish: SearchDish) {
    setSelected(dish);
    setOpen(false);
    setHighlighted(null);
  }
  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || !partialUrl) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (!results.length) return;
      const direction = event.key === "ArrowDown" ? 1 : -1;
      highlight(activeIndex < 0 ? (direction === 1 ? 0 : total - 1) : (activeIndex + direction + total) % total);
    } else if (visible && results.length && (event.key === "Home" || event.key === "End")) {
      event.preventDefault(); highlight(event.key === "Home" ? 0 : total - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (visible && active) choose(active);
      else { setOpen(true); setMode("full"); setPages(1); if (mode === "full" && state.status === "error") retry(); }
    } else if (event.key === "Escape") {
      setOpen(false); setHighlighted(null);
    }
  }

  return (
    <div ref={root} className="relative min-w-0" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <div className="flex min-w-0 items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor={`${id}-search`} className="sr-only">Search food items</label>
          <Search aria-hidden="true" className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground" />
          <Input ref={input} id={`${id}-search`} role="combobox" type="text" autoComplete="off" spellCheck={false}
            placeholder="Search food…" value={query} className="h-10 pr-14 pl-9"
            aria-expanded={visible} aria-controls={visible ? `${id}-results` : undefined} aria-autocomplete="list"
            aria-activedescendant={visible && active && activeIndex < shown ? optionId(active) : undefined} aria-describedby={`${id}-hint`}
            onFocus={() => setOpen(true)} onKeyDown={navigate} onChange={e => edit(e.target.value)} />
          {query && <button type="button" aria-label="Clear food search" className="absolute top-0 right-0 flex h-10 w-10 items-center justify-center rounded-r-md text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
            onClick={() => { edit(""); input.current?.focus(); }}><X aria-hidden="true" className="size-4" /></button>}
        </div>
        <SearchFilters filters={filters} unsupported={unsupported} onChange={next => {
          setExtraFilters(next.filter(filter => !defaults.some(name => name === filter)));
          setOmittedFilters(defaults.filter(name => !next.includes(name)));
          setHighlighted(null);
          setPages(1);
        }}
          onOpen={() => setOpen(false)} onReturn={() => input.current?.focus()} />
      </div>
      <p id={`${id}-hint`} className="sr-only">Type to search. Press Enter to search, or use the arrow keys and Enter to open a dish. Escape closes the results.</p>
      {visible && <div className="absolute top-full right-0 left-0 z-40 mt-2 overflow-hidden rounded-xl border bg-background shadow-lg">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <span className="text-xs font-semibold text-primary">Search results</span>
          <span role="status" className="text-xs text-muted-foreground">{state.status === "loading" ? "Searching…" :
            state.status === "ready" && mode === "full" ? `${results.length} ${results.length === 1 ? "result" : "results"}` : ""}</span>
        </div>
        <ul ref={list} id={`${id}-results`} role="listbox" aria-label="Food results" aria-busy={state.status === "loading"}
          className="max-h-64 overflow-y-auto overscroll-contain py-1" onScroll={revealMore}>
          {paged.map((dish, index) => <li key={dish.id} id={optionId(dish)} role="option" aria-selected={activeIndex === index}
            onMouseDown={e => e.preventDefault()} onClick={() => choose(dish)}
            className={cn("cursor-pointer px-4 py-2 hover:bg-accent hover:text-primary", activeIndex === index && "bg-accent text-primary")}>


            {/* Partial search only returns [], so only show the location on full search*/}
            <span className="block text-sm font-medium">{dish.name}</span>
            {dish.locationsToday && dish.locationsToday.length > 0 ? <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              Available at: <MapPin aria-hidden="true" className="size-3 shrink-0" /> <GenerateLocationLinks locations={dish.locationsToday}/>
            </span> : <ServingLocations dish={dish} />}
            
          </li>)}
        </ul>
        {state.status === "ready" && shown < total && <p className="border-t px-4 py-2 text-xs text-muted-foreground">
          Showing {shown} of {total} · scroll for more
        </p>}
        {state.status === "ready" && !results.length && <p role="status" className="px-4 py-4 text-sm">No result found</p>}
        {state.status === "error" && <div role="alert" className="space-y-2 px-4 py-3 text-sm">
          <p>Food search is unavailable. Please try again.</p>
          <Button variant="outline" size="sm" onClick={() => { input.current?.focus(); setPages(1); retry(); }}>Retry search</Button>
        </div>}
      </div>}
      <SearchNutritionDialog dish={selected} returnFocusRef={input} onClose={() => setSelected(null)} />
    </div>
  );
}

// Keys: Text retrieved from DB - Values: Menu Location for URL
const locationDictionary: Record<string, string> = {
  "berkshire": "berkshire",
  "worcester": "worcester",
  "franklin": "franklin",
  "hampshire": "hampshire",
  "Berkshire Grab ’n Go": "berkshire-grab-n-go",
  "Worcester Grab ’n Go": "worcester-grab-n-go",
  "Hampshire Grab ’n Go": "hampshire-grab-n-go",
  "Franklin Grab ’n Go": "franklin-grab-n-go",
  "Whitmore Café": "whitmore-cafe",
  "Procrastination Station": "procrastination-station",
  "Courtside Café": "courtside-cafe",
  "Worcester Café": "worcester-cafe",
  "ISB Café": "isb-cafe",
  "Hampshire Café": "hampshire-cafe",
  "Roots Café": "roots-cafe",
  "Morrill Café": "morrill-cafe",
  "Peet’s Coffee & Tea": "peets-coffee-tea",
  "The Hub": "the-hub",
  "Argo Tea": "argo-tea",
  "Newman Café": "newman-cafe",
  "Snack Overflow": "snack-overflow",
  "Post & Bean Café": "post-and-bean-cafe",
  "Carney Café": "carney-cafe",
  "Terrace": "terrace",
  "Harvest Market": "harvest-market",
  "People’s Organic Coffee": "peoples-organic-coffee",
  "Tavola": "tavola",
  "Green Fields": "green-fields",
  "Tamales": "tamales",
  "Wasabi": "wasabi",
  "Deli Delish": "deli-delish",
  "Star Ginger": "star-ginger",
  "The Grill": "the-grill"
};

function GenerateLocationLinks({ locations }: { locations: string[] }) {
  return (
    <span>
      {locations.map((location, index) => (

        // Return a hyperlink to location's menu
        // Separated by commas
        <label className="capitalize text-foreground"
        // Below text to add a link commented out | When clicked on, tries to load nutrition info at the same time, it's a bother. We nuked it
        // href={`/menus?hall=${encodeURIComponent(locationDictionary[location])}`}
        key={location}>
           {location}{index < locations.length - 1 && ", "} 
        </label>

      ))}
    </span>
  );
}