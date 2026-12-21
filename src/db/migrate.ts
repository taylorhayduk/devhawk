// Applies db/migrations/*.sql in name order, once each, each in a transaction.
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createPool, type Db } from "./pool.js";

const dir = new URL("../../db/migrations/", import.meta.url);

export async function migrate(pool: Db): Promise<string[]> {
  const applied: string[] = [];
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(54339)");
    await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)");
    const { rows } = await client.query<{ name: string }>("SELECT name FROM schema_migrations");
    const done = new Set(rows.map((r) => r.name));
    const files = (await readdir(dir)).filter((f) => f.endsWith(".sql") && !done.has(f)).sort();
    for (const name of files) {
      await client.query("BEGIN");
      try {
        await client.query(await readFile(new URL(name, dir), "utf8"));
        await client.query("INSERT INTO schema_migrations VALUES ($1)", [name]);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${name} failed`, { cause: err });
      }
      applied.push(name);
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock(54339)").catch(() => {});
    client.release();
  }
  return applied;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pool = createPool();
  const applied = await migrate(pool).finally(() => pool.end());
  console.log(applied.length ? `Applied ${applied.join(", ")}` : "Database is up to date");
}
