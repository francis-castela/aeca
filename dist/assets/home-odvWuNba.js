(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))n(e);new MutationObserver(e=>{for(let t of e)if(t.type===`childList`)for(let e of t.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&n(e)}).observe(document,{childList:!0,subtree:!0});function t(e){let t={};return e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t}function n(e){if(e.ep)return;e.ep=!0;let n=t(e);fetch(e.href,n)}})();var e=document.querySelector(`#app`);e&&(e.innerHTML=`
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
  `);