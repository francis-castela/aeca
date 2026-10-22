
import { defineConfig } from "vite";

export default defineConfig({
  base: "/",
  publicDir: "public",

  server: {
    host: "127.0.0.1",
    proxy: {
      "/api": {
        target: "http://127.0.0.1:4179",
        changeOrigin: true
      }
    }
  },

  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        home: "index.html"
      }
    }
  }
});
