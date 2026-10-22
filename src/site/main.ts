import "./style.css";

const app = document.querySelector<HTMLDivElement>("#app");

if (app) {
  app.innerHTML = `
    <header class="cabecalho">
      <h1>Anchieta Arte Cênica</h1>
      <nav aria-label="Navegação principal">
        <a href="/">Início</a>
        <a href="/institucional">Institucional</a>
        <a href="/espetaculos/2026/nome-do-espetaculo.html">
          Espetáculos
        </a>
      </nav>
    </header>

    <main>
      <h2>Anchieta Arte Cênica</h2>
      <p>Site em reconstrução.</p>
    </main>
  `;
}