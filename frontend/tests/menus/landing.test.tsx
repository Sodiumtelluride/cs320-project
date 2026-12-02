import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AuthProvider } from "@/components/auth/auth-provider";
import { authAdapter } from "@/lib/auth";
import Home from "@/app/page";
import About from "@/app/about/page";
import MenusRoute from "@/app/menus/page";
import { Menus } from "@/components/menus/menus";
import { MenuPage } from "@/menus/menu-page";
import { DEMO_DINING_HALLS } from "@/lib/menus/dining-halls";
import { createMockMenuDataSource } from "@/lib/menus/mock-menu-data-source";
import { menuHref } from "@/lib/menus/links";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-19T16:00:00Z"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

describe("Dining landing and navigation", () => {
  it("requests a signed-in user's recommendation only on click and retries on demand", async () => {
    const fetchPick = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({}, { status: 503 }))
      .mockResolvedValueOnce(Response.json({
        diningHall: { id: "worcester", name: "Worcester" }, meal: "lunch", date: "2026-10-19",
      }));
    const adapter = { ...authAdapter, getUser: async () => ({ id: "1", email: "student@example.edu" }) };
    render(<AuthProvider adapter={adapter}><Home /></AuthProvider>);

    const findPick = await screen.findByRole("button", { name: "Find my dining hall" });
    expect(fetchPick).not.toHaveBeenCalled();
    fireEvent.click(findPick);

    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(fetchPick).toHaveBeenCalledTimes(1);
    expect(fetchPick).toHaveBeenCalledWith("/api/search/best-dining-hall", expect.objectContaining({ credentials: "include" }));
    fireEvent.click(retry);

    const card = screen.getByRole("region", { name: "Best dining hall for you" });
    const menu = await within(card).findByRole("link", { name: "View Worcester menu" });
    expect(menu.getAttribute("href")).toBe("/menus?hall=worcester&date=2026-10-19&meal=lunch");
    expect(fetchPick).toHaveBeenCalledTimes(2);
  });

  it("opens with four linked dining halls rather than the About content", () => {
    render(<AuthProvider adapter={{ ...authAdapter, getUser: async () => null }}><Home /></AuthProvider>);
    expect(screen.getByRole("heading", { name: "Choose where to eat" })).toBeTruthy();
    for (const hall of DEMO_DINING_HALLS) {
      expect(screen.getByRole("link", { name: `View ${hall.name} menu` }).getAttribute("href")).toBe(`/menus?hall=${hall.id}`);
    }
    expect(screen.queryByText("More than a meal.")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByRole("link", { name: "About UMass Dining" }).getAttribute("href")).toBe("/about");
  });

  it("keeps the About page available at its own route", () => {
    render(<About />);
    expect(screen.getByRole("heading", { name: "Good food.Great company." })).toBeTruthy();
  });

  it("shows the location list when /menus has no selected hall", async () => {
    render(await MenusRoute({ searchParams: Promise.resolve({}) }));
    expect(screen.getAllByRole("link", { name: /^View .+ menu$/ })).toHaveLength(4);
  });

  it("returns an unknown hall to the list with an explanation", async () => {
    render(await MenusRoute({ searchParams: Promise.resolve({ hall: "unknown" }) }));
    expect(screen.getByRole("alert").textContent).toContain("That dining location is not available");
    expect(screen.getAllByRole("link", { name: /^View .+ menu$/ })).toHaveLength(4);
  });

  it("passes a direct link's hall, date, and meal into the menu", async () => {
    const page = await MenusRoute({ searchParams: Promise.resolve({ hall: "worcester", date: "2026-10-20", meal: "dinner" }) });
    expect(page.props.initialHallId).toBe("worcester");
    expect(page.props.initialDate).toBe("2026-10-20");
    expect(page.props.initialMeal).toBe("dinner");
  });

  it("normalizes invalid dates and meals to supported selections", async () => {
    const page = await MenusRoute({ searchParams: Promise.resolve({ hall: "hampshire", date: "2026-02-30", meal: "grab-n-go" }) });
    expect(page.props.initialDate).not.toBe("2026-02-30");
    expect(page.props.initialDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(page.props.initialMeal).toBe("lunch");
  });

  it.each(["2026-10-18", "2026-11-02"])("uses today's date for an out-of-range menu link (%s)", async (date) => {
    const page = await MenusRoute({ searchParams: Promise.resolve({ hall: "berkshire", date }) });
    expect(page.props.initialDate).toBe("2026-10-19");
  });

  it("keeps all locations visible as blocks and requests the selected hall", async () => {
    const source = createMockMenuDataSource({ latencyMs: 0 });
    const getMenu = vi.spyOn(source, "getMenu");
    render(<Menus diningHalls={DEMO_DINING_HALLS} dataSource={source} initialDate="2026-10-20" />);
    for (const hall of DEMO_DINING_HALLS) {
      fireEvent.click(screen.getByRole("button", { name: `Select ${hall.name}` }));
      await waitFor(() => expect(getMenu.mock.calls.at(-1)?.[0].diningHallId).toBe(hall.id));
      expect(screen.getByRole("button", { name: `Select ${hall.name}` }).getAttribute("aria-pressed")).toBe("true");
    }
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("keeps the selected hall, date, and meal in the URL", async () => {
    render(<MenuPage initialHallId="berkshire" initialDate="2026-10-20" dataSource={createMockMenuDataSource({ latencyMs: 0 })} />);
    fireEvent.click(screen.getByRole("button", { name: "Select Franklin" }));
    fireEvent.click(screen.getByRole("button", { name: "Dinner" }));
    const params = new URLSearchParams(window.location.search);
    expect(params.get("hall")).toBe("franklin");
    expect(params.get("date")).toBe("2026-10-20");
    expect(params.get("meal")).toBe("dinner");
    await screen.findByRole("region", { name: "Dinner menu" });
  });

  it("encodes menu identifiers when building links", () => {
    expect(menuHref("hall & cafe", { date: "2026-10-20", meal: "lunch" })).toBe("/menus?hall=hall+%26+cafe&date=2026-10-20&meal=lunch");
  });
});
