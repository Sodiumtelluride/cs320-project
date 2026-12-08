import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  let signedIn = false;
  await page.route("**/api/auth/me", route => route.fulfill({ json: signedIn ? [{ id: "user-id", email: "student@umass.edu", favoriteFoods: [], allergies: [] }] : [] }));
  await page.route("**/api/authenticate", route => { signedIn = true; return route.fulfill({ json: { success: true } }); });
  await page.route("**/api/auth/logout", route => { signedIn = false; return route.fulfill({ json: [] }); });
  await page.route("**/api/users", route => route.fulfill({ status: 409, json: { error: "username already taken" } }));
});

test("guests can navigate to Map, Profile, About, and Menus", async ({ page }) => {
  await page.goto("/");
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  for (const [name, heading] of [["Map", "Campus map"], ["Profile", "Profile"], ["About", "Good food. Great company."], ["Menus", "Choose where to eat"]]) {
    await navigation.getByRole("link", { name, exact: true }).click();
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
  }
  await navigation.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL("/");
});

test("login validates inputs and keeps rejected credentials signed out", async ({ page }) => {
  await page.route("**/api/authenticate", route => route.fulfill({ status: 401, json: { success: false } }));
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Log in", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Welcome back" });
  const email = dialog.getByLabel("Email", { exact: true });
  const password = dialog.getByLabel("Password", { exact: true });
  const submit = dialog.getByRole("button", { name: "Log in", exact: true });
  await submit.click();
  await expect(email).toBeFocused();
  await email.fill("not-an-email");
  await password.fill("Test-password-123");
  await submit.click();
  await expect(email).toBeFocused();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await email.fill("student@example.com");
  await submit.click();
  await expect(dialog.getByRole("alert")).toHaveText("Invalid email or password. Please try again.");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.getByRole("navigation").getByRole("link", { name: "Profile", exact: true }).click();
  await expect(page.getByRole("heading", { name: /browsing as a guest/ })).toBeVisible();
});

test("signup reports mismatched passwords and allows continuing as a guest", async ({ page }) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Sign up", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Create your account" });
  await dialog.getByLabel("Name", { exact: true }).fill("Test Student");
  await dialog.getByLabel("Email", { exact: true }).fill("student@example.com");
  await dialog.getByLabel("Password", { exact: true }).fill("Test-password-123");
  const confirmation = dialog.getByLabel("Confirm password", { exact: true });
  await confirmation.fill("Different-password");
  await dialog.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Your passwords don’t match.");
  await expect(confirmation).toHaveAttribute("aria-invalid", "true");
  await expect(confirmation).toBeFocused();
  await confirmation.fill("Test-password-123");
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("An account with this email already exists.");
  await dialog.getByRole("button", { name: "Continue as guest" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page).toHaveURL("/");
});

test("switching login and signup resets the form and Escape restores focus", async ({ page }) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Log in", exact: true });
  await trigger.click();
  await page.getByRole("dialog").getByLabel("Email", { exact: true }).fill("student@example.com");
  await page.getByRole("dialog").getByRole("button", { name: "Sign up", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Create your account" })).toBeVisible();
  await expect(page.getByRole("dialog").getByLabel("Email", { exact: true })).toHaveValue("");
  await page.getByRole("dialog").getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Welcome back" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(trigger).toBeFocused();
});


test("verified login preserves the current URL, logout clears state, and reload restores session", async ({ page }) => {
  let signedIn = false;
  await page.route("**/api/auth/me", route => route.fulfill({ json: signedIn ? [{ id: "user-id", email: "student@umass.edu", favoriteFoods: [], allergies: [] }] : [] }));
  await page.route("**/api/auth/logout", route => { signedIn = false; return route.fulfill({ json: [] }); });
  await page.route("**/api/authenticate", async route => {
    signedIn = true;
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ username: "student@umass.edu", password: "Test-password-123" });
    await route.fulfill({ json: { success: true } });
  });
  await page.goto("/about?from=home");
  async function login(expectedUrl: string) {
    await page.getByRole("button", { name: "Log in", exact: true }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Email", { exact: true }).fill("student@umass.edu");
    await dialog.getByLabel("Password", { exact: true }).fill("Test-password-123");
    await dialog.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("Signed in", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(expectedUrl);

  }
  await login("/about?from=home");
  await page.getByRole("navigation").getByRole("link", { name: "Profile", exact: true }).click();
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page.getByRole("heading", { name: /browsing as a guest/ })).toBeVisible();
  await login("/profile");
  await page.reload();
  await expect(page.getByText("student@umass.edu", { exact: true })).toBeVisible();
});


test("profile allergy choices apply to suggestions and full search", async ({ page }) => {
  let allergies = ["milk", "Kiwi"];
  await page.route("**/api/auth/me", route => route.fulfill({
    json: [{ id: "user-id", email: "student@umass.edu", favoriteFoods: [], allergies }],
  }));
  await page.route("**/api/users/user-id/allergies", route => {
    const body = route.request().postDataJSON();
    allergies = route.request().method() === "PUT" ? body.allergies : allergies.filter(a => a !== body.allergy);
    return route.fulfill({ json: {} });
  });
  await page.route("**/api/search**", route => route.fulfill({ json: [] }));
  await page.goto("/profile");
  const dropdown = page.getByRole("combobox", { name: "Add to allergies" });
  await expect(dropdown.locator('option[value="Milk"]')).toBeDisabled();
  await dropdown.selectOption("Fish");
  await dropdown.locator("xpath=ancestor::form").getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Fish" })).toBeVisible();
  await expect(dropdown).toBeEnabled();
  await page.reload();

  const search = page.getByRole("combobox", { name: "Search food items" });
  const partial = page.waitForRequest(req => new URL(req.url()).pathname === "/api/search/partial");
  await search.fill("rice");
  expect(new URL((await partial).url()).searchParams.getAll("filter").sort()).toEqual(["Fish", "Milk"]);
  const full = page.waitForRequest(req => new URL(req.url()).pathname === "/api/search");
  await search.press("Enter");
  expect(new URL((await full).url()).searchParams.getAll("filter").sort()).toEqual(["Fish", "Milk"]);
  await page.getByRole("button", { name: /Search filters/ }).click();
  const panel = page.getByRole("dialog", { name: "Search filters" });
  await expect(panel.getByRole("checkbox", { name: "Fish", exact: true })).toBeChecked();
  await expect(panel.getByText(/without a matching search filter: Kiwi/)).toBeVisible();
  await panel.getByRole("button", { name: "Clear filters" }).click();
  await panel.getByRole("button", { name: "Done" }).click();
  expect(allergies).toEqual(["milk", "Kiwi", "Fish"]);
  await page.getByRole("button", { name: "Remove Fish" }).click();
  await expect(dropdown.locator('option[value="Fish"]')).toBeEnabled();
  await dropdown.selectOption("Fish");
  await dropdown.locator("xpath=ancestor::form").getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Fish" })).toBeVisible();
  const refreshed = page.waitForRequest(req => {
    const url = new URL(req.url());
    return url.pathname === "/api/search/partial" && url.searchParams.get("query") === "beans";
  });
  await search.fill("beans");
  expect(new URL((await refreshed).url()).searchParams.getAll("filter")).toEqual(["Fish"]);
});

test("typing during session restoration keeps the query and uses saved filters", async ({ page }) => {
  let releaseSession!: () => void;
  const pending = new Promise<void>(resolve => { releaseSession = resolve; });
  await page.route("**/api/auth/me", async route => {
    await pending;
    await route.fulfill({ json: [{ id: "user-id", email: "student@umass.edu", favoriteFoods: [], allergies: ["Fish"] }] });
  });
  const requests: URL[] = [];
  await page.route("**/api/search**", route => {
    requests.push(new URL(route.request().url()));
    return route.fulfill({ json: [] });
  });
  await page.goto("/");
  const search = page.getByRole("combobox", { name: "Search food items" });
  await search.fill("rice");
  await expect(page.getByRole("button", { name: "Log in", exact: true }).first()).toBeDisabled();
  releaseSession();
  await expect(page.getByText("Signed in", { exact: true })).toBeVisible();
  await expect(search).toHaveValue("rice");
  await expect(search).toBeFocused();
  await expect(page.getByText("No result found", { exact: true })).toBeVisible();
  expect(requests.map(url => [url.pathname, url.searchParams.get("query"), url.searchParams.getAll("filter")]))
    .toEqual([["/api/search/partial", "rice", ["Fish"]]]);
});
