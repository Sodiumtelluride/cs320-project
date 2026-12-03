import express from "express";
import cors from "cors";

import menuRouter from "../routes/menus.js";
import menuItemRouter from "../routes/menuItem.js";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/menus", menuRouter);
// The same prefixes app.ts mounts on, so the integration tests hit the real paths.
app.use("/api/menu-items", menuItemRouter);
app.use("/api/foods", menuItemRouter);

export default app;
