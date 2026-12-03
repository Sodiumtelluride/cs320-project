import {supabase} from "./supabase.js";
import {scrapeHoursForDate} from "../scraper/scrapeHoursForDate.js";


const locationNames: Record<string, string> = {
    "Worcester Commons": "worcester",
    "Franklin Dining Commons": "franklin",
    "Hampshire Dining Commons": "hampshire",
    "Berkshire Dining Commons": "berkshire"
};

type LocationHours = {
    name: string;
    postedHours: string;
}

export function convertTime(time: string): string {
    time = time.trim().toUpperCase();

    if(time === "MIDNIGHT"){
        return "00:00";
    }

    const match = time.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/);

    if(!match){
        throw new Error("invalid time");
    }

    let hours = Number(match[1]);
    const minutes = match[2] ?? "00";

    if(hours<1 || hours>12 || Number(minutes)>59){
        throw new Error("invalid time");
    }

    hours = hours % 12;

    

    if(match[3] == "PM"){
        hours +=12;
    }

    return `${String(hours).padStart(2, "0")}:${minutes}`;
}

export function parseHours(postedHours: string){
    if(postedHours.trim().toUpperCase() === "CLOSED"){
        return {
            opens_at: null,
            closes_at: null
        };
    }

    const times = postedHours.split(" - ");

    if(times.length !== 2){
        throw new Error("invalid hours");
    }

    return {
        opens_at: convertTime(times[0]!),
        closes_at: convertTime(times[1]!)
    };
}

export async function populateLocationHours(hours: LocationHours[], date: string){

    if(!hours.length){
        console.warn("No hours published")
    }

    for (const {name, postedHours} of hours){
        const locationName = locationNames[name] ?? name;
        const parsedHours = parseHours(postedHours);

        const {data, error} = await supabase  
            .from("locations")
            .update({
                ...parsedHours,
                hours_date: date
            })
            .eq("name", locationName)
            .select("id");

        if(error){
            throw error;
        }  
    }
}

export async function populateHours(date: string){
    const hours = await scrapeHoursForDate(date);
    await populateLocationHours(hours, date);
}

