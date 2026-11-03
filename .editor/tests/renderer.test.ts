import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isValidSlug,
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

test("altura de linha da tabela é preservada, mas só em px", () => {
  const clean = sanitizeContent(
    '<table><tbody><tr style="height: 90px"><td>a</td></tr><tr style="height: expression(x)"><td>b</td></tr></tbody></table>'
  );
  assert.match(clean, /<tr style="height: 90px">/);
  assert.doesNotMatch(clean, /expression/);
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

test("cabeçalho e rodapé aparecem em todas as páginas, inclusive 404 e home", () => {
  const page = { slug: "a", title: "A", content: "<p>x</p>", published: true };
  const draft = { slug: "b", title: "B", content: "", published: false };
  const files = renderSite([page, draft], stylesheet);
  assert.ok(files.some((f) => f.file === "404.html"));
  assert.ok(files.some((f) => f.file === "index.html"));
  assert.ok(!files.some((f) => f.file === "b.html"));
  for (const file of files) {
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
