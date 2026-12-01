import {describe, it, expect, beforeAll, afterAll} from "vitest";
import {supabase} from "../supabase.js";
import {populateLocationHours} from "../populateHours.js";

describe("populateLocationHours", () =>{
    let locationId: number;
    const locationName = "Test-hours-location";

    beforeAll(async () =>{
        const {data, error} = await supabase
            .from("locations")
            .insert({
                name: locationName,
                location_type: "dining_hall",
            })
            .select("id")
            .single();
        if(error){
            throw error;
        }
        locationId = data.id;
    });
    it("correctly populates hours for a location", async () =>{
        await populateLocationHours([
            {
                name: locationName,
                postedHours: "7:00 AM - 9:00 PM"
            }
        ], "2026-11-30");

        const {data, error} = await supabase
            .from("locations")
            .select("opens_at, closes_at, hours_date")
            .eq("id", locationId)
            .single();
        if(error){
            throw error;
        }
        
        expect(data.opens_at).toBe("07:00:00");
        expect(data.closes_at).toBe("21:00:00");
        expect(data.hours_date).toBe("2026-11-30");
    });

    it("correctly overwrites prev days hours", async () =>{
        await populateLocationHours([
            {
                name: locationName,
                postedHours: "8:00 AM - 12:00 AM"
            }
        ], "2026-12-01");

        const {data, error} = await supabase
            .from("locations")
            .select("opens_at, closes_at, hours_date")
            .eq("id", locationId)
            .single();
        if(error){
            throw error;
        }
        
        expect(data.opens_at).toBe("08:00:00");
        expect(data.closes_at).toBe("00:00:00");
        expect(data.hours_date).toBe("2026-12-01");
    });

     it("doesn't overwrite hours when no hours are passed", async () =>{
        await populateLocationHours([], "2026-12-02");
        
        const {data, error} = await supabase
            .from("locations")
            .select("opens_at, closes_at, hours_date")
            .eq("id", locationId)
            .single();
        if(error){
            throw error;
        }
        
        expect(data.opens_at).toBe("08:00:00");
        expect(data.closes_at).toBe("00:00:00");
        expect(data.hours_date).toBe("2026-12-01");
    });

    it("removes prev operating hours when a loc is closed", async () =>{
        await populateLocationHours([
            {
                name: locationName,
                postedHours: "CLOSED"
            }
        ], "2026-12-03");

        const {data, error} = await supabase
            .from("locations")
            .select("opens_at, closes_at, hours_date")
            .eq("id", locationId)
            .single();
        if(error){
            throw error;
        }
        
        expect(data.opens_at).toBeNull();
        expect(data.closes_at).toBeNull();
        expect(data.hours_date).toBe("2026-12-03");
    });

    it("does not insert loc that do not exist", async () =>{
        await populateLocationHours([
            {
                name: "unknown Location",
                postedHours: "7:00 AM - 9:00 PM"
            }
        ], "2026-12-04");

        const {data, error} = await supabase
            .from("locations")
            .select("id")
            .eq("name", "unknown Location")
        
        if(error){
            throw error;
        }

        expect(data).toHaveLength(0);
    });

    afterAll(async () =>{
        if(locationId){
            const {error} = await supabase
                .from("locations")
                .delete()
                .eq("id", locationId);
            if(error){
                throw error;
            }
        }
    })        
})
