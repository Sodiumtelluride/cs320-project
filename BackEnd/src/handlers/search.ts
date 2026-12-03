import type { Request, Response } from "express-serve-static-core";
import type { SearchQuery } from "../dtos/SearchQuery.dto.js";
import { Searcher, type SearchResult } from "../searching/searcher.js";
import { supabase } from '../db/supabase.js';

function enforceFilterArr(filter? :string | string[]) : string[]{
    if(!filter) return [];
    if(typeof(filter) === "string") return [filter];
    return filter;
}

let cachedLocations = new Map<number, string[]>();
let cachedDate = "";


export async function search(
  request: Request<{}, {}, {}, SearchQuery>,
  response: Response
) {
    const query = request.query.query?.trim();
    if(!query) {
        return response.status(400).json({error : "Missing parameter: query"});
    }

    const filter = enforceFilterArr(request.query.filter);
    const userID = request.query.userID; // not used for now, implement in future pr.
    return response.status(200).json(await handleSearch(query, filter, userID, true));
    
}

export async function partialSearch(
  request: Request<{}, {}, {}, SearchQuery>,
  response: Response
) {
    const query = request.query.query?.trim();
    if(!query) {
        return response.status(400).json({error : "Missing parameter: query"});
    }

    const filter = enforceFilterArr(request.query.filter);
    const userID = request.query.userID; // not used for now, implement in future pr.
    return response.status(200).json(await handleSearch(query, filter, userID, false));
    
}

async function updateForDay(date : string) {
    const locations = new Map<number, string[]>();

    const { data, error } = await supabase
    .from("meal_items")
    .select(`
        menu_item_id,
        meals!inner (
        date,
        locations!inner ( name )
        )
    `)
    .eq("meals.date", date)
    .limit(100000);
    if(error) {
        console.error(error);
        return [];
    }
    
    for (const row of data) {
        const locationName = (row.meals as any)?.locations?.name;
        if (!locationName) continue;

        if (!locations.has(row.menu_item_id)) {
            locations.set(row.menu_item_id, [locationName]);
        } else {
            const existing = locations.get(row.menu_item_id)!;
            if (!existing.includes(locationName)) {
                existing.push(locationName);
            }
        }
    }
    cachedLocations = locations;
    cachedDate = date;
}

async function handleSearch(query : string, filter : string[], userID : number, isAdvanced : boolean){
    const rawResult = await (isAdvanced? Searcher.getInstance().advancedSearch(query,filter) : Searcher.getInstance().partialInputSearch(query,filter));

    const slicedResult = rawResult;
    if(!isAdvanced) return slicedResult.map(result => ({mealInfo : result, locations : []})).filter(result => result.mealInfo.score >= 10);
    const finalResult = [] as {mealInfo : SearchResult, locations : string[]}[];

    const date = new Date();
    
    const today =date.getFullYear().toString() + "-" + (date.getMonth() + 1).toString().padStart(2, "0") + "-" + date.getDate().toString().padStart(2, "0");

    if(today !== cachedDate) await updateForDay(today);

    for(const result of slicedResult){
        const locations = cachedLocations.get(result.id) ?? [];
        finalResult.push({ mealInfo: result, locations });
    }

    return finalResult.filter(result => result.mealInfo.score >= 10);;
}
