import express from "express";
import cors from "cors";

import menuRouter from "../routes/menus.js";
import hoursRouter from "../routes/locationHours.js";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/menus", menuRouter);
app.use("/api/locations", hoursRouter);

export default app;