
import "./style.css";
import { Editor, Node, mergeAttributes } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { CellSelection } from "@tiptap/pm/tables";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";


type Draft = {
  title: string;
  content: string;
};

const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  parseHTML() {
    return [{ tag: 'aside[data-callout="true"]' }];
  },

  renderHTML() {
    return [
      "aside",
      { "data-callout": "true", class: "editor-callout" },
      0
    ];
  }
});


const Infobox = Node.create({
  name: "infobox",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      alignment: {
        default: "right",
        parseHTML: (element) =>
          element.getAttribute("data-alignment") || "right",
        renderHTML: (attributes) => ({
          "data-alignment": attributes.alignment
        })
      }
    };
  },

  parseHTML() {
    return [{ tag: 'aside[data-infobox="true"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "aside",
      {
        ...HTMLAttributes,
        class: "editor-infobox",
        "data-infobox": "true",
        "data-alignment": HTMLAttributes["data-alignment"] || "right"
      },
      0
    ];
  }
});


const ColoredTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),

      headerBackground: {
        default: "#eee4da",
        parseHTML: (element) =>
          element.getAttribute("data-header-background") || "#eee4da",
        renderHTML: (attributes) => ({
          "data-header-background": attributes.headerBackground
        })
      },

      bodyBackground: {
        default: "#fffdf9",
        parseHTML: (element) =>
          element.getAttribute("data-body-background") || "#fffdf9",
        renderHTML: (attributes) => ({
          "data-body-background": attributes.bodyBackground
        })
      }
    };
  },



  renderHTML({ HTMLAttributes }) {
    return [
      "table",
      mergeAttributes(HTMLAttributes, {
        "data-header-background":
          HTMLAttributes["data-header-background"] || "#eee4da",
        "data-body-background":
          HTMLAttributes["data-body-background"] || "#fffdf9"
      }),
      ["tbody", 0]
    ];
  }
});

const ColoredTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),

      backgroundColor: {
        default: null,

        parseHTML: (element) =>
          element.getAttribute("data-background-color"),

        renderHTML: (attributes) => {
          if (!attributes.backgroundColor) {
            return {};
          }

          return {
            "data-background-color": attributes.backgroundColor,
            style: `background-color: ${attributes.backgroundColor}`
          };
        }
      }
    };
  }
});

const ColoredTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),

      backgroundColor: {
        default: null,

        parseHTML: (element) =>
          element.getAttribute("data-background-color"),

        renderHTML: (attributes) => {
          if (!attributes.backgroundColor) {
            return {};
          }

          return {
            "data-background-color": attributes.backgroundColor,
            style: `background-color: ${attributes.backgroundColor}`
          };
        }
      }
    };
  }
});

function getElement<T extends HTMLElement>(
  selector: string,
  type: { new(...args: any[]): T }
): T {
  const element = document.querySelector(selector);

  if (!(element instanceof type)) {
    throw new Error(`Elemento não encontrado ou inválido: ${selector}`);
  }

  return element;
}

const app = getElement("#editor-app", HTMLDivElement);

app.innerHTML = `
  <header class="editor-header">
    <div class="brand">
      <div class="brand-mark">A</div>
      <div class="brand-text">
        <h1>Anchieta Arte Cênica</h1>
        <p>Editor de conteúdo</p>
      </div>
    </div>

    <div class="document-meta">
      <input id="page-title" class="document-title"
        type="text" placeholder="Documento sem título"
        aria-label="Título da página" />
      <span id="save-status" class="status">Carregando...</span>
    </div>
  </header>

  <nav class="menu-bar" aria-label="Menu principal">
    <button type="button" data-menu="arquivo">Arquivo</button>
    <button type="button" data-menu="editar">Editar</button>
    <button type="button" data-menu="exibir">Exibir</button>
    <button type="button" data-menu="inserir">Inserir</button>
    <button type="button" data-menu="formatar">Formatar</button>
    <button type="button" data-menu="ferramentas">Ferramentas</button>
    <button type="button" data-menu="ajuda">Ajuda</button>
  </nav>

  <section class="toolbar" aria-label="Barra de ferramentas">
    <div class="toolbar-group">
      <button type="button" class="tool-button" data-action="undo" title="Desfazer">↶</button>
      <button type="button" class="tool-button" data-action="redo" title="Refazer">↷</button>
    </div>

    <span class="toolbar-divider"></span>

    <div class="toolbar-group">
      <select id="block-style" aria-label="Estilo do parágrafo">
        <option value="paragraph">Texto normal</option>
        <option value="h1">Título 1</option>
        <option value="h2">Título 2</option>
        <option value="h3">Título 3</option>
      </select>
    </div>

    <span class="toolbar-divider"></span>

    <div class="toolbar-group formatting-tools">
      <button type="button" class="tool-button" data-action="bold" title="Negrito"><strong>B</strong></button>
      <button type="button" class="tool-button italic-tool" data-action="italic" title="Itálico">I</button>
      <button type="button" class="tool-button underline-tool" data-action="strike" title="Tachado">S</button>
    </div>

    <span class="toolbar-divider"></span>

    <div class="toolbar-group">
      <button type="button" class="tool-button" data-action="bulletList" title="Lista com marcadores">☷</button>
      <button type="button" class="tool-button" data-action="orderedList" title="Lista numerada">1.</button>
      <button type="button" class="tool-button" data-action="blockquote" title="Citação">❞</button>
    </div>
  </section>

  <main class="editor-workspace">
    <div class="document-canvas">
      <article class="document" aria-label="Documento em edição">
        <div class="document-kicker">RASCUNHO · PÁGINAS</div>
        <div id="document-preview" class="document-content"></div>
        <div id="rich-editor" class="rich-editor" aria-label="Área de edição"></div>
        <p class="editor-hint">
          O conteúdo é salvo localmente no projeto. Nada é publicado automaticamente.
        </p>
      </article>
    </div>
  </main>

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

const titleInput = getElement("#page-title", HTMLInputElement);
const previewElement = getElement("#document-preview", HTMLElement);
const saveStatus = getElement("#save-status", HTMLElement);
const wordCount = getElement("#word-count", HTMLElement);
const documentElement = getElement(".document", HTMLElement);
const zoomValue = getElement("#zoom-value", HTMLElement);
const styleSelect = getElement("#block-style", HTMLSelectElement);

const infoboxToolbar = document.createElement("div");
infoboxToolbar.className = "infobox-toolbar";
infoboxToolbar.setAttribute("role", "toolbar");
infoboxToolbar.setAttribute("aria-label", "Ações da infobox");
infoboxToolbar.hidden = true;

infoboxToolbar.innerHTML = `
  <button type="button" data-infobox-action="image">Inserir imagem</button>
  <button type="button" data-infobox-action="left">Mover à esquerda</button>
  <button type="button" data-infobox-action="right">Mover à direita</button>
  <button type="button" data-infobox-action="remove">Remover infobox</button>
`;

document.querySelector(".editor-workspace")?.prepend(infoboxToolbar);

const tableToolbar = document.createElement("div");
tableToolbar.className = "table-toolbar";
tableToolbar.setAttribute("role", "toolbar");
tableToolbar.setAttribute("aria-label", "Ações da tabela");
tableToolbar.hidden = true;


tableToolbar.innerHTML = `
  <button type="button" data-table-action="add-row-before">
    Inserir linha acima
  </button>
  <button type="button" data-table-action="add-row-after">
    Inserir linha abaixo
  </button>
  <button type="button" data-table-action="add-column-before">
    Inserir coluna à esquerda
  </button>
  <button type="button" data-table-action="add-column-after">
    Inserir coluna à direita
  </button>
  <button type="button" data-table-action="delete-row">
    Excluir linha
  </button>
  <button type="button" data-table-action="delete-column">
    Excluir coluna
  </button>

  <div class="table-fill-menu">
  <button
    type="button"
    data-table-fill-toggle
    aria-label="Cor de preenchimento"
    title="Cor de preenchimento"
  >
    <span class="table-fill-icon">▰</span>
    <span>Preenchimento</span>
    <span>▾</span>
  </button>

  <div class="table-fill-palette" data-table-fill-palette hidden>
    <span class="table-fill-heading">Cores padrão</span>

    <button type="button" data-fill-clear class="table-fill-clear"><span class="table-fill-clear-swatch"></span>Sem cor</button>

    <div class="table-fill-colors">
      <button type="button" data-fill-color="#5F1C25" style="--swatch:#5F1C25" aria-label="Vinho"></button>
      <button type="button" data-fill-color="#7B3039" style="--swatch:#7B3039" aria-label="Vinho claro"></button>
      <button type="button" data-fill-color="#A65D63" style="--swatch:#A65D63" aria-label="Rosé escuro"></button>
      <button type="button" data-fill-color="#D8B8B8" style="--swatch:#D8B8B8" aria-label="Rosé"></button>
      <button type="button" data-fill-color="#F2E3E1" style="--swatch:#F2E3E1" aria-label="Rosé suave"></button>

      <button type="button" data-fill-color="#FFFFFF" style="--swatch:#FFFFFF" aria-label="Branco"></button>
      <button type="button" data-fill-color="#FDF8F3" style="--swatch:#FDF8F3" aria-label="Fundo do site"></button>
      <button type="button" data-fill-color="#EEE4DA" style="--swatch:#EEE4DA" aria-label="Areia"></button>
      <button type="button" data-fill-color="#D9CEC5" style="--swatch:#D9CEC5" aria-label="Bege"></button>
      <button type="button" data-fill-color="#7C6C64" style="--swatch:#7C6C64" aria-label="Taupe"></button>

      <button type="button" data-fill-color="#E2EBDD" style="--swatch:#E2EBDD" aria-label="Verde suave"></button>
      <button type="button" data-fill-color="#DDE8EF" style="--swatch:#DDE8EF" aria-label="Azul suave"></button>
      <button type="button" data-fill-color="#F4E5C8" style="--swatch:#F4E5C8" aria-label="Amarelo suave"></button>
      <button type="button" data-fill-color="#EADCF0" style="--swatch:#EADCF0" aria-label="Lilás suave"></button>
      <button type="button" data-fill-color="#F3DCD2" style="--swatch:#F3DCD2" aria-label="Pêssego"></button>
    </div>

    <label class="table-fill-custom">
      Cor personalizada
      <input type="color" data-fill-custom value="#5F1C25" />
    </label>
  </div>
</div>

  <button type="button" data-table-action="delete-table">
    Excluir tabela
  </button>
`;


document.querySelector(".editor-workspace")?.prepend(tableToolbar);


let saveSequence = 0;
let zoom = 100;
let editor: Editor;
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function updateWordCount(): void {
  const text = `${titleInput.value} ${editor.getText()}`.trim();
  const count = text ? text.split(/\s+/).filter(Boolean).length : 0;
  wordCount.textContent = `${count} ${count === 1 ? "palavra" : "palavras"}`;
}

function updatePreview(): void {
  updateWordCount();
}

async function saveDraft(): Promise<void> {
  const sequence = ++saveSequence;

  const draft: Draft = {
    title: titleInput.value,
    content: editor.getHTML()
  };

  try {
    const response = await fetch("/api/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft)
    });

    if (!response.ok) {
      throw new Error(`Falha ao salvar: HTTP ${response.status}`);
    }

    if (sequence === saveSequence) {
      saveStatus.textContent = "Salvo localmente";
    }
  } catch (error) {
    console.error("Falha ao salvar o rascunho:", error);

    if (sequence === saveSequence) {
      saveStatus.textContent = "Erro ao salvar";
    }
  }
}

function scheduleSave(): void {
  updatePreview();
  saveStatus.textContent = "Salvando...";

  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    void saveDraft();
  }, 400);
}

function updateZoom(): void {
  documentElement.style.zoom = `${zoom}%`;
  zoomValue.textContent = `${zoom}%`;
}


let activeInfoboxPosition: number | null = null;


function updateInfoboxToolbar(): void {
  activeInfoboxPosition = null;

  const { selection } = editor.state;

  if (
    selection instanceof NodeSelection &&
    selection.node.type.name === "infobox"
  ) {
    activeInfoboxPosition = selection.from;
  } else {
    const { $from } = selection;

    for (let depth = $from.depth; depth > 0; depth--) {
      const node = $from.node(depth);

      if (node.type.name === "infobox") {
        activeInfoboxPosition = $from.before(depth);
        break;
      }
    }
  }

  infoboxToolbar.hidden = activeInfoboxPosition === null;
}

function updateTableToolbar(): void {
  const { selection } = editor.state;
  const { $from } = selection;

  let insideTable = false;

  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name === "table") {
      insideTable = true;
      break;
    }
  }

  tableToolbar.hidden = !insideTable;
}

function debugInfobox(): void {
  console.log(
    "Infoboxes no editor:",
    editor.view.dom.querySelectorAll('[data-infobox="true"]').length
  );

  console.log(
    "Elementos com classe editor-infobox:",
    editor.view.dom.querySelectorAll(".editor-infobox").length
  );

  console.log(
    "HTML do documento:",
    editor.getHTML()
  );
}


function updateToolbar(): void {
  const actions = [
    "bold",
    "italic",
    "strike",
    "bulletList",
    "orderedList",
    "blockquote"
  ];

  for (const action of actions) {
    const button = document.querySelector<HTMLButtonElement>(
      `[data-action="${action}"]`
    );

    if (button) {
      button.classList.toggle(
        "is-active",
        editor.isActive(
          action === "bulletList" ? "bulletList" :
            action === "orderedList" ? "orderedList" :
              action === "blockquote" ? "blockquote" : action
        )
      );
    }
  }

  const heading = editor.getAttributes("heading").level;
  styleSelect.value = editor.isActive("heading", { level: 1 })
    ? "h1"
    : editor.isActive("heading", { level: 2 })
      ? "h2"
      : editor.isActive("heading", { level: 3 })
        ? "h3"
        : "paragraph";
}


editor = new Editor({
  element: getElement("#rich-editor", HTMLDivElement),
  extensions: [
    StarterKit,
    Image.configure({
      inline: false,
      allowBase64: false
    }),
    ColoredTable.configure({ resizable: true }),
    TableRow,
    ColoredTableHeader,
    ColoredTableCell,
    Callout,
    Infobox
  ],
  content: "<p>Comece a escrever o conteúdo da página...</p>",
  onUpdate: () => {
    scheduleSave();
    updateToolbar();
    updateInfoboxToolbar();
    updateTableToolbar();
  },
  onSelectionUpdate: () => {
    updateToolbar();
    updateInfoboxToolbar();
    updateTableToolbar();
  },
  editorProps: {
    attributes: {
      class: "tiptap-content",
      spellcheck: "true"
    },
    handleClickOn(view, position, node, nodePosition, event, direct) {
      if (!direct || node.type.name !== "infobox") {
        return false;
      }

      const target = event.target;

      if (!(target instanceof HTMLElement)) {
        return false;
      }

      const infobox = target.closest(".editor-infobox");

      if (!infobox || target.closest("h3, p, img")) {
        return false;
      }

      view.dispatch(
        view.state.tr.setSelection(
          NodeSelection.create(view.state.doc, nodePosition)
        )
      );

      updateInfoboxToolbar();
      return true;
    }
  }
});

function applyBlockStyle(value: string): void {
  if (value === "paragraph") {
    editor.chain().focus().setParagraph().run();
  } else {
    const level = Number(value.slice(1)) as 1 | 2 | 3;
    editor.chain().focus().toggleHeading({ level }).run();
  }
}

document.querySelectorAll<HTMLButtonElement>("[data-action]").forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.dataset.action;

    switch (action) {
      case "undo":
        editor.chain().focus().undo().run();
        break;
      case "redo":
        editor.chain().focus().redo().run();
        break;
      case "bold":
        editor.chain().focus().toggleBold().run();
        break;
      case "italic":
        editor.chain().focus().toggleItalic().run();
        break;
      case "strike":
        editor.chain().focus().toggleStrike().run();
        break;
      case "bulletList":
        editor.chain().focus().toggleBulletList().run();
        break;
      case "orderedList":
        editor.chain().focus().toggleOrderedList().run();
        break;
      case "blockquote":
        editor.chain().focus().toggleBlockquote().run();
        break;
    }

    updateToolbar();
  });
});


infoboxToolbar.querySelectorAll<HTMLButtonElement>(
  "[data-infobox-action]"
).forEach((button) => {
  button.addEventListener("click", () => {
    if (activeInfoboxPosition === null) return;

    const position = activeInfoboxPosition;
    const action = button.dataset.infoboxAction;
    const node = editor.state.doc.nodeAt(position);

    if (!node || node.type.name !== "infobox") return;

    if (action === "remove") {
      editor.chain()
        .focus()
        .command(({ tr, dispatch }) => {
          if (dispatch) {
            tr.delete(position, position + node.nodeSize);
          }
          return true;
        })
        .run();

      infoboxToolbar.hidden = true;
      return;
    }

    if (action === "left" || action === "right") {
      editor.chain()
        .focus()
        .command(({ tr, dispatch }) => {
          if (dispatch) {
            tr.setNodeMarkup(position, undefined, {
              ...node.attrs,
              alignment: action
            });
          }
          return true;
        })
        .run();
    }

    if (action === "image") {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/jpeg,image/png,image/webp,image/gif";

      input.addEventListener("change", async () => {
        const file = input.files?.[0];
        if (!file) return;

        if (file.size > 8 * 1024 * 1024) {
          window.alert("A imagem deve ter no máximo 8 MB.");
          return;
        }

        if (![
          "image/jpeg",
          "image/png",
          "image/webp",
          "image/gif"
        ].includes(file.type)) {
          window.alert("Selecione uma imagem JPG, PNG, WebP ou GIF.");
          return;
        }

        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();

            reader.onload = () => {
              if (typeof reader.result !== "string") {
                reject(new Error("Não foi possível ler a imagem."));
                return;
              }

              resolve(reader.result.split(",")[1] ?? "");
            };

            reader.onerror = () => reject(new Error("Erro ao ler a imagem."));
            reader.readAsDataURL(file);
          });

          const response = await fetch("/api/media", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: file.type, data: base64 })
          });

          const result = await response.json();

          if (!response.ok || typeof result.url !== "string") {
            throw new Error(result.error || "Falha ao enviar a imagem.");
          }

          const currentNode = editor.state.doc.nodeAt(position);

          if (!currentNode || currentNode.type.name !== "infobox") return;

          editor.chain()
            .focus()
            .insertContentAt(position + 1, {
              type: "image",
              attrs: { src: result.url, alt: file.name }
            })
            .run();
        } catch (error) {
          window.alert(
            error instanceof Error
              ? error.message
              : "Não foi possível inserir a imagem."
          );
        }
      });

      input.click();
    }
  });
});


tableToolbar.querySelectorAll<HTMLButtonElement>(
  "[data-table-action]"
).forEach((button) => {
  button.addEventListener("mousedown", (event) => {
    // Impede que o clique retire o foco da célula selecionada.
    event.preventDefault();
  });

  button.addEventListener("click", () => {
    const action = button.dataset.tableAction;

    switch (action) {
      case "add-row-before":
        editor.chain().focus().addRowBefore().run();
        break;

      case "add-row-after":
        editor.chain().focus().addRowAfter().run();
        break;

      case "add-column-before":
        editor.chain().focus().addColumnBefore().run();
        break;

      case "add-column-after":
        editor.chain().focus().addColumnAfter().run();
        break;

      case "delete-row":
        editor.chain().focus().deleteRow().run();
        break;

      case "delete-column":
        editor.chain().focus().deleteColumn().run();
        break;

      case "delete-table":
        editor.chain().focus().deleteTable().run();
        tableToolbar.hidden = true;
        break;
    }

    updateTableToolbar();
  });
});



const fillToggle = tableToolbar.querySelector<HTMLButtonElement>(
  "[data-table-fill-toggle]"
);

const fillPalette = tableToolbar.querySelector<HTMLDivElement>(
  "[data-table-fill-palette]"
);

const customColorInput = tableToolbar.querySelector<HTMLInputElement>(
  "[data-fill-custom]"
);

function applyCellBackground(color: string | null): void {
  const { state, view } = editor;
  const { selection } = state;
  const cells: Array<{ pos: number }> = [];

  if (selection instanceof CellSelection) {
    selection.forEachCell((node, pos) => {
      cells.push({ pos });
    });
  } else {
    const { $from } = selection;

    for (let depth = $from.depth; depth > 0; depth--) {
      const node = $from.node(depth);

      if (
        node.type.name === "tableCell" ||
        node.type.name === "tableHeader"
      ) {
        cells.push({
          pos: $from.before(depth)
        });
        break;
      }
    }
  }

  if (cells.length === 0) return;

  let transaction = state.tr;

  for (const cell of cells) {
    const currentNode = transaction.doc.nodeAt(cell.pos);

    if (
      !currentNode ||
      (currentNode.type.name !== "tableCell" &&
        currentNode.type.name !== "tableHeader")
    ) {
      continue;
    }

    transaction = transaction.setNodeMarkup(
      cell.pos,
      undefined,
      {
        ...currentNode.attrs,
        backgroundColor: color
      }
    );
  }

  if (transaction.docChanged) {
    view.dispatch(transaction);
  }
}

fillToggle?.addEventListener("mousedown", (event) => {
  event.preventDefault();
});

fillToggle?.addEventListener("click", () => {
  if (!fillPalette) return;
  fillPalette.hidden = !fillPalette.hidden;
});

tableToolbar.querySelectorAll<HTMLButtonElement>(
  "[data-fill-color]"
).forEach((button) => {
  button.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });

  button.addEventListener("click", () => {
    const color = button.dataset.fillColor;

    if (!color) return;

    applyCellBackground(color);

    if (fillPalette) fillPalette.hidden = true;
  });
});

customColorInput?.addEventListener("change", () => {
  applyCellBackground(customColorInput.value);

  if (fillPalette) fillPalette.hidden = true;
});

const clearFillButton =
  tableToolbar.querySelector<HTMLButtonElement>(
    "[data-fill-clear]"
  );

clearFillButton?.addEventListener("mousedown", (event) => {
  event.preventDefault();
});

clearFillButton?.addEventListener("click", () => {
  applyCellBackground(null);

  if (fillPalette) {
    fillPalette.hidden = true;
  }
});



styleSelect.addEventListener("change", () => {
  applyBlockStyle(styleSelect.value);
});

titleInput.addEventListener("input", scheduleSave);

getElement("#zoom-out", HTMLButtonElement).addEventListener("click", () => {
  zoom = Math.max(60, zoom - 10);
  updateZoom();
});

getElement("#zoom-in", HTMLButtonElement).addEventListener("click", () => {
  zoom = Math.min(150, zoom + 10);
  updateZoom();
});

getElement("#zoom-reset", HTMLButtonElement).addEventListener("click", () => {
  zoom = 100;
  updateZoom();
});


const insertMenu = document.createElement("div");
insertMenu.id = "insert-menu";
insertMenu.className = "insert-menu";
insertMenu.hidden = true;

insertMenu.innerHTML = `
  <button type="button" data-insert="image">Imagem</button>
  <button type="button" data-insert="table">Tabela</button>
  <button type="button" data-insert="blockquote">Citação</button>
  <button type="button" data-insert="separator">Separador</button>
  <button type="button" data-insert="callout">Bloco de destaque</button>
  <button type="button" data-insert="infobox">Infobox</button>
`;

document.querySelector(".menu-bar")?.after(insertMenu);

document.querySelectorAll<HTMLButtonElement>(".menu-bar button").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.menu === "inserir") {
      insertMenu.hidden = !insertMenu.hidden;
      return;
    }

    insertMenu.hidden = true;
    saveStatus.textContent =
      `O menu ${button.textContent} será implementado nas próximas etapas`;
  });
});

insertMenu.querySelectorAll<HTMLButtonElement>("[data-insert]").forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.dataset.insert;

    switch (action) {
      case "image": {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/jpeg,image/png,image/webp,image/gif";

        input.addEventListener("change", async () => {
          const file = input.files?.[0];

          if (!file) return;

          if (file.size > 8 * 1024 * 1024) {
            window.alert("A imagem deve ter no máximo 8 MB.");
            return;
          }

          const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif"
          ];

          if (!allowedTypes.includes(file.type)) {
            window.alert("Selecione uma imagem JPG, PNG, WebP ou GIF.");
            return;
          }

          try {
            saveStatus.textContent = "Enviando imagem...";

            const base64 = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();

              reader.onload = () => {
                const result = reader.result;

                if (typeof result !== "string") {
                  reject(new Error("Não foi possível ler a imagem."));
                  return;
                }

                resolve(result.split(",")[1] ?? "");
              };

              reader.onerror = () => {
                reject(new Error("Erro ao ler o arquivo."));
              };

              reader.readAsDataURL(file);
            });

            const response = await fetch("/api/media", {
              method: "POST",
              headers: {
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                type: file.type,
                data: base64
              })
            });

            const result = await response.json();

            if (!response.ok || typeof result.url !== "string") {
              throw new Error(result.error || "Falha ao enviar a imagem.");
            }

            editor
              .chain()
              .focus()
              .setImage({ src: result.url, alt: file.name })
              .run();

            updatePreview();
            updateToolbar();
          } catch (error) {
            console.error("Erro ao inserir imagem:", error);

            window.alert(
              error instanceof Error
                ? error.message
                : "Não foi possível inserir a imagem."
            );
          }
        });

        input.click();
        break;
      }


      case "table":
        editor.chain().focus().insertTable({
          rows: 3,
          cols: 3,
          withHeaderRow: false
        }).run();
        break;

      case "blockquote":
        editor.chain().focus().toggleBlockquote().run();
        break;

      case "separator":
        editor.chain().focus().setHorizontalRule().run();
        break;

      case "callout":
        editor.chain().focus().insertContent({
          type: "callout",
          content: [{ type: "paragraph" }]
        }).run();
        break;

      case "infobox":
        editor.chain().focus().insertContent({
          type: "infobox",
          content: [
            {
              type: "heading",
              attrs: { level: 3 },
              content: [{ type: "text", text: "Título da informação" }]
            },
            {
              type: "paragraph",
              content: [{ type: "text", text: "Escreva aqui as informações." }]
            }
          ]
        }).run();
        break;

    }

    insertMenu.hidden = true;
    editor.commands.focus();
    updatePreview();
    updateToolbar();
  });
});


async function loadDraft(): Promise<void> {
  saveStatus.textContent = "Carregando...";

  try {
    const response = await fetch("/api/draft", { cache: "no-store" });

    if (!response.ok) {
      throw new Error(`Falha ao carregar: HTTP ${response.status}`);
    }

    const draft: unknown = await response.json();

    if (
      typeof draft !== "object" ||
      draft === null ||
      !("title" in draft) ||
      !("content" in draft) ||
      typeof draft.title !== "string" ||
      typeof draft.content !== "string"
    ) {
      throw new Error("Formato de arquivo inválido.");
    }

    titleInput.value = draft.title;

    // Compatibilidade com rascunhos antigos em texto simples.
    const content = draft.content.trim();
    if (content.startsWith("<") && content.includes(">")) {
      editor.commands.setContent(content);
    } else if (content) {
      editor.commands.setContent(
        content
          .split("\n")
          .map((line) => `<p>${line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") || "<br>"}</p>`)
          .join("")
      );
    } else {
      editor.commands.setContent("<p></p>");
    }

    saveStatus.textContent = "Arquivo carregado";
  } catch (error) {
    console.error("Falha ao carregar o arquivo:", error);
    saveStatus.textContent = "Erro ao carregar";
  }

  updatePreview();
  updateToolbar();
}

void loadDraft();
