/**
 * Gera o site publicado dentro do próprio projeto: cada página HTML da raiz é
 * reescrita como página completa (cabeçalho, rodapé, metatags e estilos), a
 * partir do título, do status e do conteúdo guardados entre os marcadores.
 * Também gera assets/site.css, 404.html, sitemap.xml e robots.txt.
 *
 * É seguro repetir: o conteúdo editável continua entre os marcadores e o que
 * já está igual não é reescrito. O GitHub Pages publica a raiz diretamente.
 */
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  pageFile,
  renderPageDocument,
  renderSite,
  type RenderOptions
} from "../src/shared/page-renderer.ts";
import { loadMedia, loadPages, loadPeople } from "./vite-pages.ts";

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STYLESHEET_FILE = "assets/site.css";

/** Junta style.css e content.css em um único arquivo (o @import de fontes fica no topo). */
function buildStylesheet(): string {
  const read = (file: string) => readFileSync(join(PROJECT_ROOT, file), "utf8");
  const css = read("src/site/style.css").replace(
    /@import\s+["']\.\.\/shared\/content\.css["'];?/,
    () => read("src/shared/content.css")
  );
  const imports = css.match(/@import\s+url\([^)]*\)[^;]*;/g) ?? [];
  const body = imports.reduce((text, rule) => text.replace(rule, ""), css);
  return `${imports.join("\n")}\n${body.trim()}\n`;
}

async function writeIfChanged(file: string, content: string): Promise<boolean> {
  const path = join(PROJECT_ROOT, file);
  try {
    if ((await readFile(path, "utf8")) === content) return false;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  await writeFile(temporary, content, "utf8");
  await rename(temporary, path);
  return true;
}

export async function generateSite(): Promise<{ written: string[] }> {
  const stylesheet = buildStylesheet();
  const version = createHash("sha1").update(stylesheet).digest("hex").slice(0, 8);
  const href = { href: `/${STYLESHEET_FILE}?v=${version}` };
  const pages = loadPages();
  const people = loadPeople();
  const media = await loadMedia();

  const files = renderSite(pages, href, people, media);
  const published = pages.filter((page) => page.published === true);
  const options: RenderOptions = { pages: published, stylesheet: href, people, media };
  // Rascunhos também viram páginas completas (com noindex), pois o arquivo está na raiz.
  for (const page of pages) {
    if (page.published === true) continue;
    files.push({ file: pageFile(page.slug), html: renderPageDocument(page, options) });
  }

  const pageFiles = new Set(pages.map((page) => pageFile(page.slug)));
  const written: string[] = [];
  if (await writeIfChanged(STYLESHEET_FILE, stylesheet)) written.push(STYLESHEET_FILE);
  for (const file of files) {
    // A home de reserva só existe na prévia: um arquivo dela seria lido como página.
    if (file.file === "index.html" && !pageFiles.has("index.html")) continue;
    if (await writeIfChanged(file.file, file.html)) written.push(file.file);
  }
  return { written };
}
