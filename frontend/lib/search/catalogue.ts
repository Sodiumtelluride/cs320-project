import { parseItemNutrition } from "@/lib/menus/validation";

// Display labels are separate from the exact tokens recognized by the searcher.
export const ALLERGENS = ["Milk", "Eggs", "Wheat", "Soy", "Peanuts", "Tree Nuts", "Fish", "Shellfish", "Sesame", "Corn", "Gluten"] as const;
export const DIETS = [
  { label: "Vegetarian", value: "Vegetarian" },
  { label: "Vegan", value: "Plant Based" },
  { label: "Halal", value: "Halal" },
] as const;
export type SearchFilter = (typeof ALLERGENS)[number] | (typeof DIETS)[number]["value"];
export type SearchMode = "partial" | "full";
export interface SearchDish {
  id: number;
  name: string;
  locations: string[];
  locationsToday?: string[];
}

export function searchUrl(query: string, filters: readonly SearchFilter[], mode: SearchMode) {
  const term = query.trim();
  if (!term) return null;
  const params = new URLSearchParams({ query: term });
  for (const filter of filters) params.append("filter", filter);
  return (mode === "partial" ? "/api/search/partial?" : "/api/search?") + params.toString();
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// An empty list is a valid answer; missing or invalid data is not.
function hallNames(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || !value.every((name): name is string => typeof name === "string" && !!name.trim())) return undefined;
  return [...new Set(value.map(name => name.trim()))];
}

async function getJson(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]), cache: "no-store" });
  if (!response.ok) throw new Error("Request failed (" + response.status + ").");
  return response.json();
}

const SUGGESTION_LIMIT = 20;

export async function getSearchResults(url: string, mode: SearchMode, signal: AbortSignal): Promise<SearchDish[]> {
  const rows = await getJson(url, signal);
  if (!Array.isArray(rows)) throw new Error("Invalid search response.");
  const ranked = rows.map((row: unknown, index) => {
    if (!record(row) || typeof row.id !== "number" || !Number.isSafeInteger(row.id) || row.id <= 0 ||
        typeof row.mealName !== "string" || !row.mealName.trim()) throw new Error("Invalid search result.");
    // Older full searches pinned the first match with +Infinity (null in JSON).
    // Newer searches send a finite score, which needs no special handling.
    const legacyTopMatch = mode === "full" && index === 0 && row.score === null;
    const score = typeof row.score === "number" ? row.score : legacyTopMatch ? Infinity : -Infinity;
    return { id: row.id, name: row.mealName, score, row };
  });

  const visible = mode === "partial"
    ? ranked.sort((a, b) => b.score - a.score).slice(0, SUGGESTION_LIMIT)
    : ranked.filter(dish => dish.score > 0);

  return visible.map(({ id, name, row }) => {
    const locations = hallNames(row.locations) ?? hallNames(row.diningHalls) ?? hallNames([row.location]) ?? [];
    return { id, name, locations, locationsToday: hallNames(row.locationsToday) };
  });
}

export function locationLine({ locations, locationsToday }: SearchDish): string {
  const parts: string[] = [];
  if (locations.length) parts.push("Locations: " + locations.join(", "));
  if (locationsToday !== undefined) {
    parts.push(locationsToday.length ? "Listed today at: " + locationsToday.join(", ") : "Not listed today");
  }
  return parts.join(" · ");
}

export async function getItemNutrition(id: number, signal: AbortSignal) {
  return parseItemNutrition(await getJson("/api/search-nutrition/" + id, signal));
}
