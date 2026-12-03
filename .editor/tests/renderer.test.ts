import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isValidSlug,
  linkPeopleInTables,
  optimizeImages,
  parsePeopleCsv,
  demoteLegacyHeadings,
  parsePageDocument,
  renderPageDocument,
  renderSite,
  resolveSiteFile,
  sanitizeContent
} from "../../src/shared/page-renderer.ts";

const stylesheet = { href: "/assets/site.css" };

test("demoteLegacyHeadings rebaixa h1 uma vez e é seguro repetir", () => {
  const once = demoteLegacyHeadings("<h1>A</h1><h2>B</h2>");
  assert.equal(once, "<h2>A</h2><h3>B</h3>");
  assert.equal(demoteLegacyHeadings(once), once);
  assert.equal(demoteLegacyHeadings("<h2>B</h2>"), "<h2>B</h2>");
});

test("sanitizeContent remove scripts, eventos e links perigosos", () => {
  const dirty =
    '<p onclick="x()">oi</p><script>alert(1)</script><a href="javascript:alert(1)">a</a><a href="https://ok.com">b</a>';
  const clean = sanitizeContent(dirty);
  assert.ok(!/script|onclick|javascript:/i.test(clean));
  assert.ok(clean.includes('href="https://ok.com"'));
});

test("imagens não recebem alt nas páginas salvas, publicadas ou na prévia", () => {
  const page = {
    slug: "espetaculos/2026/exemplo",
    title: "Exemplo",
    content: `<aside data-infobox="true"><img src="/media/a.webp" alt='Nome antigo' title="Cartaz"></aside><img alt="" src="/media/b.webp"><img alt=antigo src="/media/c.webp">`,
    published: true
  };
  const index = { slug: "espetaculos/index", title: "Espetáculos", content: "", published: true };
  const options = { pages: [page, index], stylesheet };
  for (const html of [
    renderPageDocument(page, { ...options, stored: true }),
    renderPageDocument(page, options),
    renderPageDocument(page, { ...options, preview: true }),
    renderPageDocument(index, options)
  ]) {
    for (const image of html.matchAll(/<img\b[^>]*>/gi)) {
      assert.doesNotMatch(image[0], /\salt(?:\s|=|\/?>)/i);
    }
    assert.doesNotMatch(html, /clone\.alt\s*=/);
  }
  assert.match(sanitizeContent(page.content), /title="Cartaz"/);
});

test("altura de linha da tabela é preservada, mas só em px", () => {
  const clean = sanitizeContent(
    '<table><tbody><tr style="height: 90px"><td>a</td></tr><tr style="height: expression(x)"><td>b</td></tr></tbody></table>'
  );
  assert.match(clean, /<tr style="height: 90px">/);
  assert.doesNotMatch(clean, /expression/);
});

test("larguras das colunas são preservadas ao sanitizar a tabela", () => {
  const clean = sanitizeContent(
    '<table style="width: 500px"><colgroup><col style="width: 120px"><col style="width: 380px"></colgroup><tbody><tr><td>a</td><td>b</td></tr></tbody></table>'
  );
  assert.match(clean, /<col style="width: 120px">/);
  assert.match(clean, /<col style="width: 380px">/);
});

test("tamanho de letra em px é preservado; valores estranhos não", () => {
  const clean = sanitizeContent(
    '<p><span style="font-size: 19px">a</span><span style="font-size: 9999em">b</span></p>'
  );
  assert.match(clean, /font-size: 19px/);
  assert.doesNotMatch(clean, /9999/);
});

test("slugs válidos e inválidos", () => {
  assert.ok(isValidSlug("espetaculos/2026/buteco-parada-dura"));
  assert.ok(!isValidSlug("../segredo"));
  assert.ok(!isValidSlug("Maiusculas"));
  assert.ok(!isValidSlug("api"));
});

test("página publicada vai e volta pelo HTML sem perder conteúdo", () => {
  const page = { slug: "espetaculos/2026/buteco", title: "Buteco", content: "<p>Olá</p>", published: true };
  const html = renderPageDocument(page, { pages: [page], stylesheet });
  const back = parsePageDocument(page.slug, html);
  assert.equal(back?.title, "Buteco");
  assert.equal(back?.content, "<p>Olá</p>");
  assert.equal(back?.published, true);
});

test("título com apóstrofo é preservado em metadados HTML", () => {
  const page = {
    slug: "espetaculos/2023/gota-d-agua",
    title: "Gota D'água",
    content: "",
    published: true
  };
  const html = renderPageDocument(page, { pages: [page], stylesheet });
  assert.match(html, /<meta name="aeca-page-title" content="Gota D&#39;água"/);
  assert.equal(parsePageDocument(page.slug, html)?.title, page.title);

  const savedHtml = html.replace(
    'content="Gota D&#39;água"',
    'content="Gota D\'água"'
  );
  assert.equal(parsePageDocument(page.slug, savedHtml)?.title, page.title);
});

test("ano da pasta aparece acima do título de espetáculos, sem alterar conteúdo ou arquivos salvos", () => {
  const page = { slug: "espetaculos/2024/exemplo", title: "Exemplo", content: "<p>Texto manual</p>", published: true };
  const options = { pages: [page], stylesheet };
  const html = renderPageDocument(page, options);
  assert.match(html, /<p class="pagina-ano">2024<\/p>\s*<h1 class="pagina-titulo">Exemplo<\/h1>/);
  assert.equal(parsePageDocument(page.slug, html)?.content, page.content);
  assert.match(renderPageDocument(page, { ...options, preview: true }), /<p class="pagina-ano">2024<\/p>/);
  assert.doesNotMatch(renderPageDocument(page, { ...options, stored: true }), /pagina-ano/);
  assert.match(renderPageDocument({ ...page, slug: "espetaculos/2026/exemplo" }, options), /<p class="pagina-ano">2026<\/p>/);
  assert.match(renderPageDocument({ ...page, slug: "espetaculos/2024/subpasta/exemplo" }, options), /<p class="pagina-ano">2024<\/p>/);
  for (const slug of ["espetaculos/index", "espetaculos/exemplo", "outros/2024/exemplo", "espetaculos/ano/exemplo"]) {
    assert.doesNotMatch(renderPageDocument({ ...page, slug }, options), /class="pagina-ano"/, slug);
  }
});

test("cabeçalho e rodapé aparecem em todas as páginas, inclusive 404 e home", () => {
  const page = { slug: "a", title: "A", content: "<p>x</p>", published: true };
  const draft = { slug: "b", title: "B", content: "", published: false };
  const files = renderSite([page, draft], stylesheet);
  assert.ok(files.some((f) => f.file === "404.html"));
  assert.ok(files.some((f) => f.file === "index.html"));
  assert.ok(!files.some((f) => f.file === "b.html"));
  assert.ok(files.some((f) => f.file === "sitemap.xml") && files.some((f) => f.file === "robots.txt"));
  for (const file of files.filter((f) => f.file.endsWith(".html"))) {
    assert.match(file.html, /<header class="cabecalho"/, file.file);
    assert.match(file.html, /<footer class="rodape"/, file.file);
    assert.match(file.html, /CNPJ: 06\.128\.106\/0001-51/, file.file);
  }
});

test("URLs históricas de QR code continuam resolvendo", () => {
  const page = { slug: "espetaculos/2026/buteco-parada-dura", title: "B", content: "", published: true };
  const files = renderSite([page], stylesheet);
  for (const path of ["/espetaculos/2026/buteco-parada-dura", "/espetaculos/2026/buteco-parada-dura.html"]) {
    assert.equal(resolveSiteFile(files, path)?.file, "espetaculos/2026/buteco-parada-dura.html");
  }
});

test("o carrossel só é incluído quando há imagens", () => {
  const without = renderPageDocument(
    { slug: "a", title: "A", content: "<p>x</p>", published: true },
    { pages: [], stylesheet }
  );
  const withImage = renderPageDocument(
    { slug: "a", title: "A", content: '<img src="/media/a.png" alt="a">', published: true },
    { pages: [], stylesheet }
  );
  assert.ok(!without.includes("lightbox"));
  assert.ok(withImage.toLowerCase().includes("lightbox"));
});

test("imagens ganham lazy loading, srcset e prioridade na primeira", () => {
  const media = { "a.webp": { width: 1000, height: 500, variants: [480, 800] } };
  const html = '<img src="/media/a.webp" alt="x" loading="eager"><img src="/media/b.png" alt="y">';
  const { html: out } = optimizeImages(html, media, true);
  const [first, second] = out.split("<img").slice(1);
  assert.match(first, /fetchpriority="high"/);
  assert.doesNotMatch(first, /loading=/);
  assert.match(first, /srcset="\/media\/w\/480\/a\.webp 480w, \/media\/w\/800\/a\.webp 800w, \/media\/a\.webp 1000w"/);
  assert.match(second, /loading="lazy"/);
  assert.equal(optimizeImages(out, media, true).html, out);
});

test("nomes da lista viram links só dentro de tabelas", () => {
  const people = parsePeopleCsv("nome,link\nAna Ruas ,https://i.com/a\nAna Ruas Silva,https://i.com/b\n");
  const html = '<p>Ana Ruas</p><table><tr><td><p>Ana Ruas Silva</p></td><td><a href="x">Ana Ruas</a></td></tr></table>';
  const out = linkPeopleInTables(html, people);
  assert.match(out, /<p>Ana Ruas<\/p>/);
  assert.match(out, /<a href="https:\/\/i\.com\/b"[^>]*>Ana Ruas Silva<\/a>/);
  assert.match(out, /<a href="x">Ana Ruas<\/a>/);
  assert.equal(linkPeopleInTables(out, people), out);
});

test("arquivo salvo guarda só metadados e conteúdo, sem cabeçalho nem scripts", () => {
  const page = { slug: "espetaculos/2026/x", title: "X", content: '<p>Oi</p><img src="/media/a.webp" alt="">', published: true };
  const stored = renderPageDocument(page, { pages: [page], stylesheet: { href: "/s.css" }, stored: true });
  assert.doesNotMatch(stored, /<header|<footer|<script|stylesheet|srcset/);
  assert.equal(parsePageDocument(page.slug, stored)?.title, "X");
  assert.match(parsePageDocument(page.slug, stored)?.content ?? "", /<p>Oi<\/p>/);
  const full = renderPageDocument(page, { pages: [page], stylesheet: { href: "/s.css" }, media: { "a.webp": { width: 1000, height: 500, variants: [480] } } });
  assert.match(full, /<header/);
  assert.match(full, /srcset=/);
});
