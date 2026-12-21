import { Router } from "express";
import { z } from "zod";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { getModel, withTimeout } from "../lib/llm.js";

const prompt = ChatPromptTemplate.fromMessages([
  ["system", "You are a helpful assistant. Be concise."],
  ["human", "{message}"],
]);

const ChatBody = z.object({ message: z.string().min(1) });

export const chatRouter = Router();

// GET /chat/ping  ->  { reply: "pong", ms: 812 }  quick LLM connectivity check
chatRouter.get("/ping", async (_req, res) => {
  const start = Date.now();
  const msg = await withTimeout(
    getModel().invoke("Reply with exactly the single word: pong"),
  );
  res.json({ reply: msg.text.trim(), ms: Date.now() - start });
});

// POST /chat  { "message": "hi" }  ->  { "reply": "..." }
chatRouter.post("/", async (req, res) => {
  const parsed = ChatBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: z.treeifyError(parsed.error) });
    return;
  }

  const chain = prompt.pipe(getModel()).pipe(new StringOutputParser());
  const reply = await withTimeout(chain.invoke({ message: parsed.data.message }));
  res.json({ reply });
});
