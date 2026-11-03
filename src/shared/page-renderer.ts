/**
 * Renderer único das páginas públicas da A.E.C.A.
 *
 * É usado por três consumidores, para que não exista mais de uma
 * implementação visual:
 *   - o build do Vite (scripts/vite-pages.ts), que gera os .html estáticos;
 *   - o servidor de desenvolvimento do Vite;
 *   - a aba "Prévia" do editor.
 *
 * Este módulo não depende de DOM nem de Node: roda no navegador e no build.
 */

export const SITE_NAME = "Anchieta Arte Cênica";
/** Página cujo conteúdo, quando publicado, vira a home (`/`). */
export const HOME_SLUG = "inicio";

export type PageRecord = {
  slug: string;
  title: string;
  content: string;
  published: boolean;
  updatedAt?: string;
};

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
  "index",
  "media",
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

/** URL pública canônica. Sempre com .html, que funciona em qualquer host. */
export function pageHref(slug: string): string {
  return slug === HOME_SLUG ? "/" : `/${slug}.html`;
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
      property === "background-color" &&
      /^(#[0-9a-f]{3,8}|[a-z]+|rgba?\(\s*[\d.\s,%/]+\))$/i.test(val)
    ) {
      kept.push(`background-color: ${val}`);
    } else if (
      (property === "width" || property === "min-width" || property === "max-width") &&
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

type NavItem = { href: string; label: string; current: boolean };

function pageLabel(page: PageRecord): string {
  return page.title.trim() || page.slug;
}

function byLabel(a: PageRecord, b: PageRecord): number {
  return pageLabel(a).localeCompare(pageLabel(b), "pt-BR");
}

function buildNav(pages: PageRecord[], currentSlug: string | null): NavItem[] {
  const items: NavItem[] = [
    { href: "/", label: "Início", current: currentSlug === HOME_SLUG }
  ];
  const top = pages
    .filter((p) => p.slug !== HOME_SLUG && !p.slug.includes("/"))
    .sort(byLabel);
  for (const page of top) {
    items.push({
      href: pageHref(page.slug),
      label: pageLabel(page),
      current: page.slug === currentSlug
    });
  }
  return items;
}

function renderChrome(nav: NavItem[], main: string): string {
  const links = nav
    .map(
      (item) =>
        `<a href="${escapeHtml(item.href)}"${
          item.current ? ' aria-current="page"' : ""
        }>${escapeHtml(item.label)}</a>`
    )
    .join("\n        ");
  return `<header class="cabecalho">
      <a class="marca" href="/">${escapeHtml(SITE_NAME)}</a>
      <nav aria-label="Navegação principal">
        ${links}
      </nav>
    </header>
    <main class="pagina">
${main}
    </main>`;
}

function renderDocument(options: {
  title: string;
  body: string;
  stylesheet: Stylesheet;
  preview?: boolean;
  page?: PageRecord;
}): string {
  const style =
    "href" in options.stylesheet
      ? `<link rel="stylesheet" href="${escapeHtml(options.stylesheet.href)}" />`
      : `<style>${options.stylesheet.inline.replace(/<\/style/gi, "<\\/style")}</style>`;
  const base = options.preview ? '\n    <base target="_blank" />' : "";
  const pageMetadata = options.page
    ? `
    <meta name="aeca-page-title" content="${escapeHtml(options.page.title)}" />
    <meta name="aeca-page-published" content="${options.page.published ? "true" : "false"}" />
    <meta name="aeca-page-updated-at" content="${escapeHtml(options.page.updatedAt ?? "")}" />`
    : "";
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#fdf8f4" />${base}${pageMetadata}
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
};

/** HTML completo de uma página pública. */
export function renderPageDocument(
  page: PageRecord,
  options: RenderOptions
): string {
  const heading = page.title.trim()
    ? `        <h1 class="pagina-titulo">${escapeHtml(page.title.trim())}</h1>\n`
    : "";
  const main = `      <article class="pagina-conteudo">
${heading}        <div class="page-content"><!--aeca-content-start-->${sanitizeContent(page.content)}<!--aeca-content-end--></div>
      </article>`;
  return renderDocument({
    title: pageTitleTag(page.title),
    body: renderChrome(buildNav(options.pages, page.slug), main),
    stylesheet: options.stylesheet,
    preview: options.preview,
    page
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
    `<meta\\b(?=[^>]*\\bname=["']${escapedName}["'])[^>]*\\bcontent=["']([^"']*)["'][^>]*>`,
    "i"
  ).exec(html);
  return match ? decodeHtmlEntities(match[1]) : null;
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
    updatedAt: metaContent(html, "aeca-page-updated-at") ?? undefined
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
    body: renderChrome(buildNav(pages, HOME_SLUG), main),
    stylesheet
  });
}

function renderNotFound(pages: PageRecord[], stylesheet: Stylesheet): string {
  const main = `      <article class="pagina-conteudo">
        <h1 class="pagina-titulo">Página não encontrada</h1>
        <p><a href="/">Voltar ao início</a></p>
      </article>`;
  return renderDocument({
    title: `Página não encontrada — ${SITE_NAME}`,
    body: renderChrome(buildNav(pages, null), main),
    stylesheet
  });
}

/**
 * Todos os arquivos HTML do site a partir das páginas existentes.
 * Só entram páginas com `published === true`; o resto é ignorado.
 */
export function renderSite(
  allPages: PageRecord[],
  stylesheet: Stylesheet
): SiteFile[] {
  const pages = allPages.filter(
    (p) => p.published === true && isValidSlug(p.slug)
  );
  const options: RenderOptions = { pages, stylesheet };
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
  files.push({ file: "404.html", html: renderNotFound(pages, stylesheet) });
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
  if (!path.endsWith(".html")) path += ".html";
  return files.find((f) => f.file === path && f.file !== "404.html");
}
