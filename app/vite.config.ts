import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Relative paths, so the built site works at any address (e.g. GitHub Pages' /crash-duel/).
  base: "./",
  define: { "process.env": {}, global: "globalThis" },
  // Browsers try this address first for "localhost". Vite's default is IPv6 only,
  // which makes some requests fail on Windows.
  server: { host: "127.0.0.1" },
  preview: { host: "127.0.0.1" },
  build: { target: "es2022", chunkSizeWarningLimit: 1500 },
});
