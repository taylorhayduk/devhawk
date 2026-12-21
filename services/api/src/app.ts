import express, { type Express, type NextFunction, type Request, type Response } from "express";
import type { Db } from "./db/pool.js";
import { mode } from "./lib/config.js";
import { rateLimit } from "./lib/rate-limit.js";
import { chatRouter } from "./routes/chat.js";
import { messagesRouter } from "./routes/messages.js";
import { weatherRouter } from "./routes/weather.js";
import { zipcodesRouter } from "./routes/zipcodes.js";

export type AppOptions = {
  /** With a database, the AI routes and their saved messages are on. Without one, only the weather app runs. */
  db?: Db;
  /** A built page to serve at `/`, such as services/web/dist. */
  web?: string;
  /** How long a zipcode's weather is reused, so repeat searches don't each call Open-Meteo. */
  weatherCacheMs?: number;
  /** Most `/api` requests one visitor may make in a minute. */
  requestsPerMinute?: number;
};

/** Takes its dependencies, so tests can pass a throwaway database. */
export function createApp({ db, web, weatherCacheMs = 0, requestsPerMinute }: AppOptions): Express {
  const app = express();
  // Behind a host's proxy (Render), the visitor's address is in X-Forwarded-For.
  app.set("trust proxy", 1);
  app.use(express.json());

  if (web) app.use(express.static(web));
  else app.get("/", (_req, res) => void res.send("Hello World"));

  app.get("/health", async (_req, res) => {
    if (db) await db.query("SELECT 1");
    res.json({ ok: true, mode: mode() });
  });

  if (requestsPerMinute) app.use("/api", rateLimit(requestsPerMinute));
  if (db) {
    app.use("/chat", chatRouter);
    app.use("/api/messages", messagesRouter(db));
  }
  app.use("/api/weather", weatherRouter({ cacheMs: weatherCacheMs }));
  app.use("/api/zipcodes", zipcodesRouter);

  // Express 5 forwards async errors here automatically.
  app.use((err: Error & { status?: number }, req: Request, res: Response, _next: NextFunction) => {
    console.error(`${req.method} ${req.path}:`, err);
    // Only body-parser style 4xx errors are the caller's fault; upstream ones aren't.
    const badRequest = "type" in err && err.status !== undefined && err.status < 500 && "expose" in err;
    // A 500's message can name internals (a provider, a model, a query), so it stays in the log.
    if (badRequest) res.status(err.status!).json({ error: err.message });
    else res.status(500).json({ error: "Something went wrong. Try again." });
  });

  return app;
}
