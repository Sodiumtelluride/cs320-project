import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {DEMO_DINING_HALLS} from "@/lib/menus/dining-halls";
import {getAvailableMeals, getCurrentMeal} from "@/lib/menus/meal-times";

function hall(id: string) {
  return DEMO_DINING_HALLS.find((entry) => entry.id === id)!;
}

describe("dining hall meal times", () =>{
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("switches Worcester from breakfast to lunch at 11 am", () => {
        const date = "2026-12-06";
        vi.setSystemTime(new Date(`${date}T15:59:59Z`));
        expect(getCurrentMeal(hall("worcester"), date)).toBe("breakfast");
        vi.setSystemTime(new Date(`${date}T16:00:00Z`));
        expect(getCurrentMeal(hall("worcester"), date)).toBe("lunch");
    })
    it.each(["franklin", "hampshire"])("shows Brunch on weekends until 4:30 pm", (id) => {
        const date = "2026-12-06";
        vi.setSystemTime(new Date(`${date}T21:29:00Z`));
        expect(getAvailableMeals(hall(id), date)).toEqual([
            {id: "lunch", label: "Brunch"},
            {id: "dinner", label: "Dinner"},
        ]);
    })
    it("switches to late night at 9 pm", () =>{
        const date = "2026-12-06";
        vi.setSystemTime(new Date("2026-12-07T01:59:59Z"));
        expect(getCurrentMeal(hall("worcester"), date)).toBe("dinner");
        expect(getCurrentMeal(hall("berkshire"), date)).toBe("dinner");
        vi.setSystemTime(new Date("2026-12-07T02:00:00Z"));
        expect(getCurrentMeal(hall("worcester"), date)).toBe("late-night");
        expect(getCurrentMeal(hall("berkshire"), date)).toBe("late-night");
        expect(getCurrentMeal(hall("hampshire"), date)).toBe("dinner");
        expect(getCurrentMeal(hall("franklin"), date)).toBe("dinner");

    })

})