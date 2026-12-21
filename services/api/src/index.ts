import { createApp } from "./app.js";
import { createPool } from "./db/pool.js";
import { mode } from "./lib/config.js";

const port = Number(process.env.PORT ?? 3000);
createApp({ db: createPool() }).listen(port, (err) => {
  if (err) throw err;
  console.log(`API on http://localhost:${port} (${mode()})`);
});
