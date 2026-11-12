import { defineConfig } from "vite";
import { aecaPages } from "./scripts/vite-pages.ts";
export default defineConfig({
  base: "/",
  publicDir: false,
  plugins: [aecaPages()],
  server: {
    host: "127.0.0.1",
    proxy: {
      "/api": {
        target: "http://127.0.0.1:4179",
        changeOrigin: true
      }
    }
  }
});
