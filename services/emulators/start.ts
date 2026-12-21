import { createEmulator } from "emulate";
import { services } from "./services.js";

if (process.env.MODE === "live") {
  console.log("MODE=live: emulators are off, real services and keys are in use");
  setInterval(() => {}, 2 ** 30); // concurrently -k stops everything if one process exits
} else {
  for (const [name, options] of Object.entries(services)) {
    const { url } = await createEmulator(options);
    console.log(`${name} emulator on ${url}`);
  }
}
