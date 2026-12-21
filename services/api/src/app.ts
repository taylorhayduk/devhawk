import express, { type Express, type NextFunction, type Request, type Response } from "express";
import type { Db } from "./db/pool.js";
import { mode } from "./lib/config.js";
import { chatRouter } from "./routes/chat.js";
import { messagesRouter } from "./routes/messages.js";
import { weatherRouter } from "./routes/weather.js";
import { zipcodesRouter } from "./routes/zipcodes.js";

/** Takes its dependencies, so tests can pass a throwaway database. */
export function createApp({ db }: { db: Db }): Express {
  const app = express();
  app.use(express.json());

  app.get("/", (_req, res) => {
    res.send("Hello World");
  });

  app.get("/health", async (_req, res) => {
    await db.query("SELECT 1");
    res.json({ ok: true, mode: mode() });
  });

  app.use("/chat", chatRouter);
  app.use("/api/messages", messagesRouter(db));
  app.use("/api/weather", weatherRouter);
  app.use("/api/zipcodes", zipcodesRouter);

  // Express 5 forwards async errors here automatically.
  app.use((err: Error & { status?: number }, req: Request, res: Response, _next: NextFunction) => {
    console.error(`${req.method} ${req.path}:`, err);
    // Only body-parser style 4xx errors are the caller's fault; upstream ones aren't.
    const badRequest = "type" in err && err.status !== undefined && err.status < 500 && "expose" in err;
    res.status(badRequest ? err.status! : 500).json({ error: err.message });
  });

  return app;
}
