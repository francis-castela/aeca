/**
 * Cabeçalho e rodapé do site: iguais em todas as páginas e fora do alcance do
 * editor. Para mudar um texto ou link, edite somente este arquivo.
 */

const MAIN_LINKS = [
  { href: "/", label: "Home" },
  { href: "/quem-somos", label: "Quem somos" },
  { href: "/espetaculos/", label: "Espetáculos" },
  { href: "https://www.instagram.com/direct/t/119143752809428", label: "Contato" }
];

const FOOTER_LINKS = [
  { href: "/", label: "Início" },
  { href: "/quem-somos", label: "Quem somos" },
  { href: "/espetaculos/", label: "Espetáculos" },
  { href: "/cbt", label: "CBT" },
  { href: "/politica-de-privacidade", label: "Política de privacidade" },
  { href: "https://www.instagram.com/direct/t/119143752809428", label: "Contato" }
];

const COPYRIGHT = "Copyright © 2026 Anchieta Arte Cênica. Todos os direitos reservados.";
const CNPJ = "CNPJ: 06.128.106/0001-51";

function link(item: { href: string; label: string }): string {
  const external = /^https?:/i.test(item.href);
  const extra = external ? ' target="_blank" rel="noopener noreferrer"' : "";
  return `<a href="${item.href}"${extra}>${item.label}</a>`;
}

export const SITE_HEAD_LINKS = `<link rel="icon" href="/logos/favicon.webp" type="image/webp" />`;

export const SITE_HEADER = `<header class="cabecalho">
      <a class="pular-conteudo" href="#conteudo-principal">Pular para o conteúdo principal</a>
      <div class="cabecalho-marca">
        <a href="/" aria-label="Início — Logotipo Anchieta"><img src="/logos/logo-anchieta-header.webp" class="cabecalho-logo" /></a>
        <div class="cabecalho-titulos">
          <a class="cabecalho-nome" href="/">ANCHIETA ARTE CÊNICA</a>
          <a class="cabecalho-sub" href="/">ALUNOS DO EXERCÍCIO CÊNICO ANCHIETA – A.E.C.A</a>
        </div>
        <a href="/" aria-label="Início — Logotipo A.E.C.A"><img src="/logos/logo-aeca-header.webp" class="cabecalho-logo" /></a>
      </div>
      <nav class="menu" aria-label="Navegação principal">
        <button class="menu-botao" type="button" aria-label="Abrir menu" aria-expanded="false" aria-controls="menu-links">☰</button>
        <ul class="menu-links" id="menu-links">
          ${MAIN_LINKS.map((item) => `<li>${link(item)}</li>`).join("\n          ")}
        </ul>
      </nav>
    </header>`;

export const SITE_FOOTER = `<footer class="rodape">
      <p class="rodape-direitos">${COPYRIGHT}</p>
      <p class="rodape-cnpj">${CNPJ}</p>
      <nav class="rodape-links" aria-label="Links do rodapé">
        ${FOOTER_LINKS.map(link).join("\n        ")}
      </nav>
    </footer>`;

export const SITE_MENU_SCRIPT = `<script>
(function () {
  var button = document.querySelector(".menu-botao");
  var list = document.getElementById("menu-links");
  if (!button || !list) return;
  button.addEventListener("click", function () {
    var open = list.classList.toggle("aberto");
    button.setAttribute("aria-expanded", open ? "true" : "false");
    button.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
  });
})();
</script>`;
