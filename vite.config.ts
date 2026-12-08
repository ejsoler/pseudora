import { defineConfig } from "vite";
import { resolve } from "node:path";

// Tauri expects a fixed port during development and does not need the browser to open.
export default defineConfig({
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  envPrefix: ["VITE_", "TAURI_"],
  build: {
    target: "es2022",
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        code: resolve(__dirname, "code.html"),
      },
    },
  },
});
