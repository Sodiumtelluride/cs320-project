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
  score?: number | null;
  source: "flat" | "mealInfo";
  // Names supplied by the backend. Only full mealInfo results look up today's halls.
  locations: string[];
  // Undefined when the route did not supply a daily lookup.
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

function parseDish(row: unknown, mode: SearchMode): SearchDish {
  if (!record(row)) throw new Error("Invalid search result.");
  const nested = "mealInfo" in row;
  const meal = nested ? row.mealInfo : row;
  if (!record(meal) || typeof meal.id !== "number" || !Number.isSafeInteger(meal.id) || meal.id <= 0 ||
      typeof meal.mealName !== "string" || !meal.mealName.trim()) throw new Error("Invalid search result.");

  const score = meal.score === null || (typeof meal.score === "number" && Number.isFinite(meal.score))
    ? meal.score : undefined;
  const dish = { id: meal.id, name: meal.mealName, score };
  const locations = hallNames(row.locations);
  if (nested) {
    // Partial search sends [] without looking up today's menus.
    return {
      ...dish, source: "mealInfo",
      locations: locations ?? [],
      locationsToday: mode === "full" ? locations : undefined,
    };
  }
  return {
    ...dish, source: "flat",
    locations: locations ?? hallNames(row.diningHalls) ?? hallNames([row.location]) ?? [],
    locationsToday: hallNames(row.locationsToday),
  };
}

export async function getSearchResults(url: string, mode: SearchMode, signal: AbortSignal): Promise<SearchDish[]> {
  const rows = await getJson(url, signal);
  if (!Array.isArray(rows)) throw new Error("Invalid search response.");
  const dishes = rows.map(row => parseDish(row, mode));
  if (mode === "partial") {
    return dishes.sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity)).slice(0, SUGGESTION_LIMIT);
  }
  // Only the old flat handler pinned its first match with +Infinity (null in JSON).
  return dishes.filter((dish, index) => (dish.score ?? 0) > 0 ||
    (index === 0 && dish.source === "flat" && dish.score === null));
}

export function locationLine(dish: SearchDish): string {
  // Keep the existing labels for flat responses. The new daily data is for the location UI.
  if (dish.source === "mealInfo") return "";
  const { locations, locationsToday } = dish;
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
