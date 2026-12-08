import type { Request, Response } from "express-serve-static-core";
import {supabase} from "../db/supabase.js";
import {getLocation} from "./menus.js";

async function getLocationHours(idOrSlug: string){
    const locationId = /^\d+$/.test(idOrSlug) ? idOrSlug : await getLocation(idOrSlug);
    if (locationId === null) return null;

    const {data, error} = await supabase 
        .from("locations")
        .select("id, name, opens_at, closes_at, hours_date")
        .eq("id", locationId)
        .maybeSingle()

    if(error){
        throw error;
    }

    return data;
        
}

export async function getHours(req: Request, res: Response){
    const location = await getLocationHours(String(req.params.id));

    if(!location){
        return res.status(404).json({error: "Location not found"});
    }
    const today = new Date().toLocaleDateString("en-CA", {
        timeZone: "America/New_York"
    });

    if(location.hours_date !== today){
        return res.status(200).json({
            ...location,
            opens_at: null,
            closes_at: null,
            hours_date: null
        });
    }
    return res.status(200).json(location);
}

export function isOpen(opensAt: string, closesAt: string, currentTime: string){
    if(opensAt == closesAt){
        return false;
    }

    if(closesAt<opensAt){
        return currentTime>=opensAt;
    }

    return currentTime>=opensAt && currentTime<closesAt;
}

export async function getIsOpen(req: Request, res: Response){
    const location = await getLocationHours(String(req.params.id));

    if(!location){
        return res.status(404).json({error: "Location not found"});
    }

    const now = new Date();

    const today = now.toLocaleDateString("en-CA", {
        timeZone: "America/New_York"
    });

    const currentTime = now.toLocaleTimeString("en-GB", {
        timeZone: "America/New_York",
        hour12: false
    });

    if(location.hours_date!== today){
        return res.status(200).json({isOpen: null})
    }

    if(!location.opens_at || !location.closes_at){
        return res.status(200).json({isOpen: false});
    }

    const is_open = isOpen(location.opens_at, location.closes_at, currentTime);


    return res.status(200).json({isOpen: is_open});
}
