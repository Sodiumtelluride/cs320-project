import {populateMenu} from "./populateMenu.js";
import { populateHours } from "./populateHours.js";

export function getFutureDate(daysAhead: number): string{
    const date = new Date();
    date.setDate(date.getDate() + daysAhead);
    return date.toLocaleDateString("en-CA", {
        timeZone: "America/New_York"
    });
}

async function dailyPopulate(){
    const defaultDate = getFutureDate(13);
    const sevenDate = getFutureDate(7);
    const sixDate = getFutureDate(6);
    const today = getFutureDate(0);

    await populateMenu(defaultDate, sevenDate, sixDate);
    await populateHours(today);

}

await dailyPopulate();