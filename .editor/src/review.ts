/**
 * Revisão antes de publicar: procura problemas comuns e os descreve em
 * linguagem simples. Função pura (sem DOM), por isso é testável no Node.
 */

export type ReviewIssue = {
  id: string;
  level: "erro" | "aviso";
  message: string;
  /** Ação oferecida ao usuário, quando houver. */
  fix?: "optimize-images" | "describe-images";
  /** Imagens envolvidas (endereços), quando a ação for sobre imagens. */
  images?: string[];
};

export type ReviewInput = {
  title: string;
  html: string;
  /** Endereços (slugs) das páginas existentes, para conferir links internos. */
  pageSlugs: string[];
  /** Tamanho em bytes de imagens da biblioteca, por endereço. */
  imageSizes?: Record<string, number>;
};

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
