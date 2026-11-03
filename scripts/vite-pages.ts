/**
 * Plugin do Vite que transforma páginas HTML do projeto (e JSONs legados)
 * em páginas estáticas, usando o renderer compartilhado.
 *
 * - build: emite <slug>.html, index.html (home) e 404.html, todos ligados
 *   ao CSS gerado a partir de src/site/style.css. Só páginas publicadas
 *   são emitidas.
 * - dev: serve as mesmas rotas, com ou sem ".html".
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import {
  isValidSlug,
  parsePageDocument,
  renderSite,
  resolveSiteFile,
  type PageRecord
} from "../src/shared/page-renderer.ts";

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LEGACY_PAGES_DIRECTORY = resolve(PROJECT_ROOT, "conteudo/paginas");
const SYSTEM_ROOT_DIRECTORIES = new Set([
  ".git",
  "conteudo",
  "dist",
  "node_modules",
  "public",
  "scripts",
  "src"
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMissingFile(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

function collect(
  directory: string,
  prefix: string,
  out: PageRecord[],
  projectRoot = false
): void {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch (error) {
    if (isMissingFile(error)) return;
    throw error;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (
        entry.name.startsWith(".") ||
        (projectRoot && !prefix && SYSTEM_ROOT_DIRECTORIES.has(entry.name))
      ) {
        continue;
      }
      collect(join(directory, entry.name), `${prefix}${entry.name}/`, out);
      continue;
    }
    if (!entry.isFile()) continue;
    const extension = entry.name.toLowerCase().endsWith(".html")
      ? ".html"
      : entry.name.endsWith(".json")
        ? ".json"
        : null;
    if (!extension) continue;
    const slug = `${prefix}${entry.name.slice(0, -extension.length)}`;
    if (!isValidSlug(slug)) {
      // index.html, editor.html etc. na raiz são arquivos do projeto.
      if (!(projectRoot && !prefix)) {
        console.warn(`[páginas] Ignorado (nome de arquivo inválido): ${slug}${extension}`);
      }
      continue;
    }
    if (extension === ".html") {
      const page = parsePageDocument(
        slug,
        readFileSync(join(directory, entry.name), "utf8")
      );
      if (page) out.push(page);
      continue;
    }
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(join(directory, entry.name), "utf8"));
    } catch (error) {
      throw new Error(`[páginas] JSON inválido em ${slug}.json.`, {
        cause: error
      });
    }
    if (!isRecord(data)) {
      throw new Error(`[páginas] Formato inválido em ${slug}.json.`);
    }
    if (typeof data.title !== "string" || typeof data.content !== "string") {
      continue;
    }
    out.push({
      slug,
      title: typeof data.title === "string" ? data.title : "",
      content: typeof data.content === "string" ? data.content : "",
      // Páginas antigas, sem o campo, continuam como rascunho.
      published: data.published === true,
      updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : undefined
    });
  }
}

export function loadPages(): PageRecord[] {
  const legacyPages: PageRecord[] = [];
  const projectPages: PageRecord[] = [];
  collect(LEGACY_PAGES_DIRECTORY, "", legacyPages);
  collect(PROJECT_ROOT, "", projectPages, true);
  const pagesBySlug = new Map(legacyPages.map((page) => [page.slug, page]));
  for (const page of projectPages) pagesBySlug.set(page.slug, page);
  return [...pagesBySlug.values()].sort((a, b) => a.slug.localeCompare(b.slug));
}

export function aecaPages(): Plugin {
  let base = "/";
  return {
    name: "aeca-pages",
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") return next();
        const pathname = decodeURIComponent((req.url ?? "/").split("?")[0]);
        if (pathname === "/editor.html" || pathname.startsWith("/@")) {
          return next();
        }
        const files = renderSite(loadPages(), { href: "/src/site/style.css" });
        const file = resolveSiteFile(files, pathname);
        if (!file) return next();
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(file.html);
      });
    },
    generateBundle(_, bundle) {
      const css = Object.values(bundle).find(
        (item) => item.type === "asset" && item.fileName.endsWith(".css")
      );
      if (!css) {
        this.error("CSS do site não encontrado no bundle.");
      }
      // O site público não usa JavaScript: descarta o chunk de entrada.
      for (const [name, item] of Object.entries(bundle)) {
        if (item.type === "chunk") delete bundle[name];
      }
      const files = renderSite(loadPages(), { href: `${base}${css.fileName}` });
      for (const file of files) {
        this.emitFile({ type: "asset", fileName: file.file, source: file.html });
      }
    }
  };
}
