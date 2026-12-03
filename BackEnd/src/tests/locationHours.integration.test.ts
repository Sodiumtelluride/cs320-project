import {describe, it, expect, beforeAll, afterAll} from "vitest";
import request from "supertest";
import app from "./testApp.js";
import { supabase } from "../db/supabase.js";

let openId: number;
let closedId: number;
let staleId: number;
let missingId: number;

const today = new Date(). toLocaleDateString("en-CA", {
    timeZone: "America/New_York"
});

const staleDate = "2000-01-01";

beforeAll(async () =>{
    const{data, error} = await supabase
    .from("locations")
    .insert([
        {
            name: "test-hours-open",
            location_type: "dining_hall",
            opens_at: "00:00:00",
            closes_at: "23:59:59",
            hours_date: today
        },
        {
            name: "test-hours-closed",
            location_type: "dining_hall",
            opens_at: null,
            closes_at: null,
            hours_date: today
        }, 
        {
            name: "test-hours-stale",
            location_type: "dining_hall",
            opens_at: "09:00:00",
            closes_at: "00:00:00",
            hours_date: staleDate
        },
        {
            name: "test-hours-missing",
            location_type: "dining_hall",
            opens_at: null,
            closes_at: null,
            hours_date: null
        },
    ])
    .select("id, name")

    if(error){
    throw error;
    }
    openId = data.find(loc => loc.name === "test-hours-open")!.id;
    closedId = data.find(loc => loc.name === "test-hours-closed")!.id;
    staleId = data.find(loc => loc.name === "test-hours-stale")!.id;
    missingId = data.find(loc => loc.name === "test-hours-missing")!.id;
});

afterAll(async () =>{
    const ids = [openId, closedId, staleId, missingId];

    if(ids.length){
        const {error} = await supabase
            .from("locations")
            .delete()
            .in("id", ids);
        
        if(error){
            throw error;
        }
    }
});

describe("GET /api/locations for location hours api", () =>{

    it("returns today's operating hrs", async() =>{
        const res = await request(app).get(`/api/locations/${openId}/hours`);
        expect(res.status).toBe(200);
        expect(res.body.id).toBe(openId);
        expect(res.body.opens_at).toBe("00:00:00");
        expect(res.body.closes_at).toBe("23:59:59");
        expect(res.body.hours_date).toBe(today);
    });

    it("returns null isntead of stale operating hrs", async() =>{
        const res = await request(app).get(`/api/locations/${staleId}/hours`);
        expect(res.status).toBe(200);
        expect(res.body.opens_at).toBeNull();
        expect(res.body.closes_at).toBeNull();
        expect(res.body.hours_date).toBeNull();
    });

    it("returns null when hrs are missing", async() =>{
        const res = await request(app).get(`/api/locations/${missingId}/hours`);
        expect(res.status).toBe(200);
        expect(res.body.opens_at).toBeNull();
        expect(res.body.closes_at).toBeNull();
        expect(res.body.hours_date).toBeNull();
    })

    it("returns only today's date when a location is closed all day", async() =>{
        const res = await request(app).get(`/api/locations/${closedId}/hours`);
        expect(res.status).toBe(200);
        expect(res.body.opens_at).toBeNull();
        expect(res.body.closes_at).toBeNull();
        expect(res.body.hours_date).toBe(today);
    });

    it("returns 404 when the loc doesn't exist", async() =>{
        const res = await request(app).get(`/api/locations/999999/hours`);
        expect(res.status).toBe(404);
    });
});

describe("GET /api/locations for isOpen api", () =>{

    it("returns true when a loc is open", async() =>{
        const res = await request(app).get(`/api/locations/${openId}/is-open`);

        expect(res.status).toBe(200);
        expect(res.body.isOpen).toBe(true);
    })

    it("correcly returns false when a loc is closed", async() =>{
        const res = await request(app).get(`/api/locations/${closedId}/is-open`);
        
        expect(res.status).toBe(200);
        expect(res.body.isOpen).toBe(false);
    })

    it("returns null when a loc has stale hours", async() =>{
        const res = await request(app).get(`/api/locations/${staleId}/is-open`);
        
        expect(res.status).toBe(200);
        expect(res.body.isOpen).toBeNull();
    })

    it("returns null when a loc has missing hours", async() =>{
        const res = await request(app).get(`/api/locations/${missingId}/is-open`);
        
        expect(res.status).toBe(200);
        expect(res.body.isOpen).toBeNull();
    })

    it("returns 404 when the loc doesn't exist", async() =>{
        const res = await request(app).get(`/api/locations/1000000/is-open`);
        expect(res.status).toBe(404);
    });
});