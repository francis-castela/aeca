import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  parsePageDocument,
  renderPageDocument,
  renderSite,
  type PageRecord
} from "../../src/shared/page-renderer.ts";
import { collectShows, normalizeSearch } from "../../src/shared/shows-listing.ts";
import { loadPages } from "../../scripts/vite-pages.ts";
import { fitWithin } from "../src/og-image.ts";

const sheet = { href: "/s.css" };

function show(slug: string, title: string, content: string, published = true): PageRecord {
  return { slug, title, content, published };
}

const buteco = show(
  "espetaculos/2026/buteco-parada-dura",
  "Buteco Parada Dura",
  '<aside data-infobox="true" class="editor-infobox"><table><tr><td><img src="/media/cartaz.webp" alt="Cartaz"></td></tr><tr><td>Direção: Zé</td></tr></table></aside><p>Uma comédia de boteco.</p><p>Segundo.</p>'
);

test("listagem de espetáculos: ano da pasta, título, resumo e cartaz da infobox", () => {
  const [item] = collectShows([buteco]);
  assert.equal(item.year, "2026");
  assert.equal(item.title, "Buteco Parada Dura");
  assert.equal(item.summary, "Uma comédia de boteco.");
  assert.equal(item.poster, "/media/cartaz.webp");
  assert.match(item.search, /direcao ze/);
});

test("listagem ignora rascunhos, outras pastas e a própria página de índice", () => {
  const shows = collectShows([
    buteco,
    show("espetaculos/2025/rascunho", "Rascunho", "<p>x</p>", false),
    show("espetaculos/index", "Espetáculos", "<p>x</p>"),
    show("institucional", "Institucional", "<p>x</p>"),
    show("espetaculos/2025/antigo", "Antigo", "<p>y</p>")
  ]);
  assert.deepEqual(shows.map((s) => s.slug), [
    "espetaculos/2026/buteco-parada-dura",
    "espetaculos/2025/antigo"
  ]);
});

test("cartazes locais da listagem apontam para arquivos existentes", () => {
  const missing = collectShows(loadPages())
    .filter((item) => item.poster?.startsWith("/media/"))
    .filter((item) => !existsSync(resolve(fileURLToPath(new URL("../..", import.meta.url)), `.${item.poster}`)))
    .map((item) => `${item.slug}: ${item.poster}`);
  assert.deepEqual(missing, []);
});

test("espetaculos/index recebe a lista automática e a busca; outras páginas não", () => {
  const index = show("espetaculos/index", "Espetáculos", "<p>Intro</p>");
  const html = renderPageDocument(index, { pages: [index, buteco], stylesheet: sheet });
  assert.match(html, /id="acervo-busca"/);
  assert.match(html, /<h2 id="ano-2026">2026<\/h2>/);
  assert.match(html, /href="\/espetaculos\/2026\/buteco-parada-dura"/);
  assert.match(html, /src="\/media\/cartaz\.webp"/);
  const stored = renderPageDocument(index, { pages: [index, buteco], stylesheet: sheet, stored: true });
  assert.doesNotMatch(stored, /acervo/);
  assert.equal(parsePageDocument("espetaculos/index", html)?.content, "<p>Intro</p>");
  const other = renderPageDocument(buteco, { pages: [index, buteco], stylesheet: sheet });
  assert.doesNotMatch(other, /acervo-busca/);
});

test("busca ignora acentos e maiúsculas", () => {
  assert.equal(normalizeSearch("  Açaí  DA   Ação: x"), "acai da acao x");
});

test("og:image é sempre um endereço http absoluto; padrão é a logo", () => {
  const page: PageRecord = { slug: "espetaculos/2026/x", title: "X", content: "<p>a</p>", published: true };
  const padrao = renderPageDocument(page, { pages: [], stylesheet: sheet });
  assert.match(
    padrao,
    /<meta property="og:image" content="http:\/\/aeca\.com\.br\/logos\/logo-aeca-header-og\.jpg" \/>/
  );
  const custom = renderPageDocument(
    { ...page, ogImage: "/og/espetaculos-2026-x-og.jpg" },
    { pages: [], stylesheet: sheet }
  );
  assert.match(custom, /content="http:\/\/aeca\.com\.br\/og\/espetaculos-2026-x-og\.jpg"/);
  assert.equal(parsePageDocument("espetaculos/2026/x", custom)?.ogImage, "/og/espetaculos-2026-x-og.jpg");
  const invalido = renderPageDocument(
    { ...page, ogImage: '/x.png"><script>' },
    { pages: [], stylesheet: sheet }
  );
  assert.doesNotMatch(invalido, /x\.png/);
  assert.match(invalido, /logo-aeca-header-og\.jpg/);
  assert.ok(renderSite([page], sheet).length > 0);
});

test("imagem OG: cabe em 1200×627 sem deformar nem ampliar", () => {
  assert.deepEqual(fitWithin(4000, 2000), { width: 1200, height: 600 });
  assert.deepEqual(fitWithin(1000, 1000), { width: 627, height: 627 });
  assert.deepEqual(fitWithin(800, 400), { width: 800, height: 400 });
});
