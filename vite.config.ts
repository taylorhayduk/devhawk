import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const api = `http://localhost:${process.env.PORT ?? 3000}`;

export default defineConfig({
  root: "web",
  plugins: [react()],
  build: { outDir: "../dist/web" },
  server: { port: 5173, strictPort: true, proxy: { "/api": api, "/chat": api, "/health": api } },
});
