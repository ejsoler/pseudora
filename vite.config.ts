import { defineConfig } from "vite";
import { resolve } from "node:path";
import pkg from "./package.json";

// Tauri expects a fixed port during development and does not need the browser to open.
export default defineConfig({
  clearScreen: false,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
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
