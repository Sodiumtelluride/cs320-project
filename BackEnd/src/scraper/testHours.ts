import { scrapeHoursForDate } from "./scrapeHoursForDate.js";

const date = process.argv[2];
if (!date) throw new Error("Pass a date in YYYY-MM-DD format.");

const hours = await scrapeHoursForDate(date);
console.log(`Found ${hours.length} listings for ${date}`);
console.table(hours);