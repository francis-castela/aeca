export const EDITOR_TEMPLATE = `
  <header class="editor-header">
    <div class="brand">
      <div class="brand-mark">A</div>
      <div class="brand-text">
        <h1>Anchieta Arte Cênica</h1>
        <p>Editor de conteúdo</p>
      </div>
    </div>
    <div class="document-meta">
      <span id="save-status" class="status">Carregando...</span>
    </div>
  </header>
  <nav class="menu-bar" aria-label="Menu do documento">
    <div class="file-menu">
      <button type="button" id="file-menu-button" aria-expanded="false"
        aria-controls="file-menu-panel">Arquivo</button>
      <div id="file-menu-panel" class="file-menu-panel" hidden>
        <button type="button" id="page-new">Novo documento</button>
        <button type="button" id="page-new-show">Novo espetáculo (modelo)</button>
        <button type="button" id="page-open">Abrir páginas existentes</button>
        <button type="button" id="page-publish">Publicar página</button>
        <button type="button" id="people-list">Lista de pessoas…</button>
        <button type="button" id="page-delete" class="file-menu-danger">Excluir página</button>
      </div>
    </div>
    <span id="document-location" class="document-location"></span>
    <button type="button" id="page-publish-quick" class="page-button page-button-primary"
      title="Publicar página (Ctrl+S)">Publicar</button>
    <div class="mode-switch" role="group" aria-label="Modo de visualização">
      <button type="button" id="mode-edit" aria-pressed="true">Editar</button>
      <button type="button" id="mode-preview" aria-pressed="false">Prévia do site</button>
    </div>
  </nav>
  <div class="visually-hidden" aria-hidden="true">
    <input id="page-published" type="checkbox" tabindex="-1" />
  </div>
  <div id="page-notice" class="inline-notice inline-notice-error" role="alert" hidden>
    <span id="page-notice-text"></span>
    <button type="button" id="page-notice-close" class="page-button" aria-label="Fechar aviso">Fechar</button>
  </div>
  <section class="toolbar" aria-label="Barra de ferramentas">
    <div class="toolbar-group">
      <button type="button" class="tool-button"       data-action="undo" title="Desfazer (Ctrl+Z)">↶</button>
            <button type="button" class="tool-button" data-action="redo" title="Refazer (Ctrl+Y)">↷</button>
    </div>
    <span class="toolbar-divider"></span>
    <div class="toolbar-group">
      <select id="block-style" aria-label="Estilo do parágrafo">
        <option value="paragraph">Texto normal</option>
        <option value="h2">Título 1</option>
        <option value="h3">Título 2</option>
        <option value="h4">Título 3</option>
      </select>
      <select id="font-size" aria-label="Tamanho da letra" title="Tamanho da letra">
    <option value="8">8 · mínimo</option>
    <option value="10">10 · pequeno</option>
    <option value="12" selected>12 · normal</option>
    <option value="14">14 · médio</option>
    <option value="16">16 · grande</option>
    <option value="18">18 · enorme</option>
  </select>
</div>
<span class="toolbar-divider"></span>
<div class="toolbar-group">
  <button
    type="button"
    class="insert-menu-button"
    id="insert-menu-button"
    aria-expanded="false"
    aria-haspopup="true"
  >
    Inserir
  </button>
</div>
<span class="toolbar-divider"></span>
<div class="toolbar-group formatting-tools">
      <button type="button" class="tool-button" data-action="bold"       title="Negrito (Ctrl+B)"><strong>B</strong></button>
            <button type="button" class="tool-button italic-tool" data-action="italic" title="Itálico (Ctrl+I)">I</button>
            <button type="button" class="tool-button" data-action="underline" title="Sublinhado (Ctrl+U)"><u>U</u></button>
      <button type="button" class="tool-button" data-action="strike" title="Tachado"><s>S</s></button>
      <button type="button" class="tool-button" data-action="link" title="Inserir ou editar link" aria-label="Inserir ou editar link">
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M10 13a5 5 0 0 0 7.07 0l3-3A5 5 0 0 0 13 2.93l-1.72 1.72M14 11a5 5 0 0 0-7.07 0l-3 3A5 5 0 0 0 11 21.07l1.72-1.72"/>
  </svg>
</button>
      <button type="button" class="tool-button" data-action="clearFormat" title="Limpar formatação (remove negrito, itálico, links e cores do trecho selecionado)" aria-label="Limpar formatação"><span class="clear-format-icon">T<sub>x</sub></span></button>
      <button type="button" class="tool-button" id="toggle-formatting-marks" title="Mostrar ou ocultar caracteres não imprimíveis" aria-label="Mostrar caracteres não imprimíveis" aria-pressed="false">¶</button>
</div>
    <span class="toolbar-divider"></span>
    <div class="toolbar-group">
      <button type="button" class="tool-button list-icon" data-action="bulletList" title="Lista com marcadores">
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="4" cy="6" r="1.5" fill="currentColor"/>
    <circle cx="4" cy="12" r="1.5" fill="currentColor"/>
    <circle cx="4" cy="18" r="1.5" fill="currentColor"/>
    <path d="M9 6h12M9 12h12M9 18h12"/>
  </svg>
</button>
<button type="button" class="tool-button list-icon" data-action="orderedList" title="Lista numerada">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 5h1v3M4 8h2M4 11.5h2l-2 2h2"/>
    <path d="M10 6h10M10 12h10M10 18h10"/>
  </svg>
</button>
      <button type="button" class="tool-button" data-action="blockquote" title="Citação">❞</button>
      <button type="button" class="tool-button align-icon" data-action="alignLeft" title="Alinhar à esquerda">
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 6h7M3 10h18M3 14h7M3 18h18" />
  </svg>
</button>
<button type="button" class="tool-button align-icon" data-action="alignCenter" title="Centralizar">
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 6h8M3 10h18M8 14h8M3 18h18" />
  </svg>
</button>
<button type="button" class="tool-button align-icon" data-action="alignRight" title="Alinhar à direita">
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M14 6h7M3 10h18M14 14h7M3 18h18" />
  </svg>
</button>
<button type="button" class="tool-button align-icon" data-action="alignJustify" title="Justificar">
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 6h18M3 10h18M3 14h18M3 18h18" />
  </svg>
</button>
    </div>
  </section>
  <main class="editor-workspace">
    <div class="document-canvas">
      <article class="document" aria-label="Documento em edição">
        <div id="document-kicker" class="document-kicker">PÁGINA NOVA</div>
        <input id="page-title" class="document-title-field" type="text"
          placeholder="Título da página" aria-label="Título da página" />
        <div id="rich-editor" class="rich-editor" aria-label="Área de edição"></div>
        <p class="editor-hint">
          Seu trabalho só vai para o site quando você usar Arquivo → Publicar página (Ctrl+S).
        </p>
      </article>
    </div>
  </main>
  <section id="page-preview" class="page-preview" aria-label="Prévia do site público" hidden>
    <p id="preview-note" class="preview-note"></p>
    <iframe id="preview-frame" class="preview-frame" title="Prévia da página como será publicada"
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"></iframe>
  </section>
  <footer class="editor-statusbar">
    <div class="statusbar-left">
      <span>Editor A.E.C.A.</span>
      <span class="statusbar-separator">·</span>
      <span id="word-count">0 palavras</span>
    </div>
    <div class="zoom-controls">
      <button type="button" id="zoom-out" aria-label="Diminuir zoom">−</button>
      <span id="zoom-value">100%</span>
      <button type="button" id="zoom-in" aria-label="Aumentar zoom">+</button>
      <button type="button" id="zoom-reset">Ajustar</button>
    </div>
  </footer>
`;
