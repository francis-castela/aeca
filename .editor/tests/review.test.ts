import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewDocument, libraryImagesIn } from "../src/review.ts";

const base = { title: "Título", pageSlugs: ["espetaculos/2026/buteco"], html: "<p>Texto</p>" };

test("página sem problemas não gera avisos", () => {
  assert.deepEqual(reviewDocument(base), []);
});

test("título vazio é erro", () => {
  const issues = reviewDocument({ ...base, title: "  " });
  assert.equal(issues[0].id, "title");
  assert.equal(issues[0].level, "erro");
});

test("fotos sem texto alternativo são avisadas", () => {
  const html = '<p>a</p><img src="/media/a.png" alt=""><img src="/media/b.png" alt="Cena"><img src="/media/c.png">';
  const issue = reviewDocument({ ...base, html }).find((i) => i.id === "alt");
  assert.ok(issue);
  assert.match(issue.message, /^2 fotos/);
});

test("links vazios são erro e links internos desconhecidos são aviso", () => {
  const html =
    '<p><a href="">vazio</a> <a href="#">cardápio</a> <a href="/espetaculos/2026/buteco.html">ok</a> ' +
    '<a href="/nao-existe">x</a> <a href="https://example.com">fora</a> <a href="/espetaculos/">lista</a></p>';
  const issues = reviewDocument({ ...base, html });
  assert.equal(issues.find((i) => i.id === "empty-links")?.level, "erro");
  const unknown = issues.find((i) => i.id === "unknown-links");
  assert.ok(unknown?.message.includes("/nao-existe"));
  assert.ok(!unknown?.message.includes("buteco"));
});

test("imagens pesadas só contam se estiverem na página", () => {
  const html = '<img src="/media/grande.jpg" alt="Foto"><img src="/media/leve.jpg" alt="Foto">';
  const issues = reviewDocument({
    ...base,
    html,
    imageSizes: { "/media/grande.jpg": 4_000_000, "/media/leve.jpg": 1000, "/media/fora.jpg": 9_000_000 }
  });
  const heavy = issues.find((i) => i.id === "heavy-images");
  assert.deepEqual(heavy?.images, ["/media/grande.jpg"]);
  assert.equal(heavy?.fix, "optimize-images");
});

test("lista imagens da biblioteca usadas no documento", () => {
  const html = '<img src="/media/a.png"><img src="https://x.com/b.png"><img alt="x" src="/media/a.png">';
  assert.deepEqual(libraryImagesIn(html), ["/media/a.png"]);
});
