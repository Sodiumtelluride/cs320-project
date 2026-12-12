import type { Request, Response } from "express";
import { getDistance } from 'geolib';

type geoCoord = {
    latitude: number,
    longitude: number
}

// List of geocoords corresponding to dining hall name:
const hallLocations: Record<string, geoCoord> = {
    // Residential Dining
    "worcester": {latitude: 42.39359520483907, longitude: -72.52429636540208},
    "franklin": {latitude: 42.38946133095276, longitude: -72.52264346008035},
    "hampshire": {latitude: 42.38385258250406, longitude: -72.53052322175817},
    "berkshire": {latitude: 42.381917508362285, longitude: -72.5299664858773},

    // Campus Center
    "UMass Store": {latitude: 42.39173717118975, longitude: -72.52741078544112},
    "Harvest Market": {latitude: 42.39210207595478, longitude: -72.52696243267937},
    "People's Organic Coffee": {latitude: 42.391793814041975, longitude: -72.52703367869468},

    
    // Around Campus
    "Argo Tea": {latitude: 42.383053098311954, longitude:  -72.5297312220885},
    "The Commonwealth Restaurant": {latitude: 42.393295880738165, longitude: -72.52550681488835},
    "Courtside Café": {latitude: 42.38887455744738, longitude: -72.53170068974003},
    "Hampshire Café": {latitude: 42.38384194638489, longitude: -72.53052168544146},
    "ISB Café": {latitude: 42.39257298549566, longitude: -72.52496164433603},
    "MORRILL LIFE AND EARTH CAFÉ": {latitude: 42.38986503321314, longitude: -72.52434605905167},
    "Peet’s Coffee & Tea": {latitude: 42.391250771189775, longitude: -72.52603986209213},
    "Post & Bean Café": {latitude: 42.388130836270335, longitude: -72.52364360323203},
    "Procrastination Station": {latitude: 42.38980910916414, longitude: -72.52826053206759},
    "Roots Café": {latitude: 42.388207368881716, longitude: -72.53054398603516},
    "Snack Overflow": {latitude: 42.395369232864866, longitude: -72.53044436090401},
    "Whitmore Café": {latitude: 42.38585930891549, longitude: -72.52639276090419},
    "Worcester Café": {latitude: 42.39329704323235, longitude: -72.52550655609356},
    "The Hub": {latitude:  42.398047438126795, longitude: -72.5269164786701},
    "Terrace": {latitude: 42.3836478546942, longitude: -72.52635608128175},
    "Newman Café": {latitude: 42.38765615767819, longitude: -72.52193547624822},

    // Rest
    // "HERTER CAFÉ": {latitude: 42.38747140261442, longitude: -72.52715660614095}, temporarily closed
    // "hampton": {latitude: 42.382903326101726, longitude: -72.52972028156998}, permanantly closed
    "BLUE WALL & PEOPLE’S ORGANIC COFFEE": {latitude: 42.391543947239924, longitude: -72.52669343118993}
};

const hallHours = [
    [7, 24],     // worcester
    [7, 21],     // franklin
    [7, 21],     // hampshire
    [11, 24],    // berkshire

    // Campus Center
    [9, 18],     // UMass Store
    [8, 21],     // Harvest Market
    [7, 16],     // People's Organic Coffee

    // Around Campus
    [11, 17],    // Margo Tea
    [11, 21],    // The Commonwealth Restaurant
    [8, 21],     // Courtside Café
    [7, 19],     // Hampshire Café
    [7, 14.5],   // ISB Café
    [8, 14],     // MORRILL LIFE AND EARTH CAFÉ
    [7, 15],     // Peet’s Coffee & Tea
    [9, 17],     // Post & Bean Café
    [8, 20],     // Procrastination Station
    [7, 21],     // Roots Café
    [9, 15],     // Snack Overflow
    [8, 16],     // Whitmore Café
    [8, 16],     // Worcester Café
    [9, 14],     // The Hub
    [7, 22],     // Terrace
    [8, 14],     // Newman Café

    // Rest
    [11, 21], // Bluewall
];

// Get straight-line distance between points
export function calculateDistance(pointA: geoCoord, pointB: geoCoord) {
    return getDistance(pointA, pointB);
}

export function isOpen(hours: number[]) {
    // Check if given correct hours
    if(hours.length !== 2)
        throw new Error("Invalid hours given");

    if(hours[0] == undefined || hours[1] == undefined)
        throw new Error("Invalid hours given");

    // Check if given hours fit inside 24 hours window
    if(hours[0] < 0 || hours[1] < 0)
        throw new Error("Invalid hours given");

    if(hours[0] > 24 || hours[1] > 24)
        throw new Error("Invalid hours given");

    // Make sure we don't close before we open
    if(hours[0] >= hours[1])
        throw new Error("Invalid hours given");

    // Return status of DC
    // Adding minutes to hours in case current time is for example 7:30
    const now = new Date();
    if((now.getHours() * 60 + now.getMinutes()) >= (hours[0] * 60) && (now.getHours() * 60 + now.getMinutes()) < (hours[1] * 60))
        return true;
    return false;
}

// Return data to display in map pin
export function getLocationData(name: string, calcDistance: boolean, id: number, userLocation?: geoCoord) {
    // Get geoCoords of DC
    const coords = hallLocations[name];
    if(!coords) {
        throw new Error("Coords unavailible for DC: " + name)
    }

    // If given user location calculate distance
    let distance = undefined;
    if(calcDistance) {
        if(userLocation)
            distance = calculateDistance(coords, userLocation);
    }

    // Check if open, get open hours
    const hours = hallHours[id];

    // Make sure hours exist before continuing | Should never happen, but god bless TS
    if(!hours) {
        throw new Error("Hours unavailible for DC: " + name)
    }

    // Calculate open status
    const openStatus = isOpen(hours);

    // For now this is all I can send per pin I believe
    return { name, coords, distance, hours, openStatus };
}

// GET /api/map/locations 
// Sends all map pins at once | Using this one may be more convenient
export async function getAllLocationData(request: Request<{ userLocation: geoCoord }>, response: Response) {
    // Check if request body is formatted correctly
    if(request.body === undefined) {
        response.status(400).json({ error: "Request body is missing" });
        return;
    }

    // Only calculate distance if given user's location
    const calcDistance = request.body.userLocation !== undefined && request.body.userLocation !== null ? true : false;

    // Make sure coords are valid if given
    if(calcDistance) {
        const userLocation = request.body.userLocation;
        if(!userLocation.hasOwnProperty("latitude") || !userLocation.hasOwnProperty("longitude")) {
            response.status(400).json({ error: "Invalid user location given" });
            return;
        }
        // Make sure coordinates are valid numbers
        if(typeof userLocation.latitude !== "number" || typeof userLocation.longitude !== "number") {
            response.status(400).json({ error: "Coordinates must consist of longitude and latitude" });
            return;
        }
        // Make sure coordinates are in range
        // https://www.google.com/search?q=what+are+the+max+longitude+and+latitudes&rlz=1C1ONGR_enUS1101US1101&oq=what+are+the+max+longitude+and+latitudes&gs_lcrp=EgZjaHJvbWUyBggAEEUYOdIBCDU0MTNqMGo3qAIAsAIA&sourceid=chrome&source=chrome.ob&ie=UTF-8
        // I guess there's a max longitude and latitude lol, the more you know
        if(userLocation.latitude < -90 || userLocation.latitude > 90 || userLocation.longitude < -180 || userLocation.longitude > 180) {
            response.status(400).json({ error: "Coordinates are out of range" });
            return;
        }
    }

    // Get data for all halls
    let count = 0;
    const data = [];
    for (const [name, coords] of Object.entries(hallLocations)) {
        data.push(getLocationData(name, calcDistance, count, request.body.userLocation));
        count++;
    }

    // Construct json response
    // Front end fellas should use the name to add the link to the DC's menu page
    response.json(data);
}
