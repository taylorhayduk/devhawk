import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { createPool } from "./db/pool.js";
import { mode } from "./lib/config.js";

const port = Number(process.env.PORT ?? 3000);

// PUBLIC_SITE=1 is the shareable weather app: the built page, no database and no AI routes,
// so no key can be spent, with cached weather and a per-visitor limit.
const app =
  process.env.PUBLIC_SITE === "1"
    ? createApp({
        web: fileURLToPath(new URL("../../web/dist", import.meta.url)),
        weatherCacheMs: 5 * 60_000,
        requestsPerMinute: 60,
      })
    : createApp({ db: createPool() });

app.listen(port, (err) => {
  if (err) throw err;
  console.log(`API on http://localhost:${port} (${mode()}${process.env.PUBLIC_SITE === "1" ? ", public site" : ""})`);
});
