import {describe, it, expect} from "vitest";
import {isOpen} from "../locationHours.js"

describe("isOpen", () =>{
    it("returns true during when the loc is open", () =>{
        expect(isOpen("09:00", "21:00", "12:00")).toBe(true);
    })
    it("returns false when the loc is closed", () =>{
        expect(isOpen("09:00", "21:00", "08:00")).toBe(false);
    })
    it("returns false when the loc is closed after hours", () =>{
        expect(isOpen("09:00", "21:00", "22:00")).toBe(false);
    })
    it("returns true at opening time", ()=>{
        expect(isOpen("09:00", "21:00", "09:00")).toBe(true);
    })
    it("return false at closing time", () =>{
        expect(isOpen("09:00", "21:00", "21:00")).toBe(false);
    })
    it("handles loc that close at midnight", () =>{
        expect(isOpen("09:00", "00:00", "23:00")).toBe(true);
    })
    it("returns false when the loc is closed all day", () =>{
        expect(isOpen("09:00", "09:00", "09:00")).toBe(false);
    })
    it("handles loc with mins in time", () =>{
        expect(isOpen("09:30", "21:15", "21:00")).toBe(true);
    })
})