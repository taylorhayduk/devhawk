// Local stand-ins for external APIs, from https://github.com/vercel-labs/emulate
// Add a service here, then its URL in services/api/src/lib/config.ts. /add-emulator does both.
import type { EmulatorOptions } from "emulate";

export const services: Record<string, EmulatorOptions> = {
  // Answers in Gemini, Anthropic and OpenAI formats. With no matching rule it
  // echoes the prompt, or returns a schema-valid object for structured output.
  ai: {
    service: "ai",
    port: 4014,
    seed: {
      ai: {
        rules: [
          {
            id: "ping",
            match: { textContains: "single word: pong" },
            reply: [{ type: "text", text: "pong" }],
          },
          // Type this in any prompt to see how the app handles a provider failure.
          {
            id: "provider-down",
            match: { textContains: "[fail]" },
            error: { status: 529, message: "Emulated provider overload" },
          },
        ],
      },
    },
  },
};
