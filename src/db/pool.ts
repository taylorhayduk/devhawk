import pg from "pg";
import { databaseUrl } from "../lib/config.js";

export type Db = pg.Pool;

export function createPool(url = databaseUrl()): Db {
  const pool = new pg.Pool({ connectionString: url });
  // Without a listener, an idle connection dropping would crash the process.
  pool.on("error", (err) => console.error("Postgres pool:", err.message));
  return pool;
}
