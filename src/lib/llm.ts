import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { ChatAnthropic } from "@langchain/anthropic";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { serviceUrl } from "./config.js";

// LLM_PROVIDER=google (default) | anthropic
// Lazily created so the server boots even without credentials.
let model: BaseChatModel | undefined;

export function getModel(): BaseChatModel {
  if (model) return model;

  const provider = process.env.LLM_PROVIDER ?? "google";
  // When emulated, the real key never leaves this process: the emulator gets a dummy.
  const emulator = serviceUrl("ai");
  if (provider === "anthropic") {
    model = new ChatAnthropic({
      model: process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5",
      maxTokens: 16000,
      maxRetries: 1,
      ...(emulator && { anthropicApiUrl: emulator, apiKey: "emulated" }),
    });
  } else {
    model = new ChatGoogleGenerativeAI({
      model: process.env.GOOGLE_MODEL ?? "gemini-3.1-flash-lite",
      // LangChain defaults to 6 retries with backoff, which hides failures
      // as multi-minute hangs. Fail fast instead.
      maxRetries: 1,
      ...(emulator && { baseUrl: emulator, apiKey: "emulated" }),
    });
  }
  return model;
}

// Not every LangChain provider honors AbortSignal, so enforce timeouts here.
export function withTimeout<T>(p: Promise<T>, ms = 30_000): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`LLM call timed out after ${ms}ms`)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}
