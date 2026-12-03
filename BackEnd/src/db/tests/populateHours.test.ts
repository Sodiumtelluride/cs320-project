import {describe, it, expect} from "vitest";
import{convertTime, parseHours} from "../populateHours.js"
import { parse } from "path";

describe("convertTime", () =>{
    it("converts AM times to 24 hr format", () =>{
        expect(convertTime("9 AM")).toBe("09:00");
    })
    it("converts PM times to 24-hr format", () =>{
        expect(convertTime("9 PM")).toBe("21:00");
    })
    it("handles times with mins", () =>{
        expect(convertTime("2:30 PM")).toBe("14:30");
    })
    it("handles mignight", () =>{
        expect(convertTime("12:00 AM")).toBe("00:00");
    })
    it("handles 12 PM", () =>{
        expect(convertTime("12:00 PM")).toBe("12:00");
    })
})

describe("parseHours", () =>{
    it("parsed normal hours", () =>{
        expect(parseHours("7 AM - 12 AM")).toEqual({
            opens_at: "07:00",
            closes_at: "00:00"
        })
    })
    it("parses hours that include mins", () =>{
        expect(parseHours("8:45 AM - 5:15 PM")).toEqual({
            opens_at: "08:45",
            closes_at: "17:15"
        })
    })
    it("returns null for closed locations", () =>{
        expect(parseHours("CLOSED")).toEqual({
            opens_at: null,
            closes_at: null
        })
    })
    it("throws an error for no closing time", () =>{
        expect(() => parseHours("7 AM - ")).toThrow();
    })
    it("throws an error with invalid time", () =>{
        expect(() => parseHours("7 AM - 25 PM")).toThrow();
    })
    it("throws an error with invalid format", () =>{
        expect(() => parseHours("7:65 AM 12:78 AM")).toThrow();
    })
})