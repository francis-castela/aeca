import { createServer } from "node:http";
import {
  mkdir,
  readFile,
  writeFile,
  readdir,
  stat,
  lstat,
  unlink,
  rename,
  link,
  rmdir
} from "node:fs/promises";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { resolve, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";
const HOST = "127.0.0.1";
const PORT = 4179;
const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const MEDIA_DIRECTORY = resolve(PROJECT_ROOT, "media");
const OG_DIRECTORY = resolve(PROJECT_ROOT, "og");
const OG_MAX_BYTES = 300 * 1024;
const MAX_BODY_SIZE = 12 * 1024 * 1024;
const SYSTEM_ROOT_DIRECTORIES = new Set([
  "assets",
  "logos",
  "media",
  "node_modules",
  "og",
  "scripts",
  "src",
  ".editor"
]);
const VARIANT_WIDTHS = [480, 800, 1200];
const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif"
};

// Versões reduzidas ficam em media/w/<largura>/<arquivo> e são
// recriadas quando faltam, então repetir é seguro. GIFs não são reduzidos
// para não perder a animação.
async function ensureMediaVariants(filename) {
  const source = resolve(MEDIA_DIRECTORY, filename);
  const metadata = await sharp(source).metadata();
  const info = {
    width: metadata.width ?? 0,
    height: metadata.height ?? 0,
    variants: []
  };
  if (!info.width || filename.toLowerCase().endsWith(".gif")) return info;
  for (const width of VARIANT_WIDTHS) {
    if (width >= info.width) continue;
    const directory = resolve(MEDIA_DIRECTORY, "w", String(width));
    const target = resolve(directory, filename);
    try {
      await stat(target);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await mkdir(directory, { recursive: true });
      await sharp(source)
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .toFile(target);
    }
    info.variants.push(width);
  }
  return info;
}

async function removeMediaVariants(filename) {
  for (const width of VARIANT_WIDTHS) {
    await unlink(resolve(MEDIA_DIRECTORY, "w", String(width), filename)).catch(
      () => {}
    );
  }
}

async function renameMediaVariants(oldFilename, newFilename) {
  for (const width of VARIANT_WIDTHS) {
    const directory = resolve(MEDIA_DIRECTORY, "w", String(width));
    await rename(
      resolve(directory, oldFilename),
      resolve(directory, newFilename)
    ).catch(() => {});
  }
}

// ---------------------------------------------------------------------
// Lista de pessoas (nome,link): vira link nas tabelas das páginas de espetáculos.
const PEOPLE_FILE = resolve(PROJECT_ROOT, "espetaculos/pessoas-links.csv");

function normalizeName(name) {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function parsePeopleCsv(text) {
  const people = [];
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/).slice(1)) {
    const cut = line.lastIndexOf(",");
    if (cut < 0) continue;
    const name = line.slice(0, cut).trim().replace(/^"|"$/g, "").trim();
    const url = line.slice(cut + 1).trim();
    if (name && url) people.push({ name, url });
  }
  return people;
}

function serializePeopleCsv(people) {
  const rows = people.map(({ name, url }) =>
    `${/[",]/.test(name) ? `"${name.replace(/"/g, "")}"` : name},${url}`
  );
  return `nome,link\n${rows.join("\n")}\n`;
}

// Devolve { people } limpa ou { error } em português.
function validatePeople(value) {
  if (!Array.isArray(value) || value.length > 3000) {
    return { error: "Lista de pessoas inválida." };
  }
  const seen = new Map();
  const people = [];
  for (const item of value) {
    const name = typeof item?.name === "string" ? item.name.trim().replace(/\s+/g, " ") : "";
    const url = typeof item?.url === "string" ? item.url.trim() : "";
    if (!name || name.length > 120 || /[\r\n]/.test(name)) {
      return { error: "Há um nome vazio ou longo demais." };
    }
    if (!/^https?:\/\/[^\s"'<>]+$/i.test(url) || url.length > 500) {
      return { error: `O link de “${name}” precisa começar com http:// ou https://.` };
    }
    const key = normalizeName(name);
    if (seen.has(key)) {
      return { error: `“${name}” aparece mais de uma vez na lista.` };
    }
    seen.set(key, true);
    people.push({ name, url });
  }
  people.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return { people };
}

// ---------------------------------------------------------------------
// Páginas: <raiz>/<slug>.html. Lê JSONs antigos para migração compatível.
// Espelha isValidSlug de src/shared/page-renderer.ts.
// ---------------------------------------------------------------------
const SLUG_SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED_ROOT_SLUGS = ["api", "assets", "editor", "logos", "media", "og", "404"];
function isValidSlug(slug) {
  if (typeof slug !== "string" || slug.length === 0 || slug.length > 200) {
    return false;
  }
  const segments = slug.split("/");
  if (segments.length > 4) return false;
  if (!segments.every((s) => s.length <= 80 && SLUG_SEGMENT.test(s))) {
    return false;
  }
  return (
    !RESERVED_ROOT_SLUGS.includes(segments[0]) &&
    !SYSTEM_ROOT_DIRECTORIES.has(segments[0])
  );
}
function pagePathIn(directory, slug, extension) {
  if (!isValidSlug(slug)) {
    const error = new Error("Endereço (slug) inválido.");
    error.statusCode = 400;
    throw error;
  }
  const path = resolve(directory, `${slug}${extension}`);
  if (!path.startsWith(directory + sep)) {
    const error = new Error("Endereço (slug) inválido.");
    error.statusCode = 400;
    throw error;
  }
  return path;
}
const pagePath = (slug) => pagePathIn(PROJECT_ROOT, slug, ".html");
const jsonPagePath = (slug) => pagePathIn(PROJECT_ROOT, slug, ".json");
function decodeHtmlEntities(value) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}
function readMeta(html, name) {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(
    `<meta\\b(?=[^>]*\\bname=["']${escapedName}["'])[^>]*\\bcontent=(["'])(.*?)\\1[^>]*>`,
    "i"
  ).exec(html);
  return match ? decodeHtmlEntities(match[2]) : null;
}
function extractPageContent(html) {
  const markerStart = "<!--aeca-content-start-->";
  const markerEnd = "<!--aeca-content-end-->";
  const start = html.indexOf(markerStart);
  const end = start < 0 ? -1 : html.indexOf(markerEnd, start + markerStart.length);
  if (start >= 0 && end >= 0) {
    return html.slice(start + markerStart.length, end);
  }
  const opening = /<div\b[^>]*class=["'][^"']*\bpage-content\b[^"']*["'][^>]*>/i.exec(html);
  if (opening) {
    const bodyStart = opening.index + opening[0].length;
    const tags = /<\/?div\b[^>]*>/gi;
    tags.lastIndex = bodyStart;
    let depth = 1;
    let match;
    while ((match = tags.exec(html))) {
      if (match[0].startsWith("</")) depth--;
      else if (!/\/\s*>$/.test(match[0])) depth++;
      if (depth === 0) return html.slice(bodyStart, match.index);
    }
  }
  const body = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  return body?.[1] ?? html;
}
function parsePageHtml(slug, html, updatedAt) {
  if (!/<html\b/i.test(html)) return null;
  const titleMeta = readMeta(html, "aeca-page-title");
  const rawTitle = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "";
  const title = titleMeta ?? decodeHtmlEntities(rawTitle.replace(/<[^>]*>/g, "").trim())
    .replace(/\s*[—-]\s*Anchieta Arte Cênica$/, "");
  return {
    slug,
    title,
    content: extractPageContent(html),
    published: readMeta(html, "aeca-page-published") !== "false",
    updatedAt: readMeta(html, "aeca-page-updated-at") || updatedAt || null,
    ogImage: readMeta(html, "aeca-page-og-image") || null
  };
}
function normalizePage(slug, data) {
  return {
    slug,
    title: typeof data.title === "string" ? data.title : "",
    content: typeof data.content === "string" ? data.content : "",
    // Páginas antigas, sem o campo, continuam como rascunho.
    published: data.published === true,
    updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : null
  };
}
async function readPage(slug) {
  try {
    const [html, information] = await Promise.all([
      readFile(pagePath(slug), "utf8"),
      stat(pagePath(slug))
    ]);
    return parsePageHtml(slug, html, information.mtime.toISOString());
  } catch (error) {
    if (error.code === "ENOENT") {
      try {
        const legacyData = JSON.parse(await readFile(jsonPagePath(slug), "utf8"));
        return normalizePage(slug, legacyData);
      } catch (legacyError) {
        if (legacyError.code !== "ENOENT") throw legacyError;
      }
      return null;
    }
    throw error;
  }
}
async function listPages(directory, prefix = "", isProjectRoot = false) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const pages = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (
        entry.name.startsWith(".") ||
        (isProjectRoot &&
          !prefix &&
          SYSTEM_ROOT_DIRECTORIES.has(entry.name))
      ) {
        continue;
      }
      pages.push(
        ...(await listPages(
          resolve(directory, entry.name),
          `${prefix}${entry.name}/`,
          false
        ))
      );
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    const slug = `${prefix}${entry.name.slice(0, -5)}`;
    if (!isValidSlug(slug)) continue;
    const data = JSON.parse(await readFile(resolve(directory, entry.name), "utf8"));
    if (
      !data ||
      typeof data !== "object" ||
      typeof data.title !== "string" ||
      typeof data.content !== "string"
    ) {
      continue;
    }
    pages.push(normalizePage(slug, data));
  }
  return pages.filter(Boolean).sort((a, b) => a.slug.localeCompare(b.slug));
}
async function listAllPages() {
  const [projectPages, htmlPages] = await Promise.all([
    listPages(PROJECT_ROOT, "", true),
    listHtmlPages()
  ]);
  const pagesBySlug = new Map();
  for (const page of projectPages) pagesBySlug.set(page.slug, page);
  for (const page of htmlPages) pagesBySlug.set(page.slug, page);
  return [...pagesBySlug.values()].sort((a, b) => a.slug.localeCompare(b.slug));
}
async function listHtmlPages(directory = PROJECT_ROOT, prefix = "", isProjectRoot = true) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const pages = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (
        entry.name.startsWith(".") ||
        (isProjectRoot &&
          !prefix &&
          SYSTEM_ROOT_DIRECTORIES.has(entry.name))
      ) {
        continue;
      }
      pages.push(
        ...(await listHtmlPages(
          resolve(directory, entry.name),
          `${prefix}${entry.name}/`,
          false
        ))
      );
      continue;
    }
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".html")) continue;
    const slug = `${prefix}${entry.name.slice(0, -".html".length)}`;
    if (!isValidSlug(slug)) continue;
    const filepath = resolve(directory, entry.name);
    const [html, information] = await Promise.all([
      readFile(filepath, "utf8"),
      stat(filepath)
    ]);
    const page = parsePageHtml(slug, html, information.mtime.toISOString());
    if (page) pages.push(page);
  }
  return pages;
}
async function listProjectFolders(directory = PROJECT_ROOT, prefix = "") {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const folders = [];
  for (const entry of entries) {
    if (
      !entry.isDirectory() ||
      entry.name.startsWith(".") ||
      (!prefix && SYSTEM_ROOT_DIRECTORIES.has(entry.name))
    ) {
      continue;
    }
    const folder = `${prefix}${entry.name}`;
    folders.push(folder);
    folders.push(
      ...(await listProjectFolders(
        resolve(directory, entry.name),
        `${folder}/`
      ))
    );
  }
  return folders.sort((a, b) => a.localeCompare(b));
}
// Grava de forma atômica. Com `exclusive`, falha (EEXIST) se já existir,
// para nunca sobrescrever outra página sem querer.
function updateHtmlMeta(html, name, value) {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `(<meta\\b(?=[^>]*\\bname=["']${escapedName}["'])[^>]*\\bcontent=)(["'])(.*?)\\2([^>]*>)`,
    "i"
  );
  const escapedValue = String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  if (pattern.test(html)) {
    return html.replace(pattern, (_, prefix, quote, _previous, suffix) =>
      `${prefix}${quote}${escapedValue}${quote}${suffix}`
    );
  }
  return html.replace(/<head\b[^>]*>/i, (head) =>
    `${head}\n    <meta name="${name}" content="${escapedValue}" />`
  );
}
async function writePage(slug, data, { exclusive = false } = {}) {
  const path = pagePath(slug);
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  if (typeof data.documentHtml !== "string" || !/<html\b/i.test(data.documentHtml)) {
    const error = new Error("O documento HTML da página é inválido.");
    error.statusCode = 400;
    throw error;
  }
  const updatedAt = new Date().toISOString();
  const html = updateHtmlMeta(
    updateHtmlMeta(
      updateHtmlMeta(data.documentHtml, "aeca-page-title", data.title),
      "aeca-page-published",
      data.published === true
    ),
    "aeca-page-updated-at",
    updatedAt
  );
  await writeFile(temporary, html, "utf8");
  try {
    if (exclusive) {
      await link(temporary, path); // falha se o destino existir
    } else {
      await rename(temporary, path);
    }
  } finally {
    await unlink(temporary).catch(() => {});
  }
  return updatedAt;
}
async function updateStoredPageContent(slug, updateContent) {
  for (const path of [pagePath(slug), jsonPagePath(slug)]) {
    let source;
    try {
      source = await readFile(path, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    const updatedAt = new Date().toISOString();
    let updated;
    if (path.endsWith(".html")) {
      updated = updateHtmlMeta(
        source.replace(/(\/media\/[^\s"'<>]+)/g, updateContent),
        "aeca-page-updated-at",
        updatedAt
      );
    } else {
      const page = JSON.parse(source);
      page.content = page.content.replace(/(\/media\/[^\s"'<>]+)/g, updateContent);
      page.updatedAt = updatedAt;
      updated = `${JSON.stringify(page, null, 2)}\n`;
    }
    const temporary = `${path}.${randomUUID()}.tmp`;
    await writeFile(temporary, updated, "utf8");
    await rename(temporary, path);
    return true;
  }
  return false;
}
async function removeEmptyDirectories(directory, baseDirectory) {
  while (
    directory !== baseDirectory &&
    directory.startsWith(baseDirectory + sep)
  ) {
    try {
      await rmdir(directory);
    } catch {
      return;
    }
    directory = dirname(directory);
  }
}
function isLocalHost(value) {
  if (typeof value !== "string") return false;
  try {
    const hostname = new URL(value.includes("://") ? value : `http://${value}`).hostname;
    return hostname === "127.0.0.1" || hostname === "localhost";
  } catch {
    return false;
  }
}
// O site publicado fica na própria raiz do projeto: depois de qualquer alteração
// que afete as páginas, os arquivos são regenerados antes de responder.
let regeneration = Promise.resolve();
function regenerateSite() {
  const run = async () => {
    for (const filename of await readdir(MEDIA_DIRECTORY).catch(() => [])) {
      if (!/\.(jpg|jpeg|png|webp|gif)$/i.test(filename)) continue;
      await ensureMediaVariants(filename).catch(() => {});
    }
    await (await import("../../scripts/site.js")).generateSite();
  };
  regeneration = regeneration.then(run, run);
  return regeneration;
}
function changesSite(req) {
  if (req.method === "GET" || req.method === "HEAD") return false;
  return /^\/api\/(?:pages(?:\/|$)|draft$|people$|media\/[^/?]+\/rename$)/.test(req.url);
}
async function sendJson(res, status, data) {
  if (status < 300 && res.regenerateSite) {
    try {
      await regenerateSite();
    } catch (error) {
      console.error("Erro ao gerar o site:", error);
      status = 500;
      data = {
        error: "A alteração foi gravada, mas não foi possível gerar as páginas do site."
      };
    }
  }
  res.writeHead(status);
  res.end(JSON.stringify(data));
}
async function readRequestBody(req, limit = MAX_BODY_SIZE) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      const error = new Error("Conteúdo muito grande.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}
const server = createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.regenerateSite = changesSite(req);
  // Protege contra páginas externas (CSRF / DNS rebinding) falando com o editor.
  if (
    !isLocalHost(req.headers.host) ||
    (req.headers.origin && !isLocalHost(req.headers.origin))
  ) {
    sendJson(res, 403, { error: "Acesso permitido somente a partir do computador local." });
    return;
  }
  try {
    if (req.url === "/api/media" && req.method === "GET") {
      await mkdir(MEDIA_DIRECTORY, { recursive: true });
      const filenames = await readdir(MEDIA_DIRECTORY);
      const media = [];
      for (const filename of filenames) {
        const filepath = resolve(MEDIA_DIRECTORY, filename);
        const information = await stat(filepath);
        if (!information.isFile()) continue;
        const extension = filename.split(".").pop()?.toLowerCase();
        if (!["jpg", "jpeg", "png", "webp", "gif"].includes(extension ?? "")) {
          continue;
        }
        media.push({
          name: filename,
          url: `/media/${encodeURIComponent(filename)}`,
          size: information.size,
          updatedAt: information.mtime.toISOString()
        });
      }
      media.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      sendJson(res, 200, { media });
      return;
    }
    if (req.url === "/api/media" && req.method === "POST") {
      let data;
      try {
        data = JSON.parse(await readRequestBody(req));
      } catch (error) {
        if (error.statusCode === 413) {
          sendJson(res, 413, { error: error.message });
          return;
        }
        sendJson(res, 400, { error: "Dados da imagem inválidos." });
        return;
      }
      if (
        !data ||
        typeof data.type !== "string" ||
        typeof data.data !== "string"
      ) {
        sendJson(res, 400, { error: "Arquivo de imagem inválido." });
        return;
      }
      const extension = IMAGE_TYPES[data.type];
      if (!extension) {
        sendJson(res, 415, {
          error: "Formato não permitido. Use JPG, PNG, WebP ou GIF."
        });
        return;
      }
      const base64 = data.data.replace(/\s/g, "");
      if (
        !base64 ||
        base64.length % 4 !== 0 ||
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)
      ) {
        sendJson(res, 400, { error: "Dados da imagem inválidos." });
        return;
      }
      const buffer = Buffer.from(base64, "base64");
      if (buffer.length === 0 || buffer.length > 8 * 1024 * 1024) {
        sendJson(res, 413, {
          error: "A imagem deve ter no máximo 8 MB."
        });
        return;
      }
      // Confere a assinatura do arquivo, não apenas sua extensão.
      const signatures = {
        jpg: buffer.length >= 3 &&
          buffer[0] === 0xff &&
          buffer[1] === 0xd8 &&
          buffer[2] === 0xff,
        png: buffer.length >= 8 &&
          buffer.subarray(0, 8).equals(
            Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
          ),
        webp: buffer.length >= 12 &&
          buffer.toString("ascii", 0, 4) === "RIFF" &&
          buffer.toString("ascii", 8, 12) === "WEBP",
        gif: buffer.length >= 6 &&
          ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6))
      };
      if (!signatures[extension]) {
        sendJson(res, 415, {
          error: "O conteúdo do arquivo não corresponde ao formato informado."
        });
        return;
      }
      await mkdir(MEDIA_DIRECTORY, { recursive: true });
      // JPG e PNG viram WebP (mais leve) quando o resultado realmente é menor.
      // GIF e WebP ficam como estão para não perder animação nem qualidade.
      let stored = buffer;
      let storedExtension = extension;
      if (extension === "jpg" || extension === "png") {
        try {
          const webp = await sharp(buffer).rotate().webp({ quality: 82 }).toBuffer();
          if (webp.length < buffer.length) {
            stored = webp;
            storedExtension = "webp";
          }
        } catch {
          // Mantém o arquivo original se a conversão falhar.
        }
      }
      const filename = `${randomUUID()}.${storedExtension}`;
      await writeFile(resolve(MEDIA_DIRECTORY, filename), stored, {
        flag: "wx"
      });
      await ensureMediaVariants(filename).catch(() => {});
      sendJson(res, 201, {
        success: true,
        url: `/media/${filename}`
      });
      return;
    }
    if (req.url === "/api/people" && req.method === "GET") {
      let text = "";
      try {
        text = await readFile(PEOPLE_FILE, "utf8");
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      sendJson(res, 200, { people: parsePeopleCsv(text) });
      return;
    }
    if (req.url === "/api/people" && req.method === "PUT") {
      let data;
      try {
        data = JSON.parse(await readRequestBody(req));
      } catch {
        sendJson(res, 400, { error: "Dados da lista inválidos." });
        return;
      }
      const result = validatePeople(data?.people);
      if (result.error) {
        sendJson(res, 400, { error: result.error });
        return;
      }
      await mkdir(dirname(PEOPLE_FILE), { recursive: true });
      const temporary = `${PEOPLE_FILE}.${randomUUID()}.tmp`;
      await writeFile(temporary, serializePeopleCsv(result.people), "utf8");
      await rename(temporary, PEOPLE_FILE);
      sendJson(res, 200, { success: true, people: result.people });
      return;
    }
    if (req.url === "/api/media-info" && req.method === "GET") {
      await mkdir(MEDIA_DIRECTORY, { recursive: true });
      const info = {};
      for (const filename of await readdir(MEDIA_DIRECTORY)) {
        if (!/\.(jpg|jpeg|png|webp|gif)$/i.test(filename)) continue;
        if (!(await stat(resolve(MEDIA_DIRECTORY, filename))).isFile()) continue;
        try {
          info[filename] = await ensureMediaVariants(filename);
        } catch {
          // Imagem ilegível: fica sem otimização, mas a página continua válida.
        }
      }
      sendJson(res, 200, { media: info });
      return;
    }
    if (req.url === "/api/og-images" && req.method === "POST") {
      let data;
      try {
        data = JSON.parse(await readRequestBody(req));
      } catch (error) {
        sendJson(res, error.statusCode === 413 ? 413 : 400, {
          error: error.statusCode === 413 ? error.message : "Dados da imagem inválidos."
        });
        return;
      }
      if (!data || !isValidSlug(data.slug) || typeof data.data !== "string") {
        sendJson(res, 400, { error: "Dados da imagem de compartilhamento inválidos." });
        return;
      }
      const buffer = Buffer.from(data.data.replace(/\s/g, ""), "base64");
      const isJpeg =
        buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
      if (!isJpeg) {
        sendJson(res, 415, { error: "A imagem de compartilhamento precisa ser um JPG." });
        return;
      }
      if (buffer.length > OG_MAX_BYTES) {
        sendJson(res, 413, { error: "A imagem de compartilhamento deve ter no máximo 300 KB." });
        return;
      }
      await mkdir(OG_DIRECTORY, { recursive: true });
      const filename = `${data.slug.replace(/\//g, "-")}-og.jpg`;
      await writeFile(resolve(OG_DIRECTORY, filename), buffer);
      sendJson(res, 201, { success: true, url: `/og/${filename}` });
      return;
    }
    const mediaDeleteMatch = req.url.match(
      /^\/api\/media\/([^/?]+)$/
    );
    if (mediaDeleteMatch && req.method === "DELETE") {
      let filename;
      try {
        filename = decodeURIComponent(mediaDeleteMatch[1]);
      } catch {
        sendJson(res, 400, { error: "Nome de arquivo inválido." });
        return;
      }
      const allowedFilename =
        /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[a-z0-9]+(?:-[a-z0-9]+)*)\.(jpg|jpeg|png|webp|gif)$/i;
      if (!allowedFilename.test(filename)) {
        sendJson(res, 400, { error: "Nome de arquivo inválido." });
        return;
      }
      const imageUrl = `/media/${filename}`;
      let usedBy;
      try {
        usedBy = (await listAllPages()).filter((page) =>
          page.content.includes(imageUrl)
        );
      } catch {
        sendJson(res, 500, {
          error: "Não foi possível verificar as páginas salvas."
        });
        return;
      }
      if (usedBy.length > 0) {
        sendJson(res, 409, {
          error: `Esta imagem está sendo usada em: ${usedBy
            .map((page) => page.title || page.slug)
            .join(", ")}.`
        });
        return;
      }
      try {
        await unlink(resolve(MEDIA_DIRECTORY, filename));
        await removeMediaVariants(filename);
        sendJson(res, 200, { success: true });
      } catch (error) {
        if (error.code === "ENOENT") {
          sendJson(res, 404, { error: "Imagem não encontrada." });
          return;
        }
        throw error;
      }
      return;
    }
    const mediaRenameMatch = req.url.match(
      /^\/api\/media\/([^/?]+)\/rename$/
    );
    if (mediaRenameMatch && req.method === "POST") {
      let oldFilename;
      try {
        oldFilename = decodeURIComponent(mediaRenameMatch[1]);
      } catch {
        sendJson(res, 400, { error: "Nome de arquivo inválido." });
        return;
      }
      const allowedFilename =
        /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[a-z0-9]+(?:-[a-z0-9]+)*)\.(jpg|jpeg|png|webp|gif)$/i;
      if (!allowedFilename.test(oldFilename)) {
        sendJson(res, 400, { error: "Nome de arquivo inválido." });
        return;
      }
      let data;
      try {
        data = JSON.parse(await readRequestBody(req));
      } catch (error) {
        sendJson(res, 400, { error: "Dados de renomeação inválidos." });
        return;
      }
      if (!data || typeof data.name !== "string") {
        sendJson(res, 400, { error: "Informe o novo nome da imagem." });
        return;
      }
      const extension = oldFilename.split(".").pop().toLowerCase();
      const baseName = data.name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      if (!baseName || baseName.length > 100) {
        sendJson(res, 400, {
          error: "Use um nome de 1 a 100 caracteres válidos."
        });
        return;
      }
      const newFilename = `${baseName}.${extension}`;
      if (newFilename === oldFilename) {
        sendJson(res, 200, {
          success: true,
          filename: newFilename,
          url: `/media/${newFilename}`
        });
        return;
      }
      const oldPath = resolve(MEDIA_DIRECTORY, oldFilename);
      const newPath = resolve(MEDIA_DIRECTORY, newFilename);
      try {
        await stat(oldPath);
      } catch (error) {
        if (error.code === "ENOENT") {
          sendJson(res, 404, { error: "Imagem não encontrada." });
          return;
        }
        throw error;
      }
      try {
        await stat(newPath);
        sendJson(res, 409, {
          error: "Já existe uma imagem com esse nome."
        });
        return;
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      const oldUrl = `/media/${oldFilename}`;
      const newUrl = `/media/${newFilename}`;
      let affected;
      try {
        affected = (await listAllPages()).filter((page) =>
          page.content.includes(oldUrl)
        );
      } catch {
        sendJson(res, 500, {
          error: "Não foi possível ler as páginas salvas."
        });
        return;
      }
      const updatedSlugs = [];
      try {
        await rename(oldPath, newPath);
        await renameMediaVariants(oldFilename, newFilename);
        for (const page of affected) {
          if (
            await updateStoredPageContent(
              page.slug,
              (url) =>
                url === oldUrl
                  ? newUrl
                  : url.replace(
                      new RegExp(`^(/media/w/\\d+/)${oldFilename.replace(/[.]/g, "\\.")}$`),
                      `$1${newFilename}`
                    )
            )
          ) {
            updatedSlugs.push(page.slug);
          }
        }
      } catch (error) {
        // Desfaz o que foi feito, para não deixar páginas apontando para
        // um arquivo inexistente.
        for (const slug of updatedSlugs) {
          await updateStoredPageContent(
            slug,
            (url) => (url === newUrl ? oldUrl : url)
          ).catch(() => {});
        }
        try {
          await rename(newPath, oldPath);
        } catch {
          // Mantém o erro original para diagnóstico.
        }
        throw error;
      }
      sendJson(res, 200, {
        success: true,
        filename: newFilename,
        url: newUrl
      });
      return;
    }
    const pathname = new URL(req.url, "http://localhost").pathname;
    // Compatibilidade: /api/draft é a página "rascunho".
    const legacyDraft = pathname === "/api/draft";
    const pageFolders = pathname === "/api/page-folders";
    const pagesMatch = /^\/api\/pages(?:\/(.+))?$/.exec(pathname);
    if (!legacyDraft && !pageFolders && !pagesMatch) {
      sendJson(res, 404, { error: "Rota não encontrada." });
      return;
    }
    let slug = null;
    if (legacyDraft) {
      slug = "rascunho";
    } else if (pagesMatch && pagesMatch[1] !== undefined) {
      try {
        slug = pagesMatch[1].split("/").map(decodeURIComponent).join("/");
      } catch {
        sendJson(res, 400, { error: "Endereço (slug) inválido." });
        return;
      }
      if (!isValidSlug(slug)) {
        sendJson(res, 400, { error: "Endereço (slug) inválido." });
        return;
      }
    }
    const readJsonBody = async () => {
      try {
        const body = JSON.parse(await readRequestBody(req));
        if (body && typeof body === "object" && !Array.isArray(body)) return body;
      } catch (error) {
        if (error.statusCode === 413) throw error;
      }
      const error = new Error("JSON inválido.");
      error.statusCode = 400;
      throw error;
    };
    if (pageFolders && req.method === "GET") {
      sendJson(res, 200, { folders: await listProjectFolders() });
      return;
    }
    if (pageFolders && req.method === "POST") {
      const data = await readJsonBody();
      if (
        typeof data.folder !== "string" ||
        data.folder.length === 0 ||
        data.folder.split("/").some(
          (segment) =>
            !segment ||
            segment.startsWith(".") ||
            !/^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,79}$/.test(segment)
        ) ||
        SYSTEM_ROOT_DIRECTORIES.has(data.folder.split("/")[0])
      ) {
        sendJson(res, 400, { error: "Nome de pasta inválido." });
        return;
      }
      const path = resolve(PROJECT_ROOT, data.folder);
      if (!path.startsWith(PROJECT_ROOT + sep)) {
        sendJson(res, 400, { error: "Nome de pasta inválido." });
        return;
      }
      let currentPath = PROJECT_ROOT;
      for (const segment of data.folder.split("/")) {
        currentPath = resolve(currentPath, segment);
        try {
          const information = await lstat(currentPath);
          if (information.isSymbolicLink() || !information.isDirectory()) {
            sendJson(res, 409, { error: "Já existe um arquivo com esse nome." });
            return;
          }
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
          await mkdir(currentPath);
        }
      }
      sendJson(res, 201, { success: true, folder: data.folder });
      return;
    }
    if (pageFolders) {
      res.setHeader("Allow", "GET, POST");
      sendJson(res, 405, { error: "Método não permitido." });
      return;
    }
    // GET /api/pages — lista
    if (slug === null && req.method === "GET") {
      const pages = (await listAllPages()).map(
        ({ slug, title, published, updatedAt }) => ({
          slug, title, published, updatedAt
        })
      );
      sendJson(res, 200, { pages });
      return;
    }
    // POST /api/pages — cria (nunca sobrescreve)
    if (slug === null && req.method === "POST") {
      const data = await readJsonBody();
      if (!isValidSlug(data.slug)) {
        sendJson(res, 400, {
          error: "Endereço inválido. Use letras minúsculas, números e hífens (ex.: institucional)."
        });
        return;
      }
      if (typeof data.title !== "string") {
        sendJson(res, 400, { error: "Título inválido." });
        return;
      }
      if (await readPage(data.slug)) {
        sendJson(res, 409, { error: "Já existe uma página com esse endereço." });
        return;
      }
      const page = {
        title: data.title,
        content: typeof data.content === "string" ? data.content : "",
        published: data.published === true,
        documentHtml: data.documentHtml
      };
      try {
        page.updatedAt = await writePage(data.slug, page, { exclusive: true });
      } catch (error) {
        if (error.code === "EEXIST") {
          sendJson(res, 409, { error: "Já existe uma página com esse endereço." });
          return;
        }
        throw error;
      }
      sendJson(res, 201, { success: true, page: { slug: data.slug, ...page } });
      return;
    }
    if (slug === null) {
      res.setHeader("Allow", "GET, POST");
      sendJson(res, 405, { error: "Método não permitido." });
      return;
    }
    // GET /api/pages/<slug>
    if (req.method === "GET") {
      const page = await readPage(slug);
      if (!page) {
        // /api/draft sempre respondeu com um rascunho vazio.
        if (legacyDraft) {
          sendJson(res, 200, { title: "", content: "" });
          return;
        }
        sendJson(res, 404, { error: "Página não encontrada." });
        return;
      }
      sendJson(res, 200, page);
      return;
    }
    // PUT /api/pages/<slug> (e POST /api/draft) — salva; renomeia com newSlug
    if (req.method === "PUT" || (legacyDraft && req.method === "POST")) {
      const data = await readJsonBody();
      if (
        typeof data.title !== "string" ||
        typeof data.content !== "string" ||
        typeof data.documentHtml !== "string"
      ) {
        sendJson(res, 400, { error: "Formato de página inválido." });
        return;
      }
      const current = await readPage(slug);
      if (!current && !legacyDraft) {
        sendJson(res, 404, { error: "Página não encontrada." });
        return;
      }
      // Proteção contra edição obsoleta (outra aba ou edição manual do arquivo).
      if (
        current &&
        typeof data.expectedUpdatedAt === "string" &&
        current.updatedAt !== data.expectedUpdatedAt
      ) {
        sendJson(res, 409, {
          error: "A página foi alterada em outro lugar. Recarregue antes de salvar.",
          conflict: true
        });
        return;
      }
      const page = {
        title: data.title,
        content: data.content,
        published:
          typeof data.published === "boolean"
            ? data.published
            : current?.published === true,
        documentHtml: data.documentHtml
      };
      const newSlug = data.newSlug === undefined ? slug : data.newSlug;
      if (newSlug !== slug) {
        if (!isValidSlug(newSlug)) {
          sendJson(res, 400, {
            error: "Endereço inválido. Use letras minúsculas, números e hífens (ex.: institucional)."
          });
          return;
        }
        try {
          page.updatedAt = await writePage(newSlug, page, { exclusive: true });
        } catch (error) {
          if (error.code === "EEXIST") {
            sendJson(res, 409, { error: "Já existe uma página com esse endereço." });
            return;
          }
          throw error;
        }
        await unlink(pagePath(slug)).catch(() => {});
        await unlink(jsonPagePath(slug)).catch(() => {});
        await removeEmptyDirectories(dirname(jsonPagePath(slug)), PROJECT_ROOT);
      } else {
        page.updatedAt = await writePage(slug, page);
        await unlink(jsonPagePath(slug)).catch(() => {});
        await removeEmptyDirectories(dirname(jsonPagePath(slug)), PROJECT_ROOT);
      }
      sendJson(res, 200, { success: true, page: { slug: newSlug, ...page } });
      return;
    }
    // DELETE /api/pages/<slug>
    if (req.method === "DELETE" && !legacyDraft) {
      const candidates = [pagePath(slug), jsonPagePath(slug)];
      let deleted = false;
      let firstError;
      for (const candidate of candidates) {
        try {
          await unlink(candidate);
          deleted = true;
        } catch (error) {
          if (error.code !== "ENOENT") {
            firstError ??= error;
            break;
          }
        }
      }
      if (firstError) throw firstError;
      if (!deleted) {
        sendJson(res, 404, { error: "Página não encontrada." });
        return;
      }
      await removeEmptyDirectories(dirname(jsonPagePath(slug)), PROJECT_ROOT);
      sendJson(res, 200, { success: true });
      return;
    }
    res.setHeader("Allow", "GET, PUT, DELETE");
    sendJson(res, 405, { error: "Método não permitido." });
  } catch (error) {
    if (error.statusCode === 400 || error.statusCode === 413) {
      sendJson(res, error.statusCode, { error: error.message });
      return;
    }
    console.error("Erro no servidor do editor:", error);
    if (!res.headersSent) {
      sendJson(res, 500, {
        error: "Erro interno ao acessar os arquivos."
      });
    }
  }
});
export function startEditorServer() {
  return new Promise((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(PORT, HOST, () => {
      server.off("error", reject);
      resolvePromise(server);
    });
  });
}
// Execução direta: `node .editor/server/editor-server.js` (só a API).
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startEditorServer().then(
    () => console.log(`Servidor do editor ativo em http://${HOST}:${PORT}`),
    (error) => {
      console.error(`Não foi possível iniciar a API do editor: ${error.message}`);
      process.exit(1);
    }
  );
}
