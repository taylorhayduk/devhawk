// Every external service gets its address here, so emulated/live is one switch.
// Read lazily: tests set these variables after modules load.

export type Mode = "emulated" | "live";

export function mode(): Mode {
  const m = process.env.MODE ?? "live";
  if (m !== "emulated" && m !== "live") throw new Error(`MODE=${m} must be "emulated" or "live".`);
  return m;
}

/** The emulator's URL when emulated; undefined means the real service. */
export function serviceUrl(service: "openmeteo"): string | undefined {
  if (mode() === "live") return undefined;
  return process.env[`EMULATOR_${service.toUpperCase()}_URL`] ?? `http://localhost:${{ openmeteo: 4015 }[service]}`;
}

export function databaseUrl(): string {
  return process.env.DATABASE_URL ?? "postgres://devhawk:devhawk@localhost:54339/devhawk";
}
