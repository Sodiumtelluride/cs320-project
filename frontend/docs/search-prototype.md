# Header food search

Both search routes accept `query` and repeated `filter` parameters. The backend scores dishes. The frontend decides which rows to display:

- Typing calls `GET /api/search/partial`. Show up to 20 suggestions by descending score, keeping the backend order for ties. Zero scores may appear. Hide the count.
- Enter calls `GET /api/search`. Show every positive score in backend order and count the displayed rows. A large finite score works like any other positive score. For compatibility with the older backend, keep the first row if its score is explicitly `null` (the JSON representation of its pinned `Infinity` score). No other null score qualifies.
- Editing the text switches back to suggestions. Clicking a dish or selecting it with the keyboard and pressing Enter opens its details. Hovering alone does not select a dish.

The backend can add either location field to either route; neither affects which dishes appear:

- `locations: ["Berkshire", "Worcester"]` lists serving locations under the dish, without making a claim about today. The adapter also accepts `diningHalls` (the existing food lookup helper's list) or `location` (a single hall name).
- `locationsToday: ["Worcester"]` adds “Listed today at: Worcester”. Send `[]` only if today's lookup succeeded and found no listings; it adds “Not listed today”. Omit the field if the information is unknown; absent, null, or malformed values show no daily status. The frontend never requests today's menus to fill the line.

The same text appears on selection in the dish dialog. See `lib/search/catalogue.ts` for the adapter and run `npm run test:search` for the component tests.

## Original prototype (PR #36)

Frontend-only component in `components/search/food-search.tsx`, placed between the brand and account controls on desktop. On narrow screens it moves to its own header row.

- Filters the invented local fixtures in `search-demo-data.ts` by food name.
- Results support mouse/touch selection, scrolling, Up/Down, Home/End, Enter, Escape, and normal Tab navigation.
- Selecting a result opens a local item dialog, not a live menu route. Demo/preview labels are intentionally omitted from the visible UI.
- The filter dialog excludes selected reported allergens; unknown-allergen items are also hidden while filters are active. Clear filters restores the list.
- Filters are temporary local component state. No profile reads/writes, search API, new routes, dependencies, migrations, or backend changes are included.

This is an incomplete feature demonstration, not live food availability or allergy guidance. Fixture allergen labels are invented and must not be used for food decisions. Backend integration and real menu navigation require a separately agreed contract and task.

Run component checks from `frontend/` with `npx vitest run --config vitest.search.config.mts`. Also run `npm run lint` and `npm run typecheck`.
