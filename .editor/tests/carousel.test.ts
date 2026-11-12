import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { renderPageDocument } from "../../src/shared/page-renderer.ts";

test("carrossel acumula cliques rápidos e respeita mudanças na preferência de movimento", () => {
  const page = {
    slug: "galeria",
    title: "Galeria",
    content: '<div class="editor-photo-gallery"><img src="/media/a.webp"><img src="/media/b.webp"><img src="/media/c.webp"><img src="/media/d.webp"></div>',
    published: true
  };
  const html = renderPageDocument(page, { pages: [page], stylesheet: { href: "/assets/site.css" } });
  const script = html.match(/<script>\s*(\(function \(\) \{\s*var root = document\.querySelector\("\.page-content"\);[\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);

  class Element {
    className = "";
    attributes: Record<string, string> = {};
    children: Element[] = [];
    listeners: Record<string, Array<(event: Record<string, unknown>) => void>> = {};
    disabled = false;
    textContent = "";
    parentNode: Element | null = null;
    classList = { contains: () => false, add: () => {}, remove: () => {} };
    setAttribute(name: string, value: string) { this.attributes[name] = value; }
    appendChild(child: Element) { this.children.push(child); child.parentNode = this; }
    insertBefore() {}
    addEventListener(name: string, listener: (event: Record<string, unknown>) => void) {
      (this.listeners[name] ??= []).push(listener);
    }
    dispatch(name: string, event: Record<string, unknown> = {}) {
      for (const listener of this.listeners[name] ?? []) listener(event);
    }
  }
  class Gallery extends Element {
    clientWidth = 100;
    scrollLeft = 0;
    requests: Array<{ left: number; behavior: string }> = [];
    querySelectorAll() { return [1, 2, 3, 4]; }
    scrollTo(options: { left: number; behavior: string }) { this.requests.push(options); }
  }
  const gallery = new Gallery();
  gallery.parentNode = new Element();
  const elements: Element[] = [];
  const motion = { matches: false };
  const root = { querySelectorAll: (selector: string) => selector === ".editor-photo-gallery" ? [gallery] : [] };
  const document = {
    querySelector: () => root,
    createElement: () => { const element = new Element(); elements.push(element); return element; }
  };
  const window = { matchMedia: () => motion, addEventListener: () => {} };
  runInNewContext(script, { document, window, setTimeout: () => 1, clearTimeout: () => {} });
  const next = elements.find((element) => element.className === "carousel-btn carousel-next");
  assert.ok(next);
  next.dispatch("click");
  next.dispatch("click");
  next.dispatch("click");
  assert.deepEqual(gallery.requests.map((request) => request.left), [100, 200, 300]);
  assert.equal(next.disabled, true);

  motion.matches = true;
  const previous = elements.find((element) => element.className === "carousel-btn carousel-prev");
  assert.ok(previous);
  previous.dispatch("click");
  assert.equal(gallery.requests.at(-1)?.behavior, "instant");
  assert.equal(gallery.requests.at(-1)?.left, 200);
});
