import { defineConfig } from "vite";
import { aecaPages } from "./scripts/vite-pages.ts";
export default defineConfig({
  base: "/",
  publicDir: "public",
  plugins: [aecaPages()],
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
      // Entrada só para gerar o CSS compartilhado; o HTML das páginas
      // vem de conteudo/paginas (veja scripts/vite-pages.ts).
      input: {
        site: "src/site/main.ts"
      }
    }
  }
});
