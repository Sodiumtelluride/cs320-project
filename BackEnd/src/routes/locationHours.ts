import { Router } from "express";
import { getHours, getIsOpen } from "../handlers/locationHours.js";

const router = Router();

router.get("/:id/hours", getHours);
router.get("/:id/is-open", getIsOpen);

export default router;
