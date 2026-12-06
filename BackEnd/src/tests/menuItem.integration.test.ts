import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "./testApp.js";
import { supabase } from "../db/supabase.js";

/**
 * GET /api/menu-items/:id against the local test database.
 *
 * Run it with a local Supabase up (see LOCAL_TESTING.md):
 *   node --env-file=.env.test ./node_modules/vitest/vitest.mjs run src/tests/menuItem.integration.test.ts
 */
describe("GET /api/menu-items/:id for one menu item", () => {
  const testDate = "2026-10-27";

  let locationId: number;
  let mealId: number;
  let menuItemId: number;
  const ingredientIds: number[] = [];
  const allergenIds: number[] = [];

  const TEST_PRICE = "$4.25";

  // menu_items has UNIQUE (name, calories, serving_size), so both rows are distinct.
  const itemRow = {
    name: "Test Detail Chicken",
    clean_diet: "Halal, Vegetarian",
    carbon_list: "B",
    healthfulness: "62",
    recipe_url: "https://recipe.example/detail-chicken",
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
  };

  /**
   * The price column comes from migration 20261102225020. A local database brought
   * up with `npm run setup:test-db` has it, but a project whose migrations have not
   * been applied does not, and PostgREST then rejects the insert outright — so the
   * test asks first and only asserts on price when the column is actually there.
   * The endpoint itself reads price through `select("*")` and answers null when the
   * column is absent.
   */
  let hasPriceColumn = false;

  beforeAll(async () => {
    const { error: probeError } = await supabase.from("menu_items").select("price").limit(1);
    hasPriceColumn = !probeError;

    const { data: location, error: locationError } = await supabase
      .from("locations")
      .insert({ name: "test-detail-location", location_type: "dining_hall" })
      .select("id")
      .single();
    if (locationError) throw locationError;
    locationId = location.id;

    const { data: item, error: itemError } = await supabase
      .from("menu_items")
      .insert(hasPriceColumn ? { ...itemRow, price: TEST_PRICE } : itemRow)
      .select("id")
      .single();
    if (itemError) throw itemError;
    menuItemId = item.id;

    // Deliberately inserted out of order so the response has to sort them.
    const { data: ingredients, error: ingredientError } = await supabase
      .from("ingredients")
      .insert([{ name: "test-detail-water" }, { name: "test-detail-chicken" }])
      .select("id");
    if (ingredientError) throw ingredientError;
    ingredientIds.push(...ingredients.map((row) => row.id));

    const { error: linkError } = await supabase.from("menu_item_ingredients").insert([
      { menu_item_id: menuItemId, ingredient_id: ingredientIds[0], order: 2 },
      { menu_item_id: menuItemId, ingredient_id: ingredientIds[1], order: 1 },
    ]);
    if (linkError) throw linkError;

    const { data: allergens, error: allergenError } = await supabase
      .from("allergens")
      .insert({ name: "test-detail-milk" })
      .select("id");
    if (allergenError) throw allergenError;
    allergenIds.push(...allergens.map((row) => row.id));

    const { error: allergenLinkError } = await supabase
      .from("menu_item_allergens")
      .insert({ menu_item_id: menuItemId, allergen_id: allergenIds[0] });
    if (allergenLinkError) throw allergenLinkError;

    const { data: meal, error: mealError } = await supabase
      .from("meals")
      .insert({ location_id: locationId, date: testDate, meal_type: "lunch" })
      .select("id")
      .single();
    if (mealError) throw mealError;
    mealId = meal.id;

    const { error: servedError } = await supabase
      .from("meal_items")
      .insert({ meal_id: mealId, menu_item_id: menuItemId, station: "Grill" });
    if (servedError) throw servedError;
  });

  afterAll(async () => {
    if (menuItemId) {
      await supabase.from("menu_item_ingredients").delete().eq("menu_item_id", menuItemId);
      await supabase.from("menu_item_allergens").delete().eq("menu_item_id", menuItemId);
      await supabase.from("meal_items").delete().eq("menu_item_id", menuItemId);
      await supabase.from("menu_items").delete().eq("id", menuItemId);
    }
    if (mealId) {
      await supabase.from("meals").delete().eq("id", mealId);
    }
    if (ingredientIds.length > 0) {
      await supabase.from("ingredients").delete().in("id", ingredientIds);
    }
    if (allergenIds.length > 0) {
      await supabase.from("allergens").delete().in("id", allergenIds);
    }
    if (locationId) {
      await supabase.from("locations").delete().eq("id", locationId);
    }
  });

  it("returns every stored column plus where the item is served", async () => {
    const response = await request(app).get(`/api/menu-items/${menuItemId}`);

    expect(response.status).toBe(200);

    const body = response.body;
    expect(body.id).toBe(String(menuItemId));
    expect(body.name).toBe("Test Detail Chicken");
    expect(body.dietaryTags).toEqual(["halal", "vegetarian"]);
    expect(body.carbonRating).toBe("B");
    expect(body.price).toBe(hasPriceColumn ? TEST_PRICE : null);
    expect(body.sourceUrl).toBe("https://recipe.example/detail-chicken");
    expect(body.healthfulness).toBe(62);
    expect(body.healthfulnessScore).toBe(6.2);

    expect(body.nutrition.servingSize).toBe("1 serving");
    expect(body.nutrition.calories).toBe(200);
    expect(body.nutrition.caloriesFromFat).toBe(40);
    expect(body.nutrition.totalFat).toEqual({ amount: 9, unit: "g", dailyValue: 12 });
    expect(body.nutrition.sodium).toEqual({ amount: 500, unit: "mg", dailyValue: 22 });
    expect(body.nutrition.totalSugars).toEqual({ amount: 4, unit: "g", dailyValue: null });

    expect(body.allergens).toEqual(["test-detail-milk"]);
    expect(body.ingredients).toBe("test-detail-chicken, test-detail-water");

    expect(body.availability).toEqual([
      {
        location: "test-detail-location",
        locationSlug: "test-detail-location",
        locationType: "dining_hall",
        date: testDate,
        mealType: "lunch",
        station: "Grill",
        mealId,
      },
    ]);
  });

  it("is also reachable at the /api/foods alias the frontend asks for", async () => {
    const response = await request(app).get(`/api/foods/${menuItemId}`);

    expect(response.status).toBe(200);
    expect(response.body.id).toBe(String(menuItemId));
  });

  it("returns a 400 when the id is not a menu item id", async () => {
    for (const bad of ["0", "-3", "abc", "12.5"]) {
      const response = await request(app).get(`/api/menu-items/${bad}`);
      expect(response.status).toBe(400);
    }
  });

  it("returns a 404 when no menu item has that id", async () => {
    const response = await request(app).get("/api/menu-items/999999999");

    expect(response.status).toBe(404);
  });
});
