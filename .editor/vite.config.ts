// Configuração do Vite usada só pelo editor (comando `editor`).
// O build do site público usa o vite.config.ts da raiz e nunca inclui o editor.
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { aecaPages } from "../scripts/vite-pages.ts";

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Mantém o endereço /editor.html mesmo com o arquivo dentro de .editor/.
function editorEntry(): Plugin {
  return {
    name: "aeca-editor-entry",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url && /^\/editor\.html(?:\?|$)/.test(req.url)) {
          req.url = req.url.replace("/editor.html", "/.editor/editor.html");
        }
        next();
      });
    }
  };
}

export default defineConfig({
  root: PROJECT_ROOT,
  base: "/",
  publicDir: "public",
  plugins: [editorEntry(), aecaPages()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target: "http://127.0.0.1:4179", changeOrigin: true }
    }
  }
});
