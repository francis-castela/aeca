/**
 * Renderer único das páginas públicas da A.E.C.A.
 *
 * É usado por três consumidores, para que não exista mais de uma
 * implementação visual:
 *   - o gerador do site (scripts/generate-site.ts), que reescreve os .html
 *     da raiz do projeto como páginas completas;
 *   - o servidor de desenvolvimento do Vite;
 *   - a aba "Prévia" do editor.
 *
 * Este módulo não depende de DOM nem de Node: roda no navegador e no build.
 */

import { isEmbedUrl } from "./video.ts";
import { CARDS_SCRIPT } from "./cards.ts";
import {
  SITE_FOOTER,
  SITE_HEAD_LINKS,
  SITE_HEADER,
  SITE_MENU_SCRIPT
} from "../site/chrome.ts";
import {
  buildEventJsonLd,
  renderRobots,
  renderSitemap,
  type SitemapEntry
} from "./seo.ts";
import {
  firstParagraphText,
  renderShowsListing,
  SHOWS_INDEX_SLUG,
  SHOWS_SCRIPT
} from "./shows-listing.ts";

export const SITE_NAME = "Anchieta Arte Cênica";
/** Página cujo conteúdo, quando publicado, vira a home (`/`). */
export const HOME_SLUG = "index";

export type PageRecord = {
  slug: string;
  title: string;
  content: string;
  published: boolean;
  updatedAt?: string;
  /** Caminho (ex.: /logos/x.jpg) da imagem de compartilhamento. */
  ogImage?: string | null;
};

/** Endereço absoluto usado nas metatags de compartilhamento (OG). */
export const SITE_ORIGIN = "http://aeca.com.br";
export const DEFAULT_OG_IMAGE = "/logos/logo-aeca-header-og.jpg";

const OG_PATH = /^\/[^\s"<>]+\.jpe?g$/i;

/** Endereço público de uma página (a home é "/" e "x/index" vira "/x/"). */
export function pagePath(slug: string): string {
  if (slug === HOME_SLUG) return "/";
  return slug.endsWith("/index") ? `/${slug.slice(0, -5)}` : `/${slug}`;
}

function pageUrl(page: PageRecord | undefined): string {
  return `${SITE_ORIGIN}${page ? pagePath(page.slug) : "/"}`;
}

function ogMetaTags(page: PageRecord | undefined, title: string, description: string): string {
  const image = page?.ogImage && OG_PATH.test(page.ogImage)
    ? page.ogImage
    : DEFAULT_OG_IMAGE;
  const url = pageUrl(page);
  const tags = [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    ...(description ? [`<meta property="og:description" content="${escapeHtml(description)}" />`] : []),
    `<meta property="og:url" content="${escapeHtml(url)}" />`,
    `<meta property="og:image" content="${escapeHtml(SITE_ORIGIN + image)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`
  ];
  return "\n    " + tags.join("\n    ");
}

export type Stylesheet = { href: string } | { inline: string };

export type SiteFile = { file: string; html: string };

/* ------------------------------------------------------------------ */
/* Slugs e URLs                                                        */
/* ------------------------------------------------------------------ */

const SLUG_SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const RESERVED_ROOT_SLUGS = [
  "api",
  "assets",
  "editor",
  "logos",
  "media",
  "og",
  "404"
];
export const MAX_SLUG_SEGMENTS = 4;

/**
 * Slug válido: segmentos minúsculos separados por "/", por exemplo
 * "institucional" ou "espetaculos/2026/nome-do-espetaculo".
 * Espelha a validação de scripts/editor-server.js.
 */
export function isValidSlug(slug: unknown): slug is string {
  if (typeof slug !== "string" || slug.length === 0 || slug.length > 200) {
    return false;
  }
  const segments = slug.split("/");
  if (segments.length > MAX_SLUG_SEGMENTS) return false;
  if (!segments.every((s) => s.length <= 80 && SLUG_SEGMENT.test(s))) {
    return false;
  }
  return !RESERVED_ROOT_SLUGS.includes(segments[0]);
}

/** Converte texto livre em slug (mantém "/" para caminhos aninhados). */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split("/")
    .map((part) => part.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""))
    .filter(Boolean)
    .join("/");
}

/** URL pública canônica, sem ".html" (o GitHub Pages serve /x a partir de x.html; /x.html continua válido). */
export function pageHref(slug: string): string {
  return pagePath(slug);
}

/** Arquivo gerado no build para um slug. */
export function pageFile(slug: string): string {
  return slug === HOME_SLUG ? "index.html" : `${slug}.html`;
}

/* ------------------------------------------------------------------ */
/* Escaping e sanitização                                              */
/* ------------------------------------------------------------------ */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const ALLOWED_TAGS = new Set([
  "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6",
  "strong", "b", "em", "i", "u", "s", "del", "code", "pre", "sub", "sup",
  "span", "blockquote", "ul", "ol", "li", "a", "img",
  "table", "thead", "tbody", "tfoot", "tr", "th", "td", "colgroup", "col",
  "aside", "div", "figure", "figcaption"
]);
const VOID_TAGS = new Set(["br", "hr", "img", "col"]);
// Elementos removidos junto com todo o conteúdo interno.
const DROP_WITH_CONTENT = new Set([
  "script", "style", "iframe", "object", "embed", "noscript", "template",
  "svg", "math", "textarea", "title", "head", "form", "select", "button",
  "audio", "video", "canvas", "applet", "frame", "frameset", "xmp",
  "plaintext", "noembed", "noframes"
]);
const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0"
};

function decodeEntities(value: string): string {
  return value.replace(
    /&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z]+));/g,
    (match, dec, hex, name) => {
      if (dec || hex) {
        const code = dec ? parseInt(dec, 10) : parseInt(hex, 16);
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
      }
      return NAMED_ENTITIES[name as string] ?? match;
    }
  );
}

function isSafeUrl(value: string, allowMail: boolean): boolean {
  // Remove caracteres de controle/espaços que navegadores ignoram no esquema.
  const compact = value.replace(/[\u0000-\u0020\u007f-\u009f]/g, "");
  const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(compact);
  if (!scheme) return true; // caminho relativo ou âncora
  const name = scheme[1].toLowerCase();
  return (
    name === "http" ||
    name === "https" ||
    (allowMail && (name === "mailto" || name === "tel"))
  );
}

function sanitizeStyle(value: string): string {
  const kept: string[] = [];
  for (const declaration of value.split(";")) {
    const index = declaration.indexOf(":");
    if (index < 0) continue;
    const property = declaration.slice(0, index).trim().toLowerCase();
    const val = declaration.slice(index + 1).trim();
    if (property === "text-align" && /^(left|right|center|justify)$/i.test(val)) {
      kept.push(`text-align: ${val.toLowerCase()}`);
    } else if (
      (property === "background-color" || property === "color") &&
      /^(#[0-9a-f]{3,8}|[a-z]+|rgba?\(\s*[\d.\s,%/]+\))$/i.test(val)
    ) {
      kept.push(`${property}: ${val}`);
    } else if (property === "font-size" && /^\d{1,2}px$/.test(val)) {
      kept.push(`font-size: ${val}`);
    } else if (
      (property === "width" || property === "min-width" || property === "max-width" || property === "height") &&
      /^\d+(\.\d+)?(px|%|em|rem)$/.test(val)
    ) {
      kept.push(`${property}: ${val}`);
    }
  }
  return kept.join("; ");
}

function sanitizeAttributes(tag: string, raw: string): string {
  const pattern =
    /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const output: string[] = [];
  let hasBlankTarget = false;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(raw))) {
    const name = match[1].toLowerCase();
    const value = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
    let clean: string | null = null;
    if (name === "class") {
      const tokens = value.split(/\s+/).filter((t) => /^[A-Za-z0-9_-]+$/.test(t));
      clean = tokens.length ? tokens.join(" ") : null;
    } else if (/^data-[a-z0-9-]+$/.test(name)) {
      clean = value;
    } else if (name === "style") {
      clean = sanitizeStyle(value) || null;
    } else if ((name === "colspan" || name === "rowspan") && /^\d{1,3}$/.test(value)) {
      clean = value;
    } else if (name === "colwidth" && /^\d+(,\d+)*$/.test(value)) {
      clean = value;
    } else if (tag === "a" && name === "href" && isSafeUrl(value, true)) {
      clean = value;
    } else if (tag === "a" && name === "target" && value === "_blank") {
      clean = value;
      hasBlankTarget = true;
    } else if (tag === "a" && name === "title") {
      clean = value;
    } else if (tag === "img" && name === "src" && isSafeUrl(value, false)) {
      clean = value;
    } else if (tag === "img" && (name === "alt" || name === "title")) {
      clean = value;
    } else if (
      tag === "img" &&
      (name === "width" || name === "height") &&
      /^\d{1,5}$/.test(value)
    ) {
      clean = value;
    } else if (
      tag === "img" &&
      name === "loading" &&
      (value === "lazy" || value === "eager")
    ) {
      clean = value;
    }
    if (clean !== null) output.push(`${name}="${escapeHtml(clean)}"`);
  }
  if (hasBlankTarget) output.push('rel="noopener noreferrer"');
  return output.length ? ` ${output.join(" ")}` : "";
}

/**
 * Filtra o HTML serializado pelo Tiptap por uma lista de permissões.
 * O conteúdo vem do editor local, mas a página publicada não deve
 * depender disso: scripts, manipuladores de evento e URLs perigosas
 * nunca chegam ao site. Elementos e atributos do Tiptap são preservados.
 */
export function sanitizeContent(html: string): string {
  const token =
    /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|</g;
  let output = "";
  let last = 0;
  const stack: string[] = [];
  let skipping: string | null = null;
  let match: RegExpExecArray | null;
  const text = (chunk: string) => {
    if (!skipping) output += chunk;
  };
  while ((match = token.exec(html))) {
    text(html.slice(last, match.index));
    last = token.lastIndex;
    const [whole, closing, rawName, rawAttributes] = match;
    if (whole.startsWith("<!--")) continue;
    if (!rawName) {
      text("&lt;"); // "<" solto
      continue;
    }
    const name = rawName.toLowerCase();
    if (skipping) {
      if (closing && name === skipping) skipping = null;
      continue;
    }
    if (name === "iframe") {
      // Só vídeos de YouTube/Vimeo, com atributos fixos.
      if (!closing && !whole.endsWith("/>")) {
        const src = /\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(rawAttributes ?? "");
        const value = decodeEntities(src?.[1] ?? src?.[2] ?? "");
        if (isEmbedUrl(value)) {
          const title = /\stitle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(rawAttributes ?? "");
          const label = decodeEntities(title?.[1] ?? title?.[2] ?? "Vídeo");
          output += `<iframe src="${escapeHtml(value)}" title="${escapeHtml(label)}" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
        }
        skipping = "iframe";
      }
      continue;
    }
    if (DROP_WITH_CONTENT.has(name)) {
      if (!closing && !whole.endsWith("/>")) skipping = name;
      continue;
    }
    if (!ALLOWED_TAGS.has(name)) continue; // remove a tag, mantém o texto
    if (closing) {
      const at = stack.lastIndexOf(name);
      if (at < 0) continue;
      while (stack.length > at) output += `</${stack.pop()}>`;
      continue;
    }
    output += `<${name}${sanitizeAttributes(name, rawAttributes ?? "")}>`;
    if (!VOID_TAGS.has(name)) stack.push(name);
  }
  text(html.slice(last));
  while (stack.length) output += `</${stack.pop()}>`;
  return output;
}

/* ------------------------------------------------------------------ */
/* Renderização                                                        */
/* ------------------------------------------------------------------ */

/**
 * Carrossel de fotos (setas, arrastar, indicadores) e ampliação das imagens.
 * É só um reforço: sem JavaScript a galeria continua sendo uma faixa de fotos
 * rolável e as imagens continuam visíveis.
 */
const PAGE_SCRIPT = `<script>
(function () {
  var root = document.querySelector(".page-content");
  if (!root) return;
  var motion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  function reducedMotion() { return motion && motion.matches; }
  var justDragged = false;

  function setupCarousel(gallery) {
    var slides = gallery.querySelectorAll("img");
    if (slides.length < 2 || gallery.parentNode.classList.contains("carousel")) return;
    var wrap = document.createElement("div");
    wrap.className = "carousel";
    gallery.parentNode.insertBefore(wrap, gallery);
    wrap.appendChild(gallery);
    gallery.setAttribute("tabindex", "0");
    gallery.setAttribute("role", "region");
    gallery.setAttribute("aria-roledescription", "carrossel");
    gallery.setAttribute("aria-label", "Galeria de fotos");
    function button(className, label, text) {
      var item = document.createElement("button");
      item.type = "button";
      item.className = className;
      item.setAttribute("aria-label", label);
      item.textContent = text;
      return item;
    }
    var previous = button("carousel-btn carousel-prev", "Foto anterior", "\\u2039");
    var next = button("carousel-btn carousel-next", "Pr\\u00f3xima foto", "\\u203a");
    var count = document.createElement("span");
    count.className = "carousel-count";
    var dots = document.createElement("div");
    dots.className = "carousel-dots";
    var dotButtons = [];
    var targetIndex = null, settleTimer;
    function width() { return gallery.clientWidth || 1; }
    function current() { return Math.max(0, Math.min(slides.length - 1, Math.round(gallery.scrollLeft / width()))); }
    function go(index) {
      index = Math.max(0, Math.min(slides.length - 1, index));
      targetIndex = index;
      gallery.scrollTo({ left: index * width(), behavior: reducedMotion() ? "instant" : "smooth" });
      clearTimeout(settleTimer);
      settleTimer = setTimeout(function () { targetIndex = null; sync(); }, 180);
      sync();
    }
    function sync() {
      var active = current();
      for (var i = 0; i < dotButtons.length; i++) {
        dotButtons[i].setAttribute("aria-current", i === active ? "true" : "false");
      }
      count.textContent = (active + 1) + "/" + slides.length;
      var destination = targetIndex === null ? active : targetIndex;
      previous.disabled = destination === 0;
      next.disabled = destination === slides.length - 1;
    }
    function destination() { return targetIndex === null ? current() : targetIndex; }
    function onScroll() {
      sync();
      clearTimeout(settleTimer);
      settleTimer = setTimeout(function () { targetIndex = null; sync(); }, 180);
    }
    for (var i = 0; i < slides.length; i++) {
      (function (index) {
        var dot = button("carousel-dot", "Ir para a foto " + (index + 1), "");
        dot.addEventListener("click", function () { go(index); });
        dots.appendChild(dot);
        dotButtons.push(dot);
      })(i);
    }
    previous.addEventListener("click", function () { go(destination() - 1); });
    next.addEventListener("click", function () { go(destination() + 1); });
    gallery.addEventListener("scroll", onScroll, { passive: true });
    gallery.addEventListener("keydown", function (event) {
      if (event.key === "ArrowLeft") { event.preventDefault(); go(destination() - 1); }
      if (event.key === "ArrowRight") { event.preventDefault(); go(destination() + 1); }
    });
    gallery.addEventListener("touchstart", function () { targetIndex = null; }, { passive: true });
    gallery.addEventListener("wheel", function () { targetIndex = null; }, { passive: true });
    window.addEventListener("resize", sync);

    // Arrastar com o mouse (no toque a rolagem nativa já funciona)
    var startX = 0, startLeft = 0, down = false, moved = false;
    gallery.addEventListener("pointerdown", function (event) {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      targetIndex = null;
      down = true; moved = false; startX = event.clientX; startLeft = gallery.scrollLeft;
    });
    window.addEventListener("pointermove", function (event) {
      if (!down) return;
      var delta = event.clientX - startX;
      if (!moved && Math.abs(delta) > 5) { moved = true; gallery.classList.add("is-dragging"); }
      if (moved) gallery.scrollLeft = startLeft - delta;
    });
    function release(event) {
      if (!down) return;
      down = false;
      if (!moved) return;
      var delta = event.clientX - startX;
      gallery.classList.remove("is-dragging");
      var target = Math.round(startLeft / width());
      if (delta < -width() / 6) target += 1;
      else if (delta > width() / 6) target -= 1;
      go(target);
      justDragged = true;
      setTimeout(function () { justDragged = false; }, 0);
    }
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);

    wrap.appendChild(previous);
    wrap.appendChild(next);
    wrap.appendChild(count);
    wrap.appendChild(dots);
    sync();
  }

  // Ampliação com animação a partir da posição da imagem
  var opening = false;
  function fit(image) {
    var ratio = (image.naturalWidth || 1) / (image.naturalHeight || 1);
    var maxW = window.innerWidth * 0.94;
    var maxH = window.innerHeight * 0.9;
    var w = Math.min(maxW, maxH * ratio);
    return { left: (window.innerWidth - w) / 2, top: (window.innerHeight - w / ratio) / 2, width: w, height: w / ratio };
  }
  function place(clone, box) {
    clone.style.left = box.left + "px";
    clone.style.top = box.top + "px";
    clone.style.width = box.width + "px";
    clone.style.height = box.height + "px";
  }
  function openLightbox(source) {
    if (opening) return;
    opening = true;
    var from = source.getBoundingClientRect();
    var overlay = document.createElement("div");
    overlay.className = "aeca-lightbox";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", source.alt || "Imagem ampliada");
    var clone = document.createElement("img");
    clone.src = source.currentSrc || source.src;
    clone.alt = source.alt;
    clone.style.objectFit = getComputedStyle(source).objectFit;
    place(clone, { left: from.left, top: from.top, width: from.width, height: from.height });
    var close = document.createElement("button");
    close.type = "button";
    close.className = "aeca-lightbox-close";
    close.setAttribute("aria-label", "Fechar imagem");
    close.textContent = "\\u00d7";
    overlay.appendChild(clone);
    overlay.appendChild(close);
    document.body.appendChild(overlay);
    close.focus();
    var closing = false;
    function finish() {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      overlay.remove();
      source.style.visibility = "";
      opening = false;
      source.focus && source.focus({ preventScroll: true });
    }
    function shut() {
      if (closing) return;
      closing = true;
      var back = source.getBoundingClientRect();
      source.style.visibility = "hidden";
      overlay.classList.remove("is-open");
      clone.style.objectFit = getComputedStyle(source).objectFit;
      place(clone, back);
      if (reducedMotion()) finish(); else setTimeout(finish, 310);
    }
    function onKey(event) { if (event.key === "Escape") shut(); }
    function onResize() { if (!closing) place(clone, fit(clone)); }
    overlay.addEventListener("click", shut);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    source.style.visibility = "hidden";
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        overlay.classList.add("is-open");
        clone.style.objectFit = "contain";
        place(clone, fit(source));
      });
    });
  }

  Array.prototype.forEach.call(root.querySelectorAll(".editor-photo-gallery"), setupCarousel);
  Array.prototype.forEach.call(root.querySelectorAll("img"), function (image) {
    if (image.closest("a")) return;
    image.classList.add("zoomable");
    image.setAttribute("tabindex", "0");
    image.setAttribute("role", "button");
    image.addEventListener("click", function () { if (!justDragged) openLightbox(image); });
    image.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openLightbox(image); }
    });
  });
})();
</script>`;

function pageLabel(page: PageRecord): string {
  return page.title.trim() || page.slug;
}

function byLabel(a: PageRecord, b: PageRecord): number {
  return pageLabel(a).localeCompare(pageLabel(b), "pt-BR");
}

function renderChrome(main: string): string {
  return `${SITE_HEADER}
    <main class="pagina" id="conteudo-principal" tabindex="-1">
${main}
    </main>
    ${SITE_FOOTER}
    ${SITE_MENU_SCRIPT}`;
}

function pageMetadataTags(page: PageRecord | undefined): string {
  if (!page) return "";
  return `
    <meta name="aeca-page-title" content="${escapeHtml(page.title)}" />
    <meta name="aeca-page-published" content="${page.published ? "true" : "false"}" />
    <meta name="aeca-page-updated-at" content="${escapeHtml(page.updatedAt ?? "")}" />${
      page.ogImage && OG_PATH.test(page.ogImage)
        ? `\n    <meta name="aeca-page-og-image" content="${escapeHtml(page.ogImage)}" />`
        : ""
    }`;
}

function renderDocument(options: {
  title: string;
  body: string;
  stylesheet: Stylesheet;
  preview?: boolean;
  page?: PageRecord;
  ogTitle?: string;
  description?: string;
  /** JSON-LD já escapado para uso dentro de <script type="application/ld+json">. */
  jsonLd?: string | null;
  /** Arquivo salvo: só metadados e conteúdo. Cabeçalho, rodapé, estilos e scripts são aplicados no build. */
  stored?: boolean;
}): string {
  if (options.stored) {
    return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />${pageMetadataTags(options.page)}
    <title>${escapeHtml(options.title)}</title>
  </head>
  <body>
${options.body}
  </body>
</html>
`;
  }
  const style =
    "href" in options.stylesheet
      ? `<link rel="stylesheet" href="${escapeHtml(options.stylesheet.href)}" />`
      : `<style>${options.stylesheet.inline.replace(/<\/style/gi, "<\\/style")}</style>`;
  const base = options.preview ? '\n    <base target="_blank" />' : "";
  const robots =
    options.page?.published === false
      ? '\n    <meta name="robots" content="noindex" />'
      : "";
  const pageMetadata = pageMetadataTags(options.page);
  const og = ogMetaTags(options.page, options.ogTitle ?? options.title, options.description ?? "");
  const canonical = options.page && !options.preview
    ? `\n    <link rel="canonical" href="${escapeHtml(pageUrl(options.page))}" />`
    : "";
  const jsonLd = options.jsonLd
    ? `\n    <script type="application/ld+json">${options.jsonLd}</script>`
    : "";
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#fdf8f4" />    ${base}${robots}${pageMetadata}${og}${canonical}${jsonLd}
    ${SITE_HEAD_LINKS}
    <title>${escapeHtml(options.title)}</title>
    ${style}
  </head>
  <body>
    ${options.body}
  </body>
</html>
`;
}

function pageTitleTag(title: string): string {
  const clean = title.trim();
  return clean ? `${clean} — ${SITE_NAME}` : SITE_NAME;
}

export type RenderOptions = {
  /** Páginas publicadas (para navegação). */
  pages: PageRecord[];
  stylesheet: Stylesheet;
  /** Prévia no editor: links abrem em nova aba. O restante é idêntico. */
  preview?: boolean;
  /** Cópia salva em disco pelo editor: sem a listagem automática. */
  stored?: boolean;
  /** Dimensões e versões reduzidas das imagens de /media (fornecidas pelo editor). */
  media?: MediaInfo;
  /** Pessoas com link (espetaculos/pessoas-links.csv), usadas nas tabelas de espetáculos. */
  people?: PersonLink[];
};

export type PersonLink = { name: string; url: string };

/** Lê o CSV "nome,link" (primeira linha é o cabeçalho). */
export function parsePeopleCsv(csv: string): PersonLink[] {
  const people: PersonLink[] = [];
  for (const line of csv.replace(/^\uFEFF/, "").split(/\r?\n/).slice(1)) {
    const cut = line.lastIndexOf(",");
    if (cut < 0) continue;
    const name = line.slice(0, cut).trim().replace(/^"|"$/g, "").trim();
    const url = line.slice(cut + 1).trim();
    if (name && isSafeUrl(url, true)) people.push({ name, url });
  }
  return people;
}

/**
 * Transforma em link os nomes da lista que aparecem em células de tabela
 * (já filtradas). Nomes dentro de links existentes não mudam, então repetir
 * é seguro. Só atua em páginas de espetáculos e não altera o conteúdo salvo.
 */
export function linkPeopleInTables(html: string, people: PersonLink[]): string {
  if (people.length === 0) return html;
  const byName = new Map<string, string>();
  for (const person of people) byName.set(person.name.toLowerCase(), person.url);
  
  let cells = 0;
  let anchors = 0;
  
  return html
    .split(/(<[^>]*>)/)
    .map((part) => {
      if (part.startsWith("<")) {
        const tag = /^<(\/?)([a-zA-Z0-9]+)/.exec(part);
        if (tag) {
          const name = tag[2].toLowerCase();
          const delta = tag[1] ? -1 : 1;
          if (name === "td" || name === "th") cells = Math.max(0, cells + delta);
          if (name === "a") anchors = Math.max(0, anchors + delta);
        }
        return part;
      }
      if (cells === 0 || anchors > 0) return part;
      
      // Processa cada nome na ordem de mais longo para mais curto
      const sortedNames = [...byName.keys()].sort((a, b) => b.length - a.length);
      let result = part;
      
      for (const personName of sortedNames) {
        // Cria um regex que procura apenas o nome completo (com espaços ao redor permitidos)
        // e não como substring de um nome maior
        const escaped = personName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const regex = new RegExp(
          `^\\s*${escaped}\\s*$`,
          "i"
        );
        
        // Tenta fazer match do conteúdo inteiro da célula
        if (regex.test(result)) {
          const url = byName.get(personName);
          if (url) {
            const trimmed = result.trim();
            const leadingSpace = result.length - result.trimStart().length;
            const trailingSpace = result.length - result.trimEnd().length;
            result = " ".repeat(leadingSpace) + 
                     `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${trimmed}</a>` +
                     " ".repeat(trailingSpace);
            break; // Encontrou, pode sair
          }
        }
      }
      
      return result;
    })
    .join("");
}

export type MediaInfo = Record<
  string,
  { width: number; height: number; variants: number[] }
>;

export const MEDIA_VARIANT_WIDTHS = [480, 800, 1200];

export function mediaVariantUrl(filename: string, width: number): string {
  return `/media/w/${width}/${filename}`;
}

function setAttribute(attributes: string, name: string, value: string): string {
  const pattern = new RegExp(`\\s${name}="[^"]*"`, "i");
  const cleaned = attributes.replace(pattern, "");
  return `${cleaned} ${name}="${escapeHtml(value)}"`;
}

/**
 * Otimiza as imagens do conteúdo já filtrado: carregamento preguiçoso,
 * decodificação assíncrona, srcset/sizes e dimensões. A primeira imagem
 * da página recebe prioridade alta (provável LCP) e não é preguiçosa.
 * Atributos de otimização são sempre recalculados, então repetir é seguro.
 */
export function optimizeImages(
  html: string,
  media: MediaInfo | undefined,
  firstIsPriority: boolean
): { html: string; usedPriority: boolean } {
  let usedPriority = !firstIsPriority;
  const result = html.replace(/<img\b((?:[^>"']|"[^"]*"|'[^']*')*?)\s*\/?>/gi, (_m, raw: string) => {
    let attributes = raw
      .replace(/\s(?:loading|decoding|fetchpriority|srcset|sizes)="[^"]*"/gi, "");
    const src = /\ssrc="\/media\/([^"\/?#]+)"/i.exec(attributes)?.[1];
    const info = src ? media?.[src] : undefined;
    if (info) {
      const hasWidth = /\swidth="/i.test(attributes);
      const hasHeight = /\sheight="/i.test(attributes);
      if (!hasWidth && !hasHeight && info.width > 0 && info.height > 0) {
        attributes = setAttribute(attributes, "width", String(info.width));
        attributes = setAttribute(attributes, "height", String(info.height));
      }
      if (info.variants.length > 0) {
        const candidates = info.variants
          .slice()
          .sort((a, b) => a - b)
          .map((w) => `${mediaVariantUrl(src!, w)} ${w}w`);
        candidates.push(`/media/${src} ${info.width}w`);
        const declared = /\swidth="(\d+)"/i.exec(attributes)?.[1];
        const limit = Math.min(declared ? Number(declared) : 960, 960);
        attributes = setAttribute(attributes, "srcset", candidates.join(", "));
        attributes = setAttribute(attributes, "sizes", `(max-width: ${limit}px) 100vw, ${limit}px`);
      }
    }
    attributes = setAttribute(attributes, "decoding", "async");
    if (!usedPriority) {
      usedPriority = true;
      attributes = setAttribute(attributes, "fetchpriority", "high");
    } else {
      attributes = setAttribute(attributes, "loading", "lazy");
    }
    return `<img${attributes}>`;
  });
  return { html: result, usedPriority };
}

/**
 * Páginas antigas usavam h1 dentro do conteúdo (o h1 agora é só o título
 * da página). Se houver algum h1, todos os títulos descem um nível.
 * Sem h1 o conteúdo já está no formato novo, então repetir é seguro.
 */
export function demoteLegacyHeadings(html: string): string {
  if (!/<h1[\s>]/i.test(html)) return html;
  return html.replace(/<(\/?)h([1-5])(?=[\s>])/gi, (_m, slash, level) => `<${slash}h${Number(level) + 1}`);
}

/** HTML completo de uma página pública. */
export function renderPageDocument(
  page: PageRecord,
  options: RenderOptions
): string {
  const year = !options.stored
    ? /^espetaculos\/(\d{4})\/.+/.exec(page.slug)?.[1]
    : undefined;
  const heading = page.title.trim()
    ? `${year ? `        <p class="pagina-ano">${year}</p>\n` : ""}        <h1 class="pagina-titulo">${escapeHtml(page.title.trim())}</h1>\n`
    : "";
  const cleanContent = sanitizeContent(demoteLegacyHeadings(page.content));
  // O arquivo salvo guarda o conteúdo limpo; as otimizações são aplicadas ao publicar.
  const optimizedContent = options.stored
    ? { html: cleanContent, usedPriority: false }
    : optimizeImages(cleanContent, options.media, true);
  const linkPeople =
    !options.stored && page.slug.startsWith("espetaculos/") && options.people;
  const content = linkPeople
    ? linkPeopleInTables(optimizedContent.html, options.people!)
    : optimizedContent.html;
  const main = `      <article class="pagina-conteudo">
${heading}        <div class="page-content"><!--aeca-content-start-->${content}<!--aeca-content-end--></div>
      </article>`;
  const isShowsIndex = page.slug === SHOWS_INDEX_SLUG && !options.stored;
  const listing = isShowsIndex
    ? optimizeImages(
        renderShowsListing(options.pages, options.preview),
        options.media,
        !optimizedContent.usedPriority
      ).html
    : "";
  const mainWithListing = listing
    ? main.replace(
        "<!--aeca-content-end--></div>",
        `<!--aeca-content-end-->\n${listing}</div>`
      )
    : main;
  const hasImages = /<img[\s>]/i.test(content) || /<img[\s>]/i.test(listing);
  const enhancements =
    (hasImages ? `\n    ${PAGE_SCRIPT}` : "") +
    (/data-card-grid|editor-card-grid/.test(content) ? `\n    ${CARDS_SCRIPT}` : "") +
    (isShowsIndex ? `\n    ${SHOWS_SCRIPT}` : "");
  const description = firstParagraphText(content).slice(0, 200);
  const eventImage =
    page.ogImage && OG_PATH.test(page.ogImage) ? page.ogImage : DEFAULT_OG_IMAGE;
  const jsonLd = options.stored
    ? null
    : buildEventJsonLd(
        { slug: page.slug, title: page.title.trim(), content: page.content },
        {
          origin: SITE_ORIGIN,
          siteName: SITE_NAME,
          image: SITE_ORIGIN + eventImage,
          description,
          pageUrl: pageUrl(page)
        }
      );
  return renderDocument({
    title: pageTitleTag(page.title),
    ogTitle: page.title.trim() || SITE_NAME,
    description,
    jsonLd,
    body: options.stored ? mainWithListing : renderChrome(mainWithListing) + enhancements,
    stylesheet: options.stylesheet,
    preview: options.preview,
    page,
    stored: options.stored
  });
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function metaContent(html: string, name: string): string | null {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(
    `<meta\\b(?=[^>]*\\bname=["']${escapedName}["'])[^>]*\\bcontent=(["'])(.*?)\\1[^>]*>`,
    "i"
  ).exec(html);
  return match ? decodeHtmlEntities(match[2]) : null;
}

function elementContent(html: string, tag: string, attributePattern: RegExp): string | null {
  const opening = new RegExp(`<${tag}\\b[^>]*>`, "gi");
  let match: RegExpExecArray | null;
  while ((match = opening.exec(html))) {
    if (!attributePattern.test(match[0])) continue;
    const bodyStart = opening.lastIndex;
    const tags = new RegExp(`<\\/?${tag}\\b[^>]*>`, "gi");
    tags.lastIndex = bodyStart;
    let depth = 1;
    let current: RegExpExecArray | null;
    while ((current = tags.exec(html))) {
      if (current[0].startsWith("</")) depth--;
      else if (!/\/\s*>$/.test(current[0])) depth++;
      if (depth === 0) return html.slice(bodyStart, current.index);
    }
    return null;
  }
  return null;
}

/** Lê um HTML salvo pelo editor ou uma página HTML pública existente. */
export function parsePageDocument(slug: string, html: string): PageRecord | null {
  if (!isValidSlug(slug) || !/<html\b/i.test(html)) return null;
  const title =
    metaContent(html, "aeca-page-title") ??
    decodeHtmlEntities(
      /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.replace(/<[^>]*>/g, "").trim() ?? ""
    ).replace(new RegExp(`\\s*[—-]\\s*${SITE_NAME.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "");
  const markerStart = "<!--aeca-content-start-->";
  const markerEnd = "<!--aeca-content-end-->";
  const start = html.indexOf(markerStart);
  const end = start < 0 ? -1 : html.indexOf(markerEnd, start + markerStart.length);
  const content =
    start >= 0 && end >= 0
      ? html.slice(start + markerStart.length, end)
      : elementContent(html, "div", /\bclass=["'][^"']*\bpage-content\b/i) ??
elementContent(html, "body", /<body\b/i) ??
"";
  return {
    slug,
    title,
    content,
    published: metaContent(html, "aeca-page-published") !== "false",
    updatedAt: metaContent(html, "aeca-page-updated-at") ?? undefined,
    ogImage: metaContent(html, "aeca-page-og-image") ?? undefined
  };
}

/**
 * Home sem página "inicio" publicada: lista as páginas publicadas
 * (somente títulos e links reais) ou, sem nenhuma, o aviso original.
 */
function renderFallbackHome(pages: PageRecord[], stylesheet: Stylesheet): string {
  const list = [...pages].sort(byLabel);
  const content = list.length
    ? `        <ul class="pagina-lista">
${list
  .map(
    (p) =>
      `          <li><a href="${escapeHtml(pageHref(p.slug))}">${escapeHtml(pageLabel(p))}</a></li>`
  )
  .join("\n")}
        </ul>`
    : "        <p>Site em reconstrução.</p>";
  const main = `      <article class="pagina-conteudo">
        <h1 class="pagina-titulo">${escapeHtml(SITE_NAME)}</h1>
${content}
      </article>`;
  return renderDocument({
    title: SITE_NAME,
    body: renderChrome(main),
    stylesheet
  });
}

function renderNotFound(stylesheet: Stylesheet): string {
  const main = `      <article class="pagina-conteudo">
        <h1 class="pagina-titulo">Página não encontrada</h1>
        <p><a href="/">Voltar ao início</a></p>
      </article>`;
  return renderDocument({
    title: `Página não encontrada — ${SITE_NAME}`,
    body: renderChrome(main),
    stylesheet
  });
}

/**
 * Todos os arquivos HTML do site a partir das páginas existentes.
 * Só entram páginas com `published === true`; o resto é ignorado.
 */
export function renderSite(
  allPages: PageRecord[],
  stylesheet: Stylesheet,
  people: PersonLink[] = [],
  media: MediaInfo = {}
): SiteFile[] {
  const pages = allPages.filter(
    (p) => p.published === true && isValidSlug(p.slug)
  );
  const options: RenderOptions = { pages, stylesheet, people, media };
  const files: SiteFile[] = pages.map((page) => ({
    file: pageFile(page.slug),
    html: renderPageDocument(page, options)
  }));
  if (!files.some((f) => f.file === "index.html")) {
    files.push({
      file: "index.html",
      html: renderFallbackHome(pages, stylesheet)
    });
  }
  files.push({ file: "404.html", html: renderNotFound(stylesheet) });
  const entries: SitemapEntry[] = pages.map((page) => ({
    path: pagePath(page.slug),
    lastmod: page.updatedAt
  }));
  entries.push({ path: "/" });
  files.push({ file: "sitemap.xml", html: renderSitemap(entries, SITE_ORIGIN) });
  files.push({ file: "robots.txt", html: renderRobots(SITE_ORIGIN) });
  return files;
}

/**
 * Resolve um caminho de URL ("/", "/institucional",
 * "/institucional.html") para o arquivo gerado, como o GitHub Pages faz.
 */
export function resolveSiteFile(
  files: SiteFile[],
  pathname: string
): SiteFile | undefined {
  let path = pathname.replace(/^\/+/, "").replace(/\/+$/, "");
  if (path === "" || path === "index" || path === "index.html") {
    return files.find((f) => f.file === "index.html");
  }
  if (path === "404.html") return undefined;
  if (path === "sitemap.xml" || path === "robots.txt") {
    return files.find((f) => f.file === path);
  }
  if (!path.endsWith(".html")) {
    const direct = files.find((f) => f.file === `${path}.html` && f.file !== "404.html");
    return direct ?? files.find((f) => f.file === `${path}/index.html`);
  }
  return files.find((f) => f.file === path && f.file !== "404.html");
}
