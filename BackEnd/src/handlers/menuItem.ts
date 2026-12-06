import type { Request, Response } from "express-serve-static-core";
import { supabase } from "../db/supabase.js";
import { formatFood, locationSlug } from "./menus.js";
import type { MenuItem } from "./menus.js";

/*
  GET /api/menu-items/:id   (aliased at /api/foods/:id)

  Everything we know about one menu item, in the same camelCase shape the menu
  snapshot already uses for its `foods` map (frontend/lib/menus/types.ts
  FoodDetails), so a client can treat the two responses identically. The extra
  `availability` list says where the item is actually served.

  Database side (supabase/migrations/):
    menu_items(id, name, price, recipe_url, clean_diet, carbon_list,
               healthfulness, serving_size, calories, calories_from_fat,
               total_fat(+_dv), sat_fat(+_dv), trans_fat, cholesterol(+_dv),
               sodium(+_dv), total_carb(+_dv), dietary_fiber(+_dv),
               sugar(+_dv), protein(+_dv))            20261012161909,
                                                     20261013201541,
                                                     20261102225020
    menu_item_ingredients(menu_item_id, ingredient_id, "order")
    menu_item_allergens(menu_item_id, allergen_id)
    meal_items(meal_id, menu_item_id, station) -> meals(date, meal_type,
        location_id) -> locations(name, location_type)

  Every menu_items column is represented in the response. The scraped columns are
  all text in the database, so the numeric ones are parsed here and anything that
  is not a usable non-negative number comes back as null rather than as a string
  a client would have to re-parse.
*/

/** A menu_items row with the two join tables pulled in with it. */
type MenuDetailRow = MenuItem & {
  recipe_url: string | null;
  price: string | null;
};

/** A meal_items row walked up through meals to the location that served it. */
type AppearanceRow = {
  station: string | null;
  meals: {
    id: number;
    date: string;
    meal_type: string;
    locations: { id: number; name: string; location_type: string | null } | null;
  } | null;
};

/** One "you can get this at ..." entry in the availability list. */
export type Appearance = {
  /** Location name as stored, e.g. "Worcester". */
  location: string;
  /** The id the frontend and GET /api/menus use, e.g. "worcester". */
  locationSlug: string;
  locationType: string | null;
  date: string;
  mealType: string;
  station: string | null;
  mealId: number;
};

/** How the frontend lists meals; used only to order the availability list. */
const MEAL_ORDER = ["breakfast", "lunch", "dinner", "grab-n-go", "late-night", "daily-offerings"];

/** menu_items.id is a bigint identity, and the route hands it to us as a string. */
export function validMenuItemId(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{1,18}$/.test(value)) return false;
  return Number(value) >= 1;
}

/** Trimmed non-empty text or null, so "" and "   " never reach a client as data. */
function text(value: unknown): string | null {
  if (value == null) return null;
  const result = String(value).trim();
  return result === "" ? null : result;
}

/**
 * The DB stores recipe_url as scraped text, and frontend/lib/menus/validation.ts
 * rejects a food whose sourceUrl is not a parseable http(s) URL, so anything that
 * is not a real link is dropped instead of poisoning an otherwise good response.
 */
function sourceUrl(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** Parsed number or null — the scraped nutrition and score columns are text. */
function numeric(value: unknown): number | null {
  const raw = text(value);
  if (raw === null) return null;
  const result = Number(raw);
  return Number.isFinite(result) ? result : null;
}

/**
 * menu_items + its nutrition, dietary tags, allergens and ordered ingredients.
 *
 * formatFood does that half for us so this endpoint and the day snapshot can
 * never drift apart; the two columns it leaves out (price and recipe_url) are
 * filled in here, plus the raw healthfulness number that the 0-7
 * healthfulnessScore it derives cannot represent on its own.
 */
export function toFoodDetails(row: MenuDetailRow) {
  const shared = formatFood({ ...row, menu_item_ingredients: row.menu_item_ingredients ?? [] });

  return {
    ...shared,
    sourceUrl: sourceUrl(row.recipe_url),
    price: text(row.price),
    // healthfulnessScore is the 0-7 number the frontend displays; the column is a
    // 0-100 score, so the raw value rides along for anything that wants it.
    healthfulness: numeric(row.healthfulness),
  };
}

/**
 * Where this item is served, newest first.
 *
 * Sorted here rather than with an `order=` on the embed because meal_items has no
 * date of its own — the date lives two joins away on meals — PostgREST refuses to
 * order parent rows by an embedded column ("failed to parse order (meals.date.desc)"),
 * and a row whose meal row is missing for some reason still has to come back
 * without throwing. The fetch is unpaginated, which is fine in practice: the most
 * served item in the database appears about 150 times and PostgREST would cap a
 * single request at 1000 rows anyway.
 */
export function toAppearances(rows: AppearanceRow[]): Appearance[] {
  const appearances: Appearance[] = [];

  for (const row of rows) {
    const meal = row.meals ?? null;
    const location = meal?.locations ?? null;
    if (!meal || !location) continue;

    appearances.push({
      location: location.name,
      locationSlug: locationSlug(location.name),
      locationType: location.location_type,
      date: meal.date,
      mealType: meal.meal_type,
      station: row.station,
      mealId: meal.id,
    });
  }

  appearances.sort((a, b) =>
    b.date.localeCompare(a.date) ||
    mealRank(a.mealType) - mealRank(b.mealType) ||
    a.location.localeCompare(b.location) ||
    (a.station ?? "").localeCompare(b.station ?? "")
  );

  return appearances;
}

function mealRank(mealType: string): number {
  const index = MEAL_ORDER.indexOf(mealType);
  return index === -1 ? MEAL_ORDER.length : index;
}

/**
 * GET /api/menu-items/:id
 *
 * :id is the numeric menu_items id — the same string the day snapshot publishes as
 * a food id, so a summary row from GET /api/menus can be looked up directly.
 *
 * 200 {FoodDetails + availability} | 400 {error} | 404 {error} | 500 {error}
 */
export async function getMenuItem(req: Request, res: Response) {
  const { id } = req.params;
  if (!validMenuItemId(id)) {
    return res.status(400).json({ error: "menu item id must be a positive integer" });
  }

  const menuItemId = Number(id);

  try {
    const [{ data, error }, { data: appearanceRows, error: appearanceError }] = await Promise.all([
      supabase
        .from("menu_items")
        .select(
          `
            *,
            menu_item_ingredients (
              order,
              ingredients ( name )
            ),
            menu_item_allergens (
              allergens ( name )
            )
          `
        )
        .eq("id", menuItemId)
        .maybeSingle(),

      supabase
        .from("meal_items")
        .select(
          `
            station,
            meals (
              id,
              date,
              meal_type,
              locations ( id, name, location_type )
            )
          `
        )
        .eq("menu_item_id", menuItemId),
    ]);

    if (error) {
      console.error(error);
      return res.status(500).json({ error: "could not read this menu item" });
    }
    if (appearanceError) {
      console.error(appearanceError);
      return res.status(500).json({ error: "could not read where this menu item is served" });
    }
    if (!data) {
      return res.status(404).json({ error: "no menu item with that id" });
    }

    const row = data as unknown as MenuDetailRow;

    return res.json({
      ...toFoodDetails(row),
      availability: toAppearances((appearanceRows ?? []) as unknown as AppearanceRow[]),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "could not read this menu item" });
  }
}
