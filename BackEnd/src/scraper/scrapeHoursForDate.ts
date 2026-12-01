import { parse } from "node-html-parser";
import { Scraper } from "./scraper.js";

type LocationHours = {
    name: string;
    postedHours: string;
};

const headerDateFormat = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "2-digit",
    day: "2-digit",
    timeZone: "UTC",
});

export async function scrapeHoursForDate(date: string): Promise<LocationHours[]> {
    const requestedDate = new Date(`${date}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(requestedDate.getTime()) ||
        requestedDate.toISOString().slice(0, 10) !== date) {
        throw new Error("Pass a valid date in YYYY-MM-DD format.");
    }

    // The rolling schedule omits the year. Ignore dates too far away to
    // belong to the same schedule, even if the weekday and month/day match.
    if (Math.abs(requestedDate.getTime() - Date.now()) > 180 * 86_400_000) {
        return [];
    }

    const headerDate = headerDateFormat.format(requestedDate).replace(",", "");
    const page = parse(await new Scraper().runScraper("hours"));
    const table = page.querySelector("table.normal-dining-table-2");
    if (!table) {
        throw new Error("UMass Dining hours table was not found.");
    }

    const column = table.querySelectorAll("thead th").findIndex((header) =>
        header.innerText.replace(/\s+/g, " ").trim().endsWith(headerDate),
    );
    if (column < 1) {
        return [];
    }

    const hours: LocationHours[] = [];
    for (const row of table.querySelectorAll("tbody tr")) {
        const cells = row.querySelectorAll("td");
        if (cells.length <= 1) {
            continue;
        }

        const name = cells[0]?.innerText.replace(/\s+/g, " ").trim();
        const postedHours = cells[column]?.innerText
            .replace(/\s+/g, " ")
            .trim()
            .replace(/\s*[-–—]\s*/g, " - ");
        if (name && postedHours) {
            hours.push({ name, postedHours });
        }
    }

    return hours;
}
