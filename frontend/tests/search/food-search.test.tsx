import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { FoodSearch } from "@/components/search/food-search";
import { getSearchResults } from "@/lib/search/catalogue";
import { responseCookiesToRequestCookies } from "next/dist/server/web/spec-extension/adapters/request-cookies";

vi.mock("@/components/menus/favorite-food-toggle", () => ({ FavoriteFoodToggle: () => null }));

const fetcher = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const ok = (body: unknown) => Promise.resolve(Response.json(body));
const row = (id: number, mealName: string, score: number | null = 0) => ({ id, mealName, score });
const food = (id: number, name: string, extra: Record<string, unknown> = {}) => ({
  id: String(id), name, dietaryTags: [], allergens: null, ingredients: null, healthfulnessScore: null, carbonRating: null, nutrition: null, updatedAt: null, sourceUrl: null, ...extra,
});

beforeEach(() => { fetcher.mockReset(); vi.stubGlobal("fetch", fetcher); vi.stubEnv("NEXT_PUBLIC_SEARCH_NUTRITION_ENABLED", "0"); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

function start(text = "") {
  render(<FoodSearch />);
  const input = screen.getByRole<HTMLInputElement>("combobox", { name: "Search food items" });
  fireEvent.focus(input);
  if (text) fireEvent.change(input, { target: { value: text } });
  return input;
}
function request(index: number) {
  return new URL(fetcher.mock.calls[index][0], "http://localhost");
}
function filters() {
  fireEvent.click(screen.getByRole("button", { name: /^Search filters/ }));
  return within(screen.getByRole("dialog", { name: "Search filters" }));
}

describe("Catalogue search", () => {
  it("keeps meal IDs, scores and daily halls without treating partial placeholders as a daily lookup", async () => {
    const salmon = row(31, "Salmon", 100100000);
    fetcher.mockImplementationOnce(() => ok([{ mealInfo: salmon, locations: [] }]))
      .mockImplementationOnce(() => ok([
        { mealInfo: row(30, "Unscored", null), locations: [] }, // Only flat results used null for the top match.
        { mealInfo: salmon, locations: ["Worcester", "Franklin"] },
        { mealInfo: row(32, "Salmon", 22.5), locations: [] },
        { mealInfo: row(33, "Salmon bowl", 11), locations: [null] },
      ]));
    const signal = new AbortController().signal;
    const [suggestion] = await getSearchResults("/api/search/partial?query=sa", "partial", signal);
    expect(suggestion.locationsToday).toBeUndefined();
    const results = await getSearchResults("/api/search?query=salmon", "full", signal);
    expect(results).toMatchObject([
      { id: 31, name: "Salmon", score: 100100000, locations: ["Worcester", "Franklin"], locationsToday: ["Worcester", "Franklin"] },
      { id: 32, name: "Salmon", score: 22.5, locationsToday: [] },
      { id: 33, name: "Salmon bowl", score: 11, locationsToday: undefined },
    ]);
  });

  it("passes the selected mealInfo ID to the existing dialog without displaying new hall names", async () => {
    vi.stubEnv("NEXT_PUBLIC_SEARCH_NUTRITION_ENABLED", "1");
    fetcher.mockImplementation(url => url.startsWith("/api/search-nutrition/")
      ? ok(food(31, "Salmon", { nutrition: { calories: 210 } }))
      : ok([{ mealInfo: row(31, "Salmon", 42), locations: ["Worcester"] }]));
    const input = start("sa");
    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByText("1 result");
    fireEvent.click(screen.getByRole("option", { name: "Salmon" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Salmon" }));
    await dialog.findByText("210");
    expect(dialog.queryByText(/Worcester/)).toBeNull();
    expect(fetcher.mock.calls.at(-1)?.[0]).toBe("/api/search-nutrition/31");
  });

  it("makes no request for focus, blank text, or changing filters without text", async () => {
    vi.useFakeTimers();
    const input = start("   ");
    const panel = filters();
    fireEvent.click(panel.getByRole("checkbox", { name: "Milk" }));
    fireEvent.click(panel.getByRole("button", { name: "Done" }));
    fireEvent.keyDown(input, { key: "Enter" });
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(fetcher).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("keeps tied suggestions in backend order without a count, even when all scores are zero", async () => {
    fetcher.mockImplementation(() => ok([row(37, "Chili"), row(15, "Cold noodles"), row(4, "Winter squash")]));
    start(" rice");
    const options = await screen.findAllByRole("option");
    expect(options.map(option => option.textContent)).toEqual(["Chili", "Cold noodles", "Winter squash"]);
    expect(screen.queryByText(/^\d+ results?$/)).toBeNull();
    expect(request(0).pathname).toBe("/api/search/partial");
    expect([...request(0).searchParams]).toEqual([["query", "rice"]]); // No date or hall.
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("shows the 20 highest scores while typing, counts all positive matches on Enter, and resets on edit", async () => {
    const dishes = Array.from({ length: 25 }, (_, i) => ({ mealInfo: row(i + 1, "Dish " + i, i), locations: [] }));
    fetcher.mockImplementation(url => ok(url.startsWith("/api/search?") ? [...dishes].reverse() : dishes));
    const input = start("sal");
    const suggestions = await screen.findAllByRole("option");
    expect(suggestions.map(option => option.textContent)).toEqual(
      Array.from({ length: 20 }, (_, i) => "Dish " + (24 - i))
    );
    expect(screen.queryByText(/^\d+ results?$/)).toBeNull();
    fireEvent.mouseMove(suggestions[0]);
    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByText("24 results");
    expect(screen.getAllByRole("option")).toHaveLength(24);
    expect(screen.queryByRole("option", { name: "Dish 0" })).toBeNull();

    fireEvent.change(input, { target: { value: "salm" } });
    expect(await screen.findAllByRole("option")).toHaveLength(20);
    expect(screen.queryByText(/^\d+ results?$/)).toBeNull();
  });

  it("paints 25 rows, reveals 25 more on each scroll, and stops at the end of the reply", async () => {
    const dishes = Array.from({ length: 60 }, (_, i) => row(i + 1, "Dish " + i, 100 + i));
    fetcher.mockImplementation(() => ok(dishes));
    const input = start("dish");
    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByText("60 results"); // the count covers the whole reply, not one page
    const list = screen.getByRole("listbox");
    expect(within(list).getAllByRole("option")).toHaveLength(25);
    expect(screen.getByText(/^Showing 25 of 60/)).toBeTruthy();
    expect(within(list).queryByRole("option", { name: "Dish 25" })).toBeNull();

    fireEvent.scroll(list);
    expect(within(list).getAllByRole("option")).toHaveLength(50);
    expect(within(list).queryByRole("option", { name: "Dish 25" })).toBeTruthy();
    expect(screen.getByText(/^Showing 50 of 60/)).toBeTruthy();

    fireEvent.scroll(list); // the last page is the end of what the backend sent
    fireEvent.scroll(list);
    expect(within(list).getAllByRole("option")).toHaveLength(60);
    expect(screen.queryByText(/^Showing/)).toBeNull();
    expect(screen.getByText("60 results")).toBeTruthy();
  });

  it("pulls in the next page while arrowing so the highlighted row is always in the list", async () => {
    const dishes = Array.from({ length: 60 }, (_, i) => row(i + 1, "Dish " + i, 100 + i));
    fetcher.mockImplementation(() => ok(dishes));
    const input = start("dish");
    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByText("60 results");
    expect(screen.getAllByRole("option")).toHaveLength(25);

    for (let index = 0; index < 18; index++) fireEvent.keyDown(input, { key: "ArrowDown" });
    const shown = screen.getAllByRole("option");
    expect(shown).toHaveLength(50); // reaching the 18th row already asked for the next 25
    expect(input.getAttribute("aria-activedescendant")).toBe(shown[17].id);

    fireEvent.keyDown(input, { key: "End" });
    const all = screen.getAllByRole("option");
    expect(all).toHaveLength(60);
    expect(input.getAttribute("aria-activedescendant")).toBe(all[59].id);
  });

  it("starts a new reply at the first page and leaves capped suggestions alone", async () => {
    const dishes = Array.from({ length: 60 }, (_, i) => row(i + 1, "Dish " + i, 100 + i));
    fetcher.mockImplementation(() => ok(dishes));
    const input = start("dish");
    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByText("60 results");
    fireEvent.scroll(screen.getByRole("listbox"));
    expect(screen.getAllByRole("option")).toHaveLength(50);

    fireEvent.change(input, { target: { value: "soup" } });
    expect(await screen.findAllByRole("option")).toHaveLength(20); // suggestions keep their 20-row limit
    expect(screen.queryByText(/^Showing/)).toBeNull();
  });

  it("shows serving halls independently of today's listings on the row and in the selected dish", async () => {
    fetcher.mockImplementation(url => url.startsWith("/api/search-nutrition/") ? ok(food(1, "Chili")) : ok([
      { ...row(1, "Chili"), locations: ["Berkshire", "Worcester"] },
      { ...row(2, "Cold noodles"), locations: ["Franklin", "Hampshire"], locationsToday: ["Hampshire"] },
      { ...row(3, "Pilaf"), locations: ["Franklin"], locationsToday: [] },
      { ...row(4, "Stew"), locationsToday: ["Worcester"] },
    ]));
    start("food");
    const [chili, noodles, pilaf, stew] = await screen.findAllByRole("option");
    expect(chili.textContent).toBe("Chili Locations: Berkshire, Worcester");
    expect(noodles.textContent).toBe("Cold noodles Locations: Franklin, Hampshire · Listed today at: Hampshire");
    expect(pilaf.textContent).toBe("Pilaf Locations: Franklin · Not listed today");
    expect(stew.textContent).toBe("Stew Listed today at: Worcester");
    fireEvent.click(chili);
    const dialog = within(await screen.findByRole("dialog", { name: "Chili" }));
    expect(dialog.getByText("Locations: Berkshire, Worcester")).toBeTruthy();
    expect(dialog.queryByText(/today/i)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("omits unusable optional metadata without losing the dish or any other valid location information", async () => {
    fetcher.mockImplementation(() => ok([
      { ...row(1, "Tempeh"), locations: ["Franklin"], locationsToday: null },
      { ...row(2, "Pasta"), locations: [" Berkshire ", "Berkshire"], locationsToday: [null] },
      { ...row(3, "Rice"), locations: [null], locationsToday: ["Worcester"] },
      { ...row(4, "Soup"), locations: [], locationsToday: "unknown" },
    ]));
    start("dish");
    const options = await screen.findAllByRole("option");
    expect(options.map(option => option.textContent)).toEqual([
      "Tempeh Locations: Franklin", "Pasta Locations: Berkshire", "Rice Listed today at: Worcester", "Soup",
    ]);
  });

  it("sends all choices to the backend; does not re-filter its response by names or missing allergen metadata", async () => {
    fetcher.mockImplementation(url => ok(
      new URL(url, "http://test").searchParams.has("filter")
        ? [row(4, "Dish without allergen metadata")] : [row(9, "Unfiltered dish")]
    ));
    start("soy");
    await screen.findByRole("option", { name: /Unfiltered dish/ });
    const panel = filters();
    expect(panel.getAllByRole("checkbox")).toHaveLength(14);
    for (const label of ["Tree Nuts", "Milk", "Vegetarian", "Vegan", "Halal"]) {
      fireEvent.click(panel.getByRole("checkbox", { name: label }));
    }
    fireEvent.click(panel.getByRole("button", { name: "Done" }));
    await screen.findByRole("option", { name: /without allergen metadata/ });
    expect(screen.queryByRole("option", { name: /Unfiltered dish/ })).toBeNull();
    const filtered = request(fetcher.mock.calls.length - 1);
    expect(filtered.searchParams.getAll("filter")).toEqual(["Tree Nuts", "Milk", "Vegetarian", "Plant Based", "Halal"]);
    expect(filtered.searchParams.get("query")).toBe("soy");
    const reopened = filters();
    fireEvent.click(reopened.getByRole("button", { name: "Clear filters" }));
    fireEvent.click(reopened.getByRole("button", { name: "Done" }));
    await screen.findByRole("option", { name: /Unfiltered dish/ });
    expect(request(fetcher.mock.calls.length - 1).searchParams.has("filter")).toBe(false);
  });

  it("debounces typing and ignores an older reply even if it arrives after the latest one", async () => {
    let complete!: (value: Response) => void;
    fetcher.mockImplementationOnce(() => new Promise<Response>(resolve => { complete = resolve; }));
    fetcher.mockImplementation(() => ok([row(2, "New result")]));
    const input = start("r");
    fireEvent.change(input, { target: { value: "ri" } });
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    expect(request(0).searchParams.get("query")).toBe("ri");
    fireEvent.change(input, { target: { value: "rice" } });
    await screen.findByRole("option", { name: /New result/ });
    expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true);
    await act(async () => { complete(Response.json([row(1, "Stale result")])); });
    expect(screen.queryByRole("option", { name: /Stale result/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear food search" }));
    expect(input.value).toBe("");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it.each([Infinity, 1_000_000_000])("keeps the top score (%s) and small positives, but drops other nulls, zero and negatives", async topScore => {
    fetcher.mockImplementation(url => ok(url.startsWith("/api/search?") ? [
      { ...row(7, "Full search first", topScore), diningHalls: ["Franklin", "Hampshire"] },
      { ...row(8, "Full search second", 0.001), location: "Berkshire" },
      row(9, "Zero"), row(10, "Negative", -1), row(11, "Unscored", null),
    ] : [row(3, "Suggestion")]));
    const input = start("rice");
    await screen.findByRole("option", { name: /Suggestion/ });
    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByRole("option", { name: "Full search first Locations: Franklin, Hampshire" });
    expect(screen.getByRole("option", { name: "Full search second Locations: Berkshire" })).toBeTruthy();
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(screen.getByText("2 results")).toBeTruthy();
    expect(request(1).pathname).toBe("/api/search");
    expect(request(1).searchParams.get("query")).toBe("rice");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows an empty full search when even the first score is zero", async () => {
    fetcher.mockImplementation(() => ok([row(1, "Rice"), row(2, "Soup")]));
    const input = start("xyz");
    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByText("No result found");
    expect(screen.getByText("0 results")).toBeTruthy();
    expect(screen.queryAllByRole("option")).toHaveLength(0);
  });

  it("distinguishes a failed request from a successfully empty list and allows retry", async () => {
    fetcher.mockRejectedValueOnce(new TypeError("offline")).mockImplementation(() => ok([]));
    const input = start("ramen");
    await screen.findByRole("alert");
    expect(screen.queryByText("No result found")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry search" }));
    await screen.findByText("No result found");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input.getAttribute("aria-activedescendant")).toBeNull();
  });

  it.each([new Response(null, { status: 503 }), Response.json({ meals: [] }), Response.json([{ mealInfo: { id: "oops", mealName: "Invalid" }, locations: [] }])])(
    "reports an HTTP or malformed reply as unavailable", async response => {
      fetcher.mockResolvedValue(response);
      start("soup");
      await screen.findByRole("alert");
      expect(screen.queryByText("No result found")).toBeNull();
    }
  );

  it("keeps keyboard navigation and closes the results when focus leaves or someone presses Escape", async () => {
    fetcher.mockImplementation(() => ok([row(1, "First"), row(2, "Second")]));
    const input = start("dish");
    const options = await screen.findAllByRole("option");
    for (const [key, index] of [["ArrowUp", 1], ["ArrowDown", 0], ["End", 1], ["Home", 0]] as const) {
      fireEvent.keyDown(input, { key }); expect(input.getAttribute("aria-activedescendant")).toBe(options[index].id);
    }
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input.getAttribute("aria-expanded")).toBe("false");
    fireEvent.focus(input); fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.focus(input); fireEvent.blur(input, { relatedTarget: document.body });
    expect(screen.queryByRole("listbox")).toBeNull();
  });
  it("correctly starts enhanced search when the query reaches fix characters", async() =>{
    fetcher.mockImplementation(url => ok(
      url.startsWith("/api/search?")
        ? [row(2, "Enhanced Search", 10)]
        : [row(1, "Fast Search")]
    ))

    const input = start("pizz");
    expect(await screen.findByRole("option", {name: "Fast Search"})).toBeTruthy();
    expect(request(0).pathname).toBe("/api/search/partial");
    expect(fetcher).toHaveBeenCalledTimes(1);

    fireEvent.change(input, {target: {value: "pizza"}});
    expect(await screen.findByRole("option", {name: "Enhanced Search"})).toBeTruthy();

  })
  it("keeps fast suggestions visible after typing a space while enhanced loads", async() =>{
    let finishSearch!: (repsonse: Response) => void;
    const pendingSearch = new Promise<Response>(resolve => {finishSearch = resolve});

    fetcher.mockImplementation(url =>
      url.startsWith("/api/search?")
        ? pendingSearch
        : ok([row(1, "Fast Search")])
    )  
    const input = start("rice");
    await screen.findByRole("option", {name: "Fast Search"});
    fireEvent.change(input, {target: {value: "rice "}})
    expect(screen.getByRole("option", {name: "Fast Search"})).toBeTruthy();

    finishSearch(Response.json([row(2, "Enhanced Search", 10)]))

    expect(await screen.findByRole("option", {name: "Enhanced Search"})).toBeTruthy();
    expect(screen.queryByRole("option", {name: "Fast Search"})).toBeNull();


  })
});

describe("Nutrition on selection", () => {
  it("opens the in-page popup without calling an unpublished route, and returns to the same filtered search", async () => {
    fetcher.mockImplementation(url => url.startsWith("/api/search-nutrition/") ? ok(food(12, "Broccoli")) : ok([row(12, "Broccoli")]));
    const input = start();
    const panel = filters();
    fireEvent.click(panel.getByRole("checkbox", { name: "Milk" }));
    fireEvent.click(panel.getByRole("button", { name: "Done" }));
    fireEvent.change(input, { target: { value: "broc" } });
    const dish = await screen.findByRole("option", { name: /Broccoli/ });
    fireEvent.click(dish);
    const dialog = within(await screen.findByRole("dialog", { name: "Broccoli" }));
    expect(await dialog.findByRole("heading", { name: "Nutrition Facts" })).toBeTruthy();
    expect(dialog.queryByText(/today|^locations:/i)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
    fireEvent.click(dialog.getByRole("button", { name: /Close/ }));
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(input.value).toBe("broc");
    expect(screen.getByRole("button", { name: "Search filters, 1 selected" })).toBeTruthy();
  });

  it("when configured, loads facts only for the chosen ID (including a dish not listed today)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SEARCH_NUTRITION_ENABLED", "1");
    fetcher.mockImplementation(url => url.startsWith("/api/search-nutrition/")
      ? ok(food(14, "Falafel", { nutrition: { calories: 236, sodium: { amount: 45, unit: "mg" } } }))
      : ok([{ ...row(14, "Falafel"), locationsToday: [] }, row(30, "Fava beans")]));
    const input = start("fa");
    await screen.findAllByRole("option");
    expect(fetcher).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    const dialog = within(await screen.findByRole("dialog", { name: "Falafel" }));
    expect(await dialog.findByText("236")).toBeTruthy();
    expect(dialog.getByText("45mg")).toBeTruthy();
    expect(request(1).pathname).toBe("/api/search-nutrition/14");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(input.value).toBe("fa");
  });

  it("distinguishes unavailable nutrition from a dish with no recorded values", async () => {
    vi.stubEnv("NEXT_PUBLIC_SEARCH_NUTRITION_ENABLED", "1");
    fetcher.mockImplementationOnce(() => ok([row(3, "Soup")]))
      .mockImplementationOnce(() => ok({ error: "no nutrition service" }))
      .mockImplementationOnce(() => ok(food(3, "Soup")));
    start("sou");
    fireEvent.click(await screen.findByRole("option", { name: /Soup/ }));
    const dialog = within(await screen.findByRole("dialog", { name: "Soup" }));
    await dialog.findByRole("alert");
    fireEvent.click(dialog.getByRole("button", { name: "Try again" }));
    expect(await dialog.findByText(/Nutrition information has not been provided/)).toBeTruthy();
  });
});