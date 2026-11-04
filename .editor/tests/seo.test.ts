import assert from "node:assert/strict";
import { test } from "node:test";
import { contrastRatio, renderSitemap } from "../../src/shared/seo.ts";
import { reviewDocument } from "../src/review.ts";
import { SHOW_TEMPLATE_HTML } from "../src/show-template.ts";

test("contraste WCAG", () => {
  assert.equal(Math.round(contrastRatio("#000000", "#ffffff")), 21);
  assert.ok(contrastRatio("#777777", "#888888") < 2);
});

test("sitemap lista as páginas", () => {
  const xml = renderSitemap([{ path: "/espetaculos/2026/a.html" }], "http://aeca.com.br");
  assert.match(xml, /<loc>http:\/\/aeca\.com\.br\/espetaculos\/2026\/a\.html<\/loc>/);
});

test("elenco fora da lista de pessoas é avisado", () => {
  const html = "<table><tbody><tr><th><p>PERSONAGEM</p></th><th><p>ATOR</p></th></tr><tr><td><p>X</p></td><td><p>Ana Souza e Bia Lima</p></td></tr></tbody></table>";
  const issue = reviewDocument({
    title: "T", pageSlugs: [], html: `<p>Texto</p>${html}`,
    slug: "espetaculos/2026/a", people: ["Ana Souza"]
  }).find((i) => i.fix === "edit-people");
  assert.deepEqual(issue?.names, ["Bia Lima"]);
});

test("modelo de espetáculo gera avisos de campos a preencher", () => {
  const issues = reviewDocument({ title: "T", pageSlugs: [], html: SHOW_TEMPLATE_HTML });
  assert.ok(issues.length > 0);
});

test("modelo de espetáculo termina com os cards de apoiadores", () => {
  assert.match(SHOW_TEMPLATE_HTML, /Ficha técnica.*Apoiadores do espetáculo.*Prefeitura de Itajaí.*Tupã Contabilidade/);
});

test("vídeos: só YouTube e Vimeo viram embed", async () => {
  const { toEmbedUrl } = await import("../../src/shared/video.ts");
  const { sanitizeContent } = await import("../../src/shared/page-renderer.ts");
  assert.equal(toEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(toEmbedUrl("https://youtu.be/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(toEmbedUrl("https://vimeo.com/123456"), "https://player.vimeo.com/video/123456");
  assert.equal(toEmbedUrl("https://evil.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(toEmbedUrl("javascript:alert(1)"), null);
  const ok = sanitizeContent('<div data-video="true" class="editor-video"><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="T" onload="x()"></iframe></div>');
  assert.match(ok, /<iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ" title="T" loading="lazy" allowfullscreen/);
  assert.doesNotMatch(ok, /onload/);
  assert.doesNotMatch(sanitizeContent('<iframe src="https://evil.com/x"></iframe><p>a</p>'), /iframe/);
});
