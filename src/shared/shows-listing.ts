/**
 * Listagem automática de /espetaculos/index.html.
 *
 * Cada página publicada em espetaculos/AAAA/nome vira um espetáculo daquele
 * ano: título da página = título, primeiro parágrafo = resumo e primeira
 * imagem da infobox = cartaz. Tudo é calculado na hora do build, sem JS
 * para montar a lista; o script só filtra a busca.
 */

export const SHOWS_INDEX_SLUG = "espetaculos/index";
const SHOW_SLUG = /^espetaculos\/(\d{4})\/([^/]+)$/;

type ShowSource = { slug: string; title: string; content: string; published: boolean };

export type Show = {
  slug: string;
  year: string;
  title: string;
  summary: string;
  poster: string | null;
  posterAlt: string;
  search: string;
};

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " "
};

function decode(value: string): string {
  return value.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (match, dec, hex, name) => {
    if (dec || hex) {
      const code = dec ? parseInt(dec, 10) : parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[String(name).toLowerCase()] ?? match;
  });
}

function escape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function plainText(html: string): string {
  return decode(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

export function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function isShowSlug(slug: string): boolean {
  return SHOW_SLUG.test(slug);
}

/** Primeiro parágrafo com texto, ignorando o que está dentro de infoboxes. */
export function firstParagraphText(content: string): string {
  const body = content.replace(/<aside\b[^>]*data-infobox[^>]*>[\s\S]*?<\/aside>/gi, "");
  for (const paragraph of body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const text = plainText(paragraph[1]);
    if (text) return text;
  }
  return "";
}

export function showFromPage(page: ShowSource): Show | null {
  const match = SHOW_SLUG.exec(page.slug);
  if (!match || !page.published) return null;
  const infobox = /<aside\b[^>]*data-infobox[^>]*>[\s\S]*?<\/aside>/i.exec(page.content)?.[0] ?? "";
  const summary = firstParagraphText(page.content);
  const image = /<img\b[^>]*>/i.exec(infobox)?.[0] ?? "";
  const source = /\bsrc=["']([^"']+)["']/i.exec(image)?.[1];
  const title = page.title.trim() || match[2];
  const people = [...page.content.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)]
    .map((cell) => plainText(cell[1]))
    .join(" ");
  return {
    slug: page.slug,
    year: match[1],
    title,
    summary,
    poster: source ? decode(source) : null,
    posterAlt: decode(/\balt=["']([^"']*)["']/i.exec(image)?.[1] ?? "") || `Cartaz de ${title}`,
    search: normalizeSearch(`${title} ${summary} ${people}`)
  };
}

export function collectShows(pages: ShowSource[]): Show[] {
  return pages
    .map(showFromPage)
    .filter((show): show is Show => show !== null)
    .sort(
      (a, b) =>
        b.year.localeCompare(a.year) || a.title.localeCompare(b.title, "pt-BR")
    );
}

function renderShow(show: Show): string {
  const poster = show.poster
    ? `<img class="cartaz-img" src="${escape(show.poster)}" alt="${escape(show.posterAlt)}" loading="lazy" decoding="async">`
    : `<span class="cartaz-img cartaz-sem-imagem" aria-hidden="true">Sem cartaz</span>`;
  const summary = show.summary
    ? `<span class="cartaz-resumo">${escape(show.summary)}</span>`
    : "";
  return `<li class="cartaz-row" data-busca="${escape(show.search)}"><a href="/${escape(show.slug)}.html">${poster}<span class="cartaz-info"><span class="cartaz-link">${escape(show.title)}</span>${summary}</span></a></li>`;
}

export const SHOWS_SCRIPT = `<script>
(function () {
  var input = document.getElementById("acervo-busca");
  var status = document.getElementById("acervo-status");
  if (!input || !status) return;
  var sections = Array.prototype.slice.call(document.querySelectorAll(".acervo-ano"));
  function normalize(value) {
    return (value || "").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").replace(/[^\\p{L}\\p{N}]+/gu, " ").trim();
  }
  function filter() {
    var query = normalize(input.value);
    var total = 0;
    sections.forEach(function (section) {
      var visible = 0;
      Array.prototype.forEach.call(section.querySelectorAll(".cartaz-row"), function (row) {
        var show = !query || (row.getAttribute("data-busca") || "").indexOf(query) !== -1;
        row.hidden = !show;
        if (show) visible++;
      });
      section.hidden = visible === 0;
      total += visible;
    });
    status.textContent = !query ? "Mostrando todo o acervo."
      : total === 0 ? "Nenhum espetáculo encontrado para esta busca."
      : total + (total === 1 ? " espetáculo encontrado." : " espetáculos encontrados.");
  }
  input.addEventListener("input", filter);
  filter();
})();
</script>`;

/** Bloco HTML (busca + lista por ano) que vai depois do texto da página. */
export function renderShowsListing(pages: ShowSource[], preview = false): string {
  const search = `<div class="acervo-filtros" role="search" aria-label="Buscar espetáculos no acervo">
          <label for="acervo-busca" class="acervo-filtros-label">Buscar no acervo</label>
          <input id="acervo-busca" class="acervo-filtros-input" type="search" placeholder="Espetáculo, ator ou atriz…" autocomplete="off" spellcheck="false">
          <p id="acervo-status" class="acervo-filtros-status" aria-live="polite">Mostrando todo o acervo.</p>
        </div>`;
  if (preview) {
    return `<section class="acervo">
        ${search}
        <p class="acervo-aviso">A lista de espetáculos é montada automaticamente quando o site é publicado, a partir das páginas da pasta espetaculos/AAAA.</p>
      </section>`;
  }
  const shows = collectShows(pages);
  if (shows.length === 0) {
    return `<section class="acervo">
        <p class="acervo-aviso">Nenhum espetáculo publicado ainda.</p>
      </section>`;
  }
  const years = [...new Set(shows.map((show) => show.year))];
  const groups = years
    .map(
      (year) => `<section class="acervo-ano" aria-labelledby="ano-${year}">
          <h2 id="ano-${year}">${year}</h2>
          <ul class="acervo-lista">
            ${shows.filter((show) => show.year === year).map(renderShow).join("\n            ")}
          </ul>
        </section>`
    )
    .join("\n        ");
  return `<section class="acervo">
        ${search}
        ${groups}
      </section>`;
}
