# Header food search

Both search routes accept `query` and repeated `filter` parameters. The backend scores dishes. The frontend decides which rows to display:

- Typing calls `GET /api/search/partial`. Show up to 20 suggestions by descending score, keeping the backend order for ties. Zero scores may appear. Hide the count.
- Enter calls `GET /api/search`. Show every positive score in backend order and count the displayed rows. A large finite score works like any other positive score. For compatibility with the older backend, keep the first row if its score is explicitly `null` (the JSON representation of its pinned `Infinity` score). No other null score qualifies.
- Both routes return every match the backend has, so the list is revealed in pages instead of painted at once: 25 rows at a time, and the next 25 as soon as row 18 of the shown page reaches the bottom edge of the list. Arrowing onto row 18 asks for the same page, and Home/End pull in whatever pages they jump over. Pages are sliced out of the reply that already arrived, so paging sends no extra request and needs no backend change. While rows are still waiting, the footer reads `Showing 25 of 60`; the count above the list always covers the whole reply. Editing the text, changing filters, pressing Enter or retrying starts a new reply, which returns to the first page and the top of the list.
- Editing the text switches back to suggestions. Clicking a dish or selecting it with the keyboard and pressing Enter opens its details. Hovering alone does not select a dish.

Saved profile allergies preselect matching search filters for both suggestions and full search. Changing filters in the search dialog affects only the current search session. The dialog lists any older profile entries the backend cannot match to a supported allergen.

## Search responses

Both routes in PR #54 return an array of rows like this:

```json
{ "mealInfo": { "id": 31, "mealName": "Salmon", "score": 42 }, "locations": ["Worcester"] }
```

`getSearchResults` in `lib/search/catalogue.ts` converts each row to a `SearchDish`. Use `dish.id` for item lookups, even when two dishes have the same name. The name and score are available as `dish.name` and `dish.score`. The backend applies its own relevance cutoff.

For these rows (`dish.source === "mealInfo"`), `dish.locations` holds the returned hall names. Use `dish.locationsToday` for daily availability:

- Partial search sends an empty placeholder without checking menus. `locationsToday` is `undefined`.
- Full search returns today's hall names. An empty array means the server returned no names, which can also happen if its lookup failed.
- Missing or invalid location data leaves `locationsToday` undefined. The dish stays searchable.

These locations are available to components but are not displayed yet. Selecting a dish still uses the existing dialog. The separate menu-item endpoint is not connected here.

The older flat response (`{ id, mealName, score }`) still works. Its optional general locations (`locations`, `diningHalls`, or `location`) and explicit `locationsToday` keep their original labels in the list and dialog. Neither format uses location data to filter out dishes.

Run `npm run test:search` from `frontend/` to exercise both formats.

## Original prototype (PR #36)

Frontend-only component in `components/search/food-search.tsx`, placed between the brand and account controls on desktop. On narrow screens it moves to its own header row.

- Filters the invented local fixtures in `search-demo-data.ts` by food name.
- Results support mouse/touch selection, scrolling, Up/Down, Home/End, Enter, Escape, and normal Tab navigation.
- Selecting a result opens a local item dialog, not a live menu route. Demo/preview labels are intentionally omitted from the visible UI.
- The filter dialog excludes selected reported allergens; unknown-allergen items are also hidden while filters are active. Clear filters restores the list.
- Filters are temporary local component state. No profile reads/writes, search API, new routes, dependencies, migrations, or backend changes are included.

This is an incomplete feature demonstration, not live food availability or allergy guidance. Fixture allergen labels are invented and must not be used for food decisions. Backend integration and real menu navigation require a separately agreed contract and task.

Run component checks from `frontend/` with `npx vitest run --config vitest.search.config.mts`. Also run `npm run lint` and `npm run typecheck`.
