/**
 * Revisão antes de publicar: procura problemas comuns e os descreve em
 * linguagem simples. Função pura (sem DOM), por isso é testável no Node.
 */

import { contrastRatio } from "../../src/shared/seo.ts";
import { firstParagraphText } from "../../src/shared/shows-listing.ts";

export type ReviewIssue = {
  id: string;
  level: "erro" | "aviso";
  message: string;
  /** Ação oferecida ao usuário, quando houver. */
  fix?: "optimize-images" | "describe-images" | "edit-people";
  /** Imagens envolvidas (endereços), quando a ação for sobre imagens. */
  images?: string[];
  /** Nomes envolvidos, quando a ação for sobre a lista de pessoas. */
  names?: string[];
};

export type ReviewInput = {
  title: string;
  html: string;
  /** Endereços (slugs) das páginas existentes, para conferir links internos. */
  pageSlugs: string[];
  /** Tamanho em bytes de imagens da biblioteca, por endereço. */
  imageSizes?: Record<string, number>;
  /** Endereço da página (ex.: "espetaculos/2026/nome"); vazio para páginas novas. */
  slug?: string | null;
  /** Nomes da lista de pessoas com link. Sem isso, a conferência de elenco é ignorada. */
  people?: string[];
};

/** Cor do texto do site e cor de fundo das células sem cor própria. */
const PAGE_TEXT_COLOR = "#000000";
const MIN_CONTRAST = 4.5;

const normalizeName = (name: string): string => name.trim().replace(/\s+/g, " ").toLowerCase();

const plain = (html: string): string =>
  html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ");

const CAST_HEADER = /ator|atriz|respons[aá]vel|int[eé]rprete|elenco|aluno/i;

/** Nomes de pessoas nas colunas "Ator/Atriz", "Responsável" etc. das tabelas. */
export function castNames(html: string): string[] {
  const names = new Set<string>();
  for (const table of html.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    const rows = [...table[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) =>
      [...row[1].matchAll(/<(t[dh])\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((cell) => ({
        tag: cell[1].toLowerCase(),
        html: cell[2]
      }))
    );
    const header = rows[0];
    if (!header || !header.every((cell) => cell.tag === "th")) continue;
    const columns = header
      .map((cell, index) => (CAST_HEADER.test(plain(cell.html)) ? index : -1))
      .filter((index) => index >= 0);
    for (const row of rows.slice(1)) {
      for (const column of columns) {
        const cell = row[column];
        if (!cell) continue;
        for (const line of plain(cell.html).split(/\n|,|;|\s\/\s|\s+e\s+/)) {
          const name = line.trim().replace(/\s+/g, " ");
          if (name.length > 1 && name.length <= 60) names.add(name);
        }
      }
    }
  }
  return [...names];
}

/** Acima disso a foto é considerada pesada para o site. */
export const HEAVY_IMAGE_BYTES = 1.5 * 1024 * 1024;

function attribute(tag: string, name: string): string | null {
  const match = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(tag);
  return match ? (match[2] ?? match[3] ?? "") : null;
}

function internalSlug(href: string): string | null {
  if (!href.startsWith("/") || href.startsWith("//")) return null;
  const path = href.split(/[?#]/)[0];
  if (path.startsWith("/media/")) return null;
  return path.replace(/^\/+|\/+$/g, "").replace(/\.html$/i, "");
}

export function reviewDocument(input: ReviewInput): ReviewIssue[] {
  const issues: ReviewIssue[] = [];
  const html = input.html;

  if (!input.title.trim()) {
    issues.push({
      id: "title",
      level: "erro",
      message: "A página está sem título. Escreva o título no topo do documento."
    });
  }

  const text = html.replace(/<[^>]*>/g, "").trim();
  if (!text && !/<img[\s>]/i.test(html)) {
    issues.push({ id: "empty", level: "aviso", message: "A página está vazia." });
  }

  const missingAlt = [...html.matchAll(/<img\b[^>]*>/gi)].filter(
    (match) => !(attribute(match[0], "alt") ?? "").trim()
  );
  if (missingAlt.length) {
    issues.push({
      id: "alt",
      level: "aviso",
      message:
        missingAlt.length === 1
          ? "1 foto está sem descrição (o texto que leitores de tela leem para quem não enxerga a imagem)."
          : `${missingAlt.length} fotos estão sem descrição (o texto que leitores de tela leem para quem não enxerga a imagem).`,
      fix: "describe-images"
    });
  }

  const slugs = new Set(input.pageSlugs);
  const emptyLinks: string[] = [];
  const unknownLinks = new Set<string>();
  for (const match of html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = (attribute(match[0], "href") ?? "").trim();
    const label = match[1].replace(/<[^>]*>/g, "").trim() || (/<img[\s>]/i.test(match[1]) ? "foto" : "");
    if (!href || href === "#" || /^https?:\/\/$/i.test(href) || /^javascript:/i.test(href)) {
      emptyLinks.push(label || "(sem texto)");
      continue;
    }
    const slug = internalSlug(href);
    if (slug && slug !== "" && !slugs.has(slug) && !href.endsWith("/")) unknownLinks.add(href);
  }
  if (emptyLinks.length) {
    issues.push({
      id: "empty-links",
      level: "erro",
      message: `Há ${emptyLinks.length === 1 ? "um link" : `${emptyLinks.length} links`} sem endereço: ${emptyLinks
        .slice(0, 3)
        .map((label) => `“${label}”`)
        .join(", ")}. Selecione o texto e use “Link” para corrigir ou remover.`
    });
  }
  if (unknownLinks.size) {
    issues.push({
      id: "unknown-links",
      level: "aviso",
      message: `Estes links apontam para páginas que não encontrei: ${[...unknownLinks].slice(0, 3).join(", ")}. Confira se o endereço está certo.`
    });
  }

  const heavy = Object.entries(input.imageSizes ?? {})
    .filter(([src, size]) => size > HEAVY_IMAGE_BYTES && html.includes(src))
    .map(([src]) => src);
  if (heavy.length) {
    issues.push({
      id: "heavy-images",
      level: "aviso",
      message: `${heavy.length === 1 ? "1 foto é muito pesada" : `${heavy.length} fotos são muito pesadas`} e deixam a página lenta no celular.`,
      fix: "optimize-images",
      images: heavy
    });
  }

  const levels = [...html.matchAll(/<h([2-4])\b/gi)].map((match) => Number(match[1]));
  if (levels.some((level, index) => index > 0 && level - levels[index - 1] > 1)) {
    issues.push({
      id: "heading-levels",
      level: "aviso",
      message:
        "Os títulos pulam de nível (por exemplo, de Título 1 direto para Título 3). Isso atrapalha quem usa leitor de tela."
    });
  }

  const vague = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)]
    .filter((match) => !/\bclass=["'][^"']*editor-button/i.test(match[1]))
    .map((match) => plain(match[2]).trim())
    .filter((label) => /^(clique aqui|aqui|link|veja|saiba mais|leia mais)\.?$/i.test(label));
  if (vague.length) {
    issues.push({
      id: "vague-links",
      level: "aviso",
      message: `Links como “${vague[0]}” não dizem para onde levam. Prefira um texto como “Ver ingressos no Sympla”.`
    });
  }

  const lowContrast = new Set<string>();
  for (const match of html.matchAll(/<(\w+)\b[^>]*\bstyle="([^"]*)"[^>]*>/gi)) {
    const style = match[2];
    const color = /(?:^|;)\s*color:\s*([^;]+)/i.exec(style)?.[1];
    const background = /background-color:\s*([^;]+)/i.exec(style)?.[1];
    if (!color || !background) continue;
    const ratio = contrastRatio(color, background);
    if (ratio !== null && ratio < MIN_CONTRAST) lowContrast.add(`${color.trim()} sobre ${background.trim()}`);
  }
  for (const match of html.matchAll(/data-background-color="([^"]+)"/gi)) {
    const ratio = contrastRatio(PAGE_TEXT_COLOR, match[1]);
    if (ratio !== null && ratio < MIN_CONTRAST) lowContrast.add(`texto preto sobre ${match[1]}`);
  }
  if (lowContrast.size) {
    issues.push({
      id: "contrast",
      level: "aviso",
      message:
        "Há texto de difícil leitura por causa da cor de fundo. Use um fundo mais claro ou um texto mais escuro."
    });
  }

  if (text && !firstParagraphText(html)) {
    issues.push({
      id: "summary",
      level: "aviso",
      message:
        "A página não tem nenhum parágrafo de texto fora de caixas. O resumo mostrado ao compartilhar no WhatsApp e no Google ficará vazio."
    });
  }

  const placeholders = [...text.matchAll(/\[[^\]\n]{3,80}\]/g)].map((match) => match[0]);
  if (placeholders.length) {
    issues.push({
      id: "placeholders",
      level: "aviso",
      message: `Ainda há campos do modelo para preencher: ${placeholders.slice(0, 3).join(", ")}${placeholders.length > 3 ? "…" : ""}`
    });
  }

  if (input.people && input.slug?.startsWith("espetaculos/")) {
    const known = new Set(input.people.map(normalizeName));
    const missing = castNames(html).filter((name) => !known.has(normalizeName(name)));
    if (missing.length) {
      issues.push({
        id: "people",
        level: "aviso",
        message: `${missing.length === 1 ? "Este nome não está" : "Estes nomes não estão"} na lista de pessoas e ficará sem link: ${missing
          .slice(0, 5)
          .join(", ")}${missing.length > 5 ? "…" : ""}`,
        fix: "edit-people",
        names: missing
      });
    }
  }

  return issues;
}

/** Endereços de imagens da biblioteca usadas no documento. */
export function libraryImagesIn(html: string): string[] {
  const found = new Set<string>();
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    const src = attribute(match[0], "src");
    if (src && src.startsWith("/media/")) found.add(src);
  }
  return [...found];
}
