import path from "path";
import dotenv from "dotenv";

// run.ts imports this first: the routing modules read the environment when they load
dotenv.config({ path: path.join(import.meta.dirname, "..", ".env"), quiet: true });
