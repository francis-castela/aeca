/**
 * SEO automático: dados estruturados de evento (JSON-LD), sitemap e robots.
 * Funções puras, sem DOM nem Node. Tudo é calculado a partir do conteúdo da
 * página no build, então quem edita não precisa preencher nada.
 */

import { isShowSlug, plainText } from "./shows-listing.ts";

export type SeoPage = { slug: string; title: string; content: string; published?: boolean };

export type EventOptions = {
  origin: string;
  siteName: string;
  /** Imagem absoluta (https/http) do espetáculo. */
  image: string;
  description: string;
  pageUrl: string;
};

const cells = (row: string): string[] =>
  [...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((cell) => cell[1]);

const paragraphs = (html: string): string[] => {
  const found = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((match) => plainText(match[1].replace(/<br\s*\/?>/gi, " ")))
    .filter(Boolean);
  return found.length ? found : [plainText(html)].filter(Boolean);
};

function normalizeLabel(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

const DATE = /(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/;
const TIME = /(\d{1,2})\s*(?:[:hH])\s*(\d{2})?/;

/** Converte "22/11 - 17:00" (ano vem do endereço da página) em data ISO de Brasília. */
export function parseShowDate(text: string, defaultYear: string): string | null {
  const match = DATE.exec(text);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  const year = match[3] ?? defaultYear;
  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const time = TIME.exec(text.slice(match.index + match[0].length));
  if (!time) return date;
  const hour = Number(time[1]);
  const minute = Number(time[2] ?? "0");
  if (hour > 23 || minute > 59) return date;
  return `${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00-03:00`;
}

/** Menor valor em reais encontrado na tabela de ingressos. */
function lowestPrice(content: string): string | null {
  const prices: number[] = [];
  for (const table of content.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    if (!/ingresso|inteira|meia/i.test(plainText(table[0]).slice(0, 80))) continue;
    // "+ R$ 3,99 taxa" é a taxa de serviço, não o preço do ingresso.
    for (const price of plainText(table[0]).replace(/\+\s*R\$\s*[\d.,]+\s*(?:de\s+)?taxa/gi, "").matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})(?!\s*(?:de\s+)?taxa)/g)) {
      const value = Number(price[1].replace(/\./g, "").replace(",", "."));
      if (value > 0) prices.push(value);
    }
  }
  return prices.length ? Math.min(...prices).toFixed(2) : null;
}

/** Eventos (um por apresentação) lidos da infobox e dos botões da página. */
export function buildEventJsonLd(page: SeoPage, options: EventOptions): string | null {
  if (!isShowSlug(page.slug)) return null;
  const year = /^espetaculos\/(\d{4})\//.exec(page.slug)?.[1];
  if (!year) return null;
  const infobox = /<aside\b[^>]*data-infobox[^>]*>[\s\S]*?<\/aside>/i.exec(page.content)?.[0];
  if (!infobox) return null;

  const dates: string[] = [];
  let placeName = "";
  let address = "";
  for (const row of infobox.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const [label, value] = cells(row[1]);
    if (label === undefined || value === undefined) continue;
    const key = normalizeLabel(plainText(label));
    if (key.startsWith("apresenta") || key.startsWith("data") || key.startsWith("horario")) {
      for (const line of paragraphs(value)) {
        const date = parseShowDate(line, year);
        if (date) dates.push(date);
      }
    } else if (key.startsWith("loca") || key.startsWith("endereco")) {
      const [name, ...rest] = paragraphs(value);
      placeName = name ?? "";
      address = rest.join(", ");
    }
  }
  if (!dates.length) return null;

  const ticketUrl =
    /<a\b[^>]*data-kind=["']ticket["'][^>]*>/i.exec(page.content)?.[0].match(/\bhref=["']([^"']+)["']/i)?.[1] ??
    [...page.content.matchAll(/<a\b[^>]*\bhref=["'](https?:[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].find((match) =>
      /ingresso/i.test(plainText(match[2]))
    )?.[1];
  const price = lowestPrice(page.content);
  const offers = ticketUrl
    ? {
        "@type": "Offer",
        url: plainText(ticketUrl),
        availability: "https://schema.org/InStock",
        priceCurrency: "BRL",
        ...(price ? { price } : {})
      }
    : undefined;

  const events = dates.map((startDate) => ({
    "@context": "https://schema.org",
    "@type": "Event",
    name: page.title,
    startDate,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    ...(placeName
      ? {
          location: {
            "@type": "Place",
            name: placeName,
            ...(address ? { address } : {})
          }
        }
      : {}),
    image: [options.image],
    ...(options.description ? { description: options.description } : {}),
    url: options.pageUrl,
    organizer: { "@type": "Organization", name: options.siteName, url: options.origin },
    ...(offers ? { offers } : {})
  }));
  // "<" escapado: o JSON nunca consegue fechar a tag <script>.
  return JSON.stringify(events.length === 1 ? events[0] : events).replace(/</g, "\\u003c");
}

export type SitemapEntry = { path: string; lastmod?: string };

const xmlEscape = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function renderSitemap(entries: SitemapEntry[], origin: string): string {
  const unique = new Map<string, SitemapEntry>();
  for (const entry of entries) unique.set(entry.path, entry);
  const urls = [...unique.values()]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((entry) => {
      const lastmod = entry.lastmod && /^\d{4}-\d{2}-\d{2}/.test(entry.lastmod)
        ? `\n    <lastmod>${entry.lastmod.slice(0, 10)}</lastmod>`
        : "";
      return `  <url>\n    <loc>${xmlEscape(origin + entry.path)}</loc>${lastmod}\n  </url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function renderRobots(origin: string): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
}

/* ------------------------------------------------------------------ */
/* Contraste (WCAG)                                                    */
/* ------------------------------------------------------------------ */

function parseColor(value: string): [number, number, number] | null {
  const text = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text);
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((d) => d + d).join("") : hex[1];
    return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16)) as [number, number, number];
  }
  const rgb = /^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})/.exec(text);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return null;
}

function luminance([r, g, b]: [number, number, number]): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Razão de contraste WCAG entre duas cores CSS (null se alguma não for reconhecida). */
export function contrastRatio(foreground: string, background: string): number | null {
  const fg = parseColor(foreground);
  const bg = parseColor(background);
  if (!fg || !bg) return null;
  const [light, dark] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}
