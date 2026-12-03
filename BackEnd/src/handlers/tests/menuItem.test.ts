import { describe, it, expect } from "vitest";
import {
  validMenuItemId,
  toFoodDetails,
  toAppearances,
} from "../menuItem.js";

/**
 * A menu_items row as PostgREST returns it: every scraped column is text, and the
 * join tables come back as arrays of embedded rows.
 */
function makeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 42,
    name: "Test Chicken",
    healthfulness: "62",
    carbon_list: "B",
    recipe_url: "https://recipe.example/test-chicken",
    clean_diet: "Halal, Vegetarian",
    serving_size: "1 serving",
    calories: "200",
    calories_from_fat: "40",
    total_fat: "9g",
    total_fat_dv: "12",
    sat_fat: "3g",
    sat_fat_dv: "15",
    trans_fat: "0g",
    cholesterol: "45mg",
    cholesterol_dv: "15",
    sodium: "500mg",
    sodium_dv: "22",
    total_carb: "18g",
    total_carb_dv: "7",
    dietary_fiber: "2g",
    dietary_fiber_dv: "8",
    sugar: "4g",
    sugar_dv: "",
    protein: "22g",
    protein_dv: "44",
    price: " $4.25 ",
    menu_item_ingredients: [
      { order: 2, ingredients: { name: "Water" } },
      { order: 1, ingredients: { name: "Chicken" } },
      { order: 3, ingredients: { name: null } },
    ],
    menu_item_allergens: [{ allergens: { name: "Milk" } }, { allergens: null }],
    ...overrides,
  } as any;
}

describe("validMenuItemId", () => {
  it("accepts plain positive integers, which is what menu_items.id is", () => {
    expect(validMenuItemId("42")).toBe(true);
    expect(validMenuItemId("1")).toBe(true);
  });

  it("rejects anything a bigint id cannot be", () => {
    expect(validMenuItemId("0")).toBe(false);
    expect(validMenuItemId("-7")).toBe(false);
    expect(validMenuItemId("1.5")).toBe(false);
    expect(validMenuItemId("42abc")).toBe(false);
    expect(validMenuItemId("")).toBe(false);
    expect(validMenuItemId("12345678901234567890")).toBe(false);
    expect(validMenuItemId(undefined)).toBe(false);
  });
});

describe("toFoodDetails", () => {
  it("keeps the summary fields and parses the text nutrition into numbers", () => {
    const details = toFoodDetails(makeRow());

    expect(details.id).toBe("42");
    expect(details.name).toBe("Test Chicken");
    expect(details.dietaryTags).toEqual(["halal", "vegetarian"]);
    expect(details.carbonRating).toBe("B");
    expect(details.price).toBe("$4.25");
    expect(details.sourceUrl).toBe("https://recipe.example/test-chicken");

    expect(details.nutrition.servingSize).toBe("1 serving");
    expect(details.nutrition.calories).toBe(200);
    expect(details.nutrition.totalFat).toEqual({ amount: 9, unit: "g", dailyValue: 12 });
    expect(details.nutrition.sodium).toEqual({ amount: 500, unit: "mg", dailyValue: 22 });
    // An empty daily-value column is "unknown", not 0%.
    expect(details.nutrition.totalSugars).toEqual({ amount: 4, unit: "g", dailyValue: null });
    // The scraper does not supply added sugars at all.
    expect(details.nutrition.addedSugars).toBeNull();

    expect(details.healthfulness).toBe(62);
    expect(details.healthfulnessScore).toBe(6.2);
  });

  it("reports allergens and joins ingredients in the stored order", () => {
    const details = toFoodDetails(makeRow());

    expect(details.allergens).toEqual(["Milk"]);
    expect(details.ingredients).toBe("Chicken, Water");
  });

  it("leaves missing optional columns null instead of inventing them", () => {
    const details = toFoodDetails(
      makeRow({
        price: "   ",
        recipe_url: "H VGT H0 CR2",
        healthfulness: null,
        carbon_list: null,
        clean_diet: null,
        calories: "",
        menu_item_ingredients: [],
        menu_item_allergens: [],
      })
    );

    expect(details.price).toBeNull();
    // recipe_url holds scraped tag text for a lot of rows, and the frontend
    // rejects a sourceUrl that is not a URL, so it is dropped rather than passed on.
    expect(details.sourceUrl).toBeNull();
    expect(details.healthfulness).toBeNull();
    expect(details.healthfulnessScore).toBeNull();
    expect(details.carbonRating).toBeNull();
    expect(details.dietaryTags).toEqual([]);
    expect(details.nutrition.calories).toBeNull();
    expect(details.allergens).toBeNull();
    expect(details.ingredients).toBeNull();
  });

  it("survives a row whose joins come back missing", () => {
    const row = makeRow();
    delete row.menu_item_ingredients;

    expect(() => toFoodDetails(row)).not.toThrow();
    expect(toFoodDetails(row).ingredients).toBeNull();
  });
});

describe("toAppearances", () => {
  const appearance = (
    date: string,
    mealType: string,
    station: string | null,
    location = "Worcester",
    mealId = 1
  ) => ({
    station,
    meals: {
      id: mealId,
      date,
      meal_type: mealType,
      locations: { id: 2, name: location, location_type: "on-campus" },
    },
  });

  it("gives the slug the menu routes and the frontend use as the location id", () => {
    const [entry] = toAppearances([appearance("2026-11-23", "lunch", "Grill", "Peet’s Coffee & Tea")]);

    expect(entry?.location).toBe("Peet’s Coffee & Tea");
    expect(entry?.locationSlug).toBe("peets-coffee-tea");
    expect(entry?.locationType).toBe("on-campus");
    expect(entry?.station).toBe("Grill");
    expect(entry?.date).toBe("2026-11-23");
    expect(entry?.mealType).toBe("lunch");
  });

  it("sorts by date, then breakfast-to-late-night, then station", () => {
    const ordered = toAppearances([
      appearance("2026-10-27", "lunch", "Grill", "Worcester", 1),
      appearance("2026-11-23", "late-night", "Late Nibbles", "Worcester", 2),
      appearance("2026-11-23", "breakfast", "Griddle", "Worcester", 3),
      appearance("2026-11-23", "lunch", "Grill", "Franklin", 4),
      appearance("2026-11-23", "lunch", "Pasta", "Franklin", 5),
    ]);

    expect(ordered.map((a) => `${a.date}/${a.mealType}/${a.location}/${a.station}`)).toEqual([
      "2026-11-23/breakfast/Worcester/Griddle",
      "2026-11-23/lunch/Franklin/Grill",
      "2026-11-23/lunch/Franklin/Pasta",
      "2026-11-23/late-night/Worcester/Late Nibbles",
      "2026-10-27/lunch/Worcester/Grill",
    ]);
  });

  it("keeps an unrecognised meal type at the end of the day instead of dropping it", () => {
    const ordered = toAppearances([
      appearance("2026-11-23", "lunch", "Grill"),
      appearance("2026-11-23", "brunch-special", "Brunch"),
    ]);

    expect(ordered.map((a) => a.mealType)).toEqual(["lunch", "brunch-special"]);
  });

  it("skips join rows with no meal or no location behind them", () => {
    expect(
      toAppearances([
        { station: "Ghost", meals: null },
        { station: "Orphan", meals: { id: 9, date: "2026-11-23", meal_type: "lunch", locations: null } },
        appearance("2026-11-23", "lunch", "Grill"),
      ])
    ).toHaveLength(1);
  });

  it("handles a menu item that is not on any menu yet", () => {
    expect(toAppearances([])).toEqual([]);
  });
});
