import { Router } from "express";
import { getMenuItem } from "../handlers/menuItem.js";

const router = Router();

/*  ---------- Get requests ---------- */
// GET /api/menu-items/:id  —  everything known about one menu item: nutrition,
// dietary tags, carbon rating, price, allergens, ordered ingredients, the recipe
// link, and the list of places/dates/meals/stations it is served at.
//
// :id is the menu_items id, i.e. the same id GET /api/menus publishes for each
// food, so a summary row from a day snapshot can be looked up in full directly.
router.get("/:id", getMenuItem);

export default router; // Make router visible
