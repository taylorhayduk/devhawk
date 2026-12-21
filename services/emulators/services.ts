// Local stand-ins for external APIs, from https://github.com/vercel-labs/emulate
// Add a service here, then its URL in services/api/src/lib/config.ts. /add-emulator does both.
import { createEmulator, type CustomEmulatorOptions, type EmulatorOptions } from "emulate";
import { openmeteo } from "./openmeteo.js";

type CustomOptions = CustomEmulatorOptions<any> & { listen?: true };
type Options = EmulatorOptions | CustomOptions;
export type RunningEmulator = { url: string; reset(): void | Promise<void>; close(): Promise<void> };

export const services: Record<string, Options> = {
  openmeteo: { service: openmeteo, port: 4015 },
};

const isCustom = (options: Options): options is CustomOptions => typeof options.service !== "string";

/** createEmulator has separate overloads for built-in and custom services, so each needs its own call. */
export function startEmulator(options: Options, port = options.port): Promise<RunningEmulator> {
  return isCustom(options) ? createEmulator({ ...options, port }) : createEmulator({ ...options, port });
}
