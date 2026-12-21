// Example slice: browser -> API -> AI -> Postgres. Copy its shape or delete it.
import { Router } from "express";
import { z } from "zod";
import type { Db } from "../db/pool.js";
import { getModel, withTimeout } from "../lib/llm.js";

const Body = z.object({ message: z.string().trim().min(1).max(4000) });
const COLUMNS = `id::int, message, reply, created_at AS "createdAt"`;

export function messagesRouter(db: Db): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const { rows } = await db.query(`SELECT ${COLUMNS} FROM messages ORDER BY id DESC LIMIT 50`);
    res.json(rows);
  });

  router.post("/", async (req, res) => {
    const body = Body.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: z.prettifyError(body.error) });
      return;
    }
    const { message } = body.data;
    const reply = (await withTimeout(getModel().invoke(message))).text;
    const { rows } = await db.query(
      `INSERT INTO messages (message, reply) VALUES ($1, $2) RETURNING ${COLUMNS}`,
      [message, reply],
    );
    res.status(201).json(rows[0]);
  });

  return router;
}
