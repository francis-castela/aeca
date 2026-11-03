import "./style.css";
import { Editor, Extension, Node, mergeAttributes } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { CellSelection, TableMap } from "@tiptap/pm/tables";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Image from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import Link from "@tiptap/extension-link";
import siteCss from "../site/style.css?inline";
import {
  HOME_SLUG,
  isValidSlug,
  pageHref,
  renderPageDocument,
  slugify,
  type PageRecord
} from "../shared/page-renderer";
let showFormattingMarks = false;
const FormattingMarks = Extension.create({
  name: "formattingMarks",
  addProseMirrorPlugins() {
    const key = new PluginKey("formattingMarks");
    return [
      new Plugin({
        key,
        props: {
          decorations(state) {
            if (!showFormattingMarks) {
              return DecorationSet.empty;
            }
            const decorations: Decoration[] = [];
            state.doc.descendants((node, position) => {
              if (!node.isText || !node.text) return;
              for (let index = 0; index < node.text.length; index++) {
                const character = node.text[index];
                if (character === " ") {
                  decorations.push(
                    Decoration.widget(
                      position + index,
                      () => {
                        const marker = document.createElement("span");
                        marker.className = "formatting-space";
                        marker.textContent = "·";
                        marker.setAttribute("aria-hidden", "true");
                        return marker;
                      },
                      { side: 1 }
                    )
                  );
                }
                if (character === "\t") {
                  decorations.push(
                    Decoration.widget(
                      position + index,
                      () => {
                        const marker = document.createElement("span");
                        marker.className = "formatting-tab";
                        marker.textContent = "→";
                        marker.setAttribute("aria-hidden", "true");
                        return marker;
                      },
                      { side: 1 }
                    )
                  );
                }
              }
            });
            state.doc.descendants((node, position) => {
              if (node.type.name === "hardBreak") {
                decorations.push(
                  Decoration.widget(
                    position + node.nodeSize,
                    () => {
                      const marker = document.createElement("span");
                      marker.className = "formatting-linebreak";
                      marker.textContent = "↵";
                      marker.setAttribute("aria-hidden", "true");
                      return marker;
                    },
                    { side: -1 }
                  )
                );
                return;
              }
              if (!node.isBlock || node.isText) return;
              if (node.type.name === "paragraph" || node.type.name === "heading") {
                decorations.push(
                  Decoration.widget(
                    position + node.nodeSize - 1,
                    () => {
                      const marker = document.createElement("span");
                      marker.className = "formatting-paragraph";
                      marker.textContent = "¶";
                      marker.setAttribute("aria-hidden", "true");
                      return marker;
                    },
                    { side: -1 }
                  )
                );
              }
            });
            return DecorationSet.create(state.doc, decorations);
          }
        }
      })
    ];
  }
});
type PageSummary = {
  slug: string;
  title: string;
  published: boolean;
  updatedAt: string | null;
};
type LoadedPage = PageSummary & { content: string };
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
const Card = Node.create({
  name: "card",
  group: "block",
  content: "block+",
  defining: true,
  parseHTML() {
    return [{ tag: 'div[data-card="true"]' }];
  },
  renderHTML() {
    return [
      "div",
      { "data-card": "true", class: "editor-card" },
      0
    ];
  }
});
const CardGrid = Node.create({
  name: "cardGrid",
  group: "block",
  content: "card+",
  defining: true,
  parseHTML() {
    return [{ tag: 'div[data-card-grid="true"]' }];
  },
  renderHTML() {
    return [
      "div",
      { "data-card-grid": "true", class: "editor-card-grid" },
      0
    ];
  }
});
const PhotoGallery = Node.create({
  name: "photoGallery",
  group: "block",
  content: "image*",
  defining: true,
  isolating: true,
  parseHTML() {
    return [
      {
        tag: 'div[data-photo-gallery="true"]'
      }
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      {
        ...HTMLAttributes,
        "data-photo-gallery": "true",
        class: "editor-photo-gallery"
      },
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
const InfoboxTableResize = Extension.create({
  name: "infoboxTableResize",
  priority: 1000,
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            mousedown: (view, event) => {
              const mouse = event as MouseEvent;
              if (!view.dom.classList.contains("resize-cursor")) {
                return false;
              }
              const target = document.elementFromPoint(
                mouse.clientX,
                mouse.clientY
              );
              const cell = target?.closest("th, td") as
                | HTMLTableCellElement
                | null;
              const table = cell?.closest("table");
              const infobox = table?.closest(".editor-infobox");
              if (!cell || !table) {
                return false;
              }
              if (!infobox) {
                const rows = Array.from(table.rows);
                const columnCount = rows[0]?.cells.length ?? 0;
                const content = view.dom.closest(
                  ".document"
                ) as HTMLElement | null;
                if (
                  !content ||
                  columnCount < 2 ||
                  rows.some(
                    (row) =>
                      row.cells.length !== columnCount ||
                      Array.from(row.cells).some(
                        (item) => item.colSpan !== 1 || item.rowSpan !== 1
                      )
                  )
                ) {
                  return false;
                }
                const colgroup = table.querySelector(":scope > colgroup");
                if (!colgroup || colgroup.children.length !== columnCount) {
                  return false;
                }
                const columns = Array.from(
                  colgroup.children
                ) as HTMLTableColElement[];
                const cellRect = cell.getBoundingClientRect();
                const nearRightEdge =
                  Math.abs(mouse.clientX - cellRect.right) <= 6;
                const nearLeftEdge =
                  Math.abs(mouse.clientX - cellRect.left) <= 6;
                let leftColumn = -1;
                if (nearRightEdge && cell.cellIndex < columnCount - 1) {
                  leftColumn = cell.cellIndex;
                } else if (nearLeftEdge && cell.cellIndex > 0) {
                  leftColumn = cell.cellIndex - 1;
                }
                if (leftColumn < 0) {
                  event.preventDefault();
                  event.stopPropagation();
                  return true;
                }
                const win = view.dom.ownerDocument.defaultView;
                const contentStyle = getComputedStyle(content);
                const availableWidth =
                  content.clientWidth -
                  parseFloat(contentStyle.paddingLeft) -
                  parseFloat(contentStyle.paddingRight) -
                  2;
                const tableWidth = table.getBoundingClientRect().width;
                const minimum = 50;
                if (!win || availableWidth < columnCount * minimum || tableWidth <= 0) {
                  event.preventDefault();
                  event.stopPropagation();
                  return true;
                }
                const scale = availableWidth / tableWidth;
                const widths: number[] = rows[0].cells.length
                  ? Array.from(rows[0].cells).map(
                    (item) => item.getBoundingClientRect().width * scale
                  )
                  : [];
                const initialLeft = widths[leftColumn];
                const initialRight = widths[leftColumn + 1];
                const pairWidth = initialLeft + initialRight;
                const startX = mouse.clientX;
                event.preventDefault();
                event.stopPropagation();
                if (pairWidth < minimum * 2) {
                  return true;
                }
                const setWidths = (leftWidth: number) => {
                  const constrained = Math.max(
                    minimum,
                    Math.min(pairWidth - minimum, leftWidth)
                  );
                  widths[leftColumn] = constrained;
                  widths[leftColumn + 1] = pairWidth - constrained;
                  columns.forEach((column, index) => {
                    column.style.width = `${widths[index]}px`;
                  });
                  table.style.width = `${availableWidth}px`;
                  table.style.maxWidth = "100%";
                  table.style.minWidth = "0";
                  table.style.tableLayout = "fixed";
                };
                columns.forEach((column, index) => {
                  column.style.width = `${widths[index]}px`;
                });
                table.style.width = `${availableWidth}px`;
                table.style.maxWidth = "100%";
                table.style.minWidth = "0";
                table.style.tableLayout = "fixed";
                const move = (moveEvent: MouseEvent) => {
                  setWidths(initialLeft + moveEvent.clientX - startX);
                };
                const finish = () => {
                  win.removeEventListener("mousemove", move);
                  win.removeEventListener("mouseup", finish);
                  const finalWidths = widths.map((width) => Math.round(width));
                  const previousColumnsWidth = finalWidths
                    .slice(0, columnCount - 1)
                    .reduce((sum, width) => sum + width, 0);
                  finalWidths[columnCount - 1] = Math.round(
                    availableWidth - previousColumnsWidth
                  );
                  if (finalWidths[columnCount - 1] < minimum) {
                    return;
                  }
                  let tablePosition = -1;
                  view.state.doc.descendants((node, pos) => {
                    if (node.type.name === "table" && view.nodeDOM(pos) === table) {
                      tablePosition = pos;
                      return false;
                    }
                    return true;
                  });
                  if (tablePosition < 0) return;
                  const tableNode = view.state.doc.nodeAt(tablePosition);
                  if (!tableNode) return;
                  const map = TableMap.get(tableNode);
                  const transaction = view.state.tr;
                  for (let row = 0; row < map.height; row++) {
                    for (let col = 0; col < map.width; col++) {
                      const cellPosition =
                        tablePosition + 1 + map.map[row * map.width + col];
                      const cellNode = transaction.doc.nodeAt(cellPosition);
                      if (!cellNode) continue;
                      transaction.setNodeMarkup(cellPosition, undefined, {
                        ...cellNode.attrs,
                        colwidth: [finalWidths[col]]
                      });
                    }
                  }
                  if (transaction.docChanged) {
                    view.dispatch(transaction);
                  }
                };
                win.addEventListener("mousemove", move);
                win.addEventListener("mouseup", finish);
                return true;
              }
              const rows = Array.from(table.rows);
              const columnCount = rows[0]?.cells.length ?? 0;
              // Esta extensão trata tabelas simples dentro da infobox.
              if (
                columnCount < 2 ||
                rows.some(
                  (row) =>
                    row.cells.length !== columnCount ||
                    Array.from(row.cells).some(
                      (item) => item.colSpan !== 1 || item.rowSpan !== 1
                    )
                )
              ) {
                event.preventDefault();
                event.stopPropagation();
                return true;
              }
              const index = cell.cellIndex;
              const colgroup = table.querySelector(":scope > colgroup");
              if (!colgroup || colgroup.children.length !== columnCount) {
                event.preventDefault();
                event.stopPropagation();
                return true;
              }
              const columns = Array.from(
                colgroup.children
              ) as HTMLTableColElement[];
              const boxStyle = getComputedStyle(infobox);
              const availableWidth =
                infobox.clientWidth -
                parseFloat(boxStyle.paddingLeft) -
                parseFloat(boxStyle.paddingRight);
              const tableWidth = table.getBoundingClientRect().width;
              const minimum = 50;
              const win = view.dom.ownerDocument.defaultView;
              if (!win || availableWidth < columnCount * minimum) {
                event.preventDefault();
                event.stopPropagation();
                return true;
              }
              // A borda externa não pode aumentar a largura da tabela.
              // O redimensionamento permitido ocorre entre colunas adjacentes.
              const cellRect = cell.getBoundingClientRect();
              const nearRightEdge = Math.abs(mouse.clientX - cellRect.right) <= 6;
              const nearLeftEdge = Math.abs(mouse.clientX - cellRect.left) <= 6;
              let leftColumn = -1;
              if (nearRightEdge && index < columnCount - 1) {
                leftColumn = index;
              } else if (nearLeftEdge && index > 0) {
                leftColumn = index - 1;
              }
              event.preventDefault();
              event.stopPropagation();
              if (leftColumn < 0) {
                return true;
              }
              const scale = tableWidth > 0
                ? availableWidth / tableWidth
                : 1;
              const widths: number[] = Array.from(rows[0].cells).map(
                (item: HTMLTableCellElement) =>
                  item.getBoundingClientRect().width * scale
              );
              const initialLeft = widths[leftColumn];
              const initialRight = widths[leftColumn + 1];
              const pairWidth = initialLeft + initialRight;
              const startX = mouse.clientX;
              if (pairWidth < minimum * 2) {
                return true;
              }
              const setWidths = (leftWidth: number) => {
                const constrained = Math.max(
                  minimum,
                  Math.min(pairWidth - minimum, leftWidth)
                );
                widths[leftColumn] = constrained;
                widths[leftColumn + 1] = pairWidth - constrained;
                columns.forEach((column, i) => {
                  column.style.width = `${widths[i]}px`;
                });
                table.style.width = "100%";
                table.style.minWidth = "0";
                table.style.maxWidth = "100%";
                table.style.tableLayout = "fixed";
              };
              // Normaliza a tabela para o espaço disponível na infobox.
              columns.forEach((column, i) => {
                column.style.width = `${widths[i]}px`;
              });
              table.style.width = "100%";
              table.style.minWidth = "0";
              table.style.maxWidth = "100%";
              table.style.tableLayout = "fixed";
              const move = (moveEvent: MouseEvent) => {
                setWidths(
                  initialLeft + moveEvent.clientX - startX
                );
              };
              const finish = () => {
                win.removeEventListener("mousemove", move);
                win.removeEventListener("mouseup", finish);
                const finalWidths: number[] = widths.map(
                  (width: number) => Math.round(width)
                );
                // Corrige diferenças de arredondamento para manter
                // a soma das colunas igual à largura disponível.
                finalWidths[columnCount - 1] = Math.max(
                  minimum,
                  Math.round(
                    availableWidth -
                    finalWidths.slice(0, columnCount - 1).reduce(
                      (sum: number, width: number) => sum + width,
                      0
                    )
                  )
                );
                let tablePosition = -1;
                view.state.doc.descendants((node, pos) => {
                  if (
                    node.type.name === "table" &&
                    view.nodeDOM(pos) === table
                  ) {
                    tablePosition = pos;
                    return false;
                  }
                  return true;
                });
                if (tablePosition < 0) return;
                const tableNode = view.state.doc.nodeAt(tablePosition);
                if (!tableNode) return;
                const map = TableMap.get(tableNode);
                const transaction = view.state.tr;
                for (let row = 0; row < map.height; row++) {
                  for (let col = 0; col < map.width; col++) {
                    const cellPosition =
                      tablePosition + 1 + map.map[row * map.width + col];
                    const cellNode = transaction.doc.nodeAt(cellPosition);
                    if (!cellNode) continue;
                    transaction.setNodeMarkup(cellPosition, undefined, {
                      ...cellNode.attrs,
                      colwidth: [finalWidths[col]]
                    });
                  }
                }
                if (transaction.docChanged) {
                  view.dispatch(transaction);
                }
              };
              win.addEventListener("mousemove", move);
              win.addEventListener("mouseup", finish);
              return true;
            }
          }
        }
      })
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
  <nav class="menu-bar" aria-label="Menu do documento">
    <div class="file-menu">
      <button type="button" id="file-menu-button" aria-expanded="false"
        aria-controls="file-menu-panel">Arquivo</button>
      <div id="file-menu-panel" class="file-menu-panel" hidden>
        <button type="button" id="page-new">Novo documento</button>
        <button type="button" id="page-open">Abrir páginas existentes</button>
        <button type="button" id="page-publish">Publicar página</button>
        <button type="button" id="page-delete" class="file-menu-danger">Excluir página</button>
      </div>
    </div>
    <span id="document-location" class="document-location"></span>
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
      <button type="button" class="tool-button" data-action="bold" title="Negrito"><strong>B</strong></button>
      <button type="button" class="tool-button italic-tool" data-action="italic" title="Itálico">I</button>
      <button type="button" class="tool-button" data-action="underline" title="Sublinhado"><u>U</u></button>
      <button type="button" class="tool-button" data-action="strike" title="Tachado"><s>S</s></button>
      <button type="button" class="tool-button" data-action="link" title="Inserir ou editar link" aria-label="Inserir ou editar link">
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M10 13a5 5 0 0 0 7.07 0l3-3A5 5 0 0 0 13 2.93l-1.72 1.72M14 11a5 5 0 0 0-7.07 0l-3 3A5 5 0 0 0 11 21.07l1.72-1.72"/>
  </svg>
</button>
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
        <div class="document-kicker">RASCUNHO · PÁGINAS</div>
        <div id="document-preview" class="document-content"></div>
        <div id="rich-editor" class="rich-editor" aria-label="Área de edição"></div>
        <p class="editor-hint">
          O documento só é gravado como arquivo HTML ao usar Arquivo → Publicar página (Ctrl+S). Ele entra no site após um novo build/deploy.
        </p>
      </article>
    </div>
  </main>
  <section id="page-preview" class="page-preview" aria-label="Prévia do site público" hidden>
    <p id="preview-note" class="preview-note"></p>
    <iframe id="preview-frame" class="preview-frame" title="Prévia da página como será publicada"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe>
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
const titleInput = getElement("#page-title", HTMLInputElement);
const previewElement = getElement("#document-preview", HTMLElement);
const saveStatus = getElement("#save-status", HTMLElement);
const pageOpenButton = getElement("#page-open", HTMLButtonElement);
const pagePublishButton = getElement("#page-publish", HTMLButtonElement);
const fileMenuButton = getElement("#file-menu-button", HTMLButtonElement);
const fileMenuPanel = getElement("#file-menu-panel", HTMLDivElement);
document.body.append(fileMenuPanel);
const documentLocation = getElement("#document-location", HTMLElement);
const pageNotice = getElement("#page-notice", HTMLElement);
const pageNoticeText = getElement("#page-notice-text", HTMLElement);
const pageNoticeClose = getElement("#page-notice-close", HTMLButtonElement);
const pageNewButton = getElement("#page-new", HTMLButtonElement);
const pagePublished = getElement("#page-published", HTMLInputElement);
const pageDeleteButton = getElement("#page-delete", HTMLButtonElement);
const modeEditButton = getElement("#mode-edit", HTMLButtonElement);
const modePreviewButton = getElement("#mode-preview", HTMLButtonElement);
const previewSection = getElement("#page-preview", HTMLElement);
const previewFrame = getElement("#preview-frame", HTMLIFrameElement);
const previewNote = getElement("#preview-note", HTMLElement);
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
  <button type="button" data-infobox-action="left"
    aria-label="Mover à esquerda" title="Mover à esquerda">
    <svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="3" y="3" width="18" height="18" rx="1"/>
  <rect x="5" y="6" width="6" height="12" rx="1" fill="currentColor" stroke="none"/>
  <path d="M13 7h5M13 10h5M13 13h5M13 16h5"/>
</svg>
  </button>
  <button type="button" data-infobox-action="right"
    aria-label="Mover à direita" title="Mover à direita">
    <svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="3" y="3" width="18" height="18" rx="1"/>
  <rect x="13" y="6" width="6" height="12" rx="1" fill="currentColor" stroke="none"/>
  <path d="M6 7h5M6 10h5M6 13h5M6 16h5"/>
</svg>
  </button>
  <button type="button" data-infobox-action="remove"
    aria-label="Remover infobox" title="Remover infobox">
    <svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="4" y="4" width="16" height="16" rx="2"/>
  <path d="M8 8h8M8 12h5M8 16h3"/>
  <path d="m16 14 4 4m0-4-4 4"/>
</svg>
  </button>
`;
document.querySelector(".toolbar")?.append(infoboxToolbar);
const tableToolbar = document.createElement("div");
tableToolbar.className = "table-toolbar";
tableToolbar.setAttribute("role", "toolbar");
tableToolbar.setAttribute("aria-label", "Ações da tabela");
tableToolbar.hidden = true;
tableToolbar.innerHTML = `
  <button type="button" data-table-action="add-row-before" title="Inserir linha acima" aria-label="Inserir linha acima">
  <svg viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="11" rx="1"/><path d="M4 14h16M10 9v11M15 9v11M12 7V2M9 5l3-3 3 3"/></svg>
</button>
<button type="button" data-table-action="add-row-after" title="Inserir linha abaixo" aria-label="Inserir linha abaixo">
  <svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="11" rx="1"/><path d="M4 9h16M10 4v11M15 4v11M12 17v5M9 19l3 3 3-3"/></svg>
</button>
<button type="button" data-table-action="add-column-before" title="Inserir coluna à esquerda" aria-label="Inserir coluna à esquerda">
  <svg viewBox="0 0 24 24"><rect x="9" y="4" width="11" height="16" rx="1"/><path d="M14 4v16M9 10h11M7 12H2M5 9l-3 3 3 3"/></svg>
</button>
<button type="button" data-table-action="add-column-after" title="Inserir coluna à direita" aria-label="Inserir coluna à direita">
  <svg viewBox="0 0 24 24"><rect x="4" y="4" width="11" height="16" rx="1"/><path d="M9 4v16M4 10h11M17 12h5M19 9l3 3-3 3"/></svg>
</button>
<button type="button" data-table-action="delete-row" title="Excluir linha" aria-label="Excluir linha">
  <svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="1"/><path d="M4 10h16M10 5v14M15 5v14"/><path d="m9 12 5 4m0-4-5 4"/></svg>
</button>
<button type="button" data-table-action="delete-column" title="Excluir coluna" aria-label="Excluir coluna">
  <svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="16" rx="1"/><path d="M10 4v16M5 10h14"/><path d="m12 7 4 4m0-4-4 4"/></svg>
</button>
<button type="button" data-table-action="merge-cells" title="Mesclar células" aria-label="Mesclar células">
  <svg viewBox="0 0 24 24"><rect x="3" y="5" width="8" height="14" rx="1"/><rect x="13" y="5" width="8" height="14" rx="1"/><path d="M8 12h8m-3-3 3 3-3 3"/></svg>
</button>
<button type="button" data-table-action="split-cell" title="Dividir célula" aria-label="Dividir célula">
  <svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="1"/><path d="M12 4v16M4 12h16M8 8l4-4 4 4"/></svg>
</button>
<div class="table-fill-menu">
  <button type="button" data-table-fill-toggle title="Cor de fundo da célula" aria-label="Cor de fundo da célula">
    <svg viewBox="0 0 24 24"><path d="m12 3 7 7-7 7-7-7 7-7Z"/><path d="m5 10 7 7 7-7M4 20h16"/></svg>
  </button>
  <div class="table-fill-palette" data-table-fill-palette hidden>
    <button type="button" data-fill-color="#FFFFFF" title="Branco" aria-label="Branco"><span style="background:#FFFFFF"></span></button>
    <button type="button" data-fill-color="#F2F2F2" title="Cinza claro" aria-label="Cinza claro"><span style="background:#F2F2F2"></span></button>
    <button type="button" data-fill-color="#D9D9D9" title="Cinza" aria-label="Cinza"><span style="background:#D9D9D9"></span></button>
    <button type="button" data-fill-color="#F4CCCC" title="Vermelho claro" aria-label="Vermelho claro"><span style="background:#F4CCCC"></span></button>
    <button type="button" data-fill-color="#FCE5CD" title="Laranja claro" aria-label="Laranja claro"><span style="background:#FCE5CD"></span></button>
    <button type="button" data-fill-color="#FFF2CC" title="Amarelo claro" aria-label="Amarelo claro"><span style="background:#FFF2CC"></span></button>
    <button type="button" data-fill-color="#D9EAD3" title="Verde claro" aria-label="Verde claro"><span style="background:#D9EAD3"></span></button>
    <button type="button" data-fill-color="#CFE2F3" title="Azul claro" aria-label="Azul claro"><span style="background:#CFE2F3"></span></button>
    <button type="button" data-fill-color="#D9D2E9" title="Roxo claro" aria-label="Roxo claro"><span style="background:#D9D2E9"></span></button>
    <button type="button" data-fill-clear title="Remover cor" aria-label="Remover cor">Sem cor</button>
    <input type="color" data-fill-custom title="Escolher outra cor" aria-label="Escolher outra cor">
  </div>
</div>
<button type="button" data-table-action="delete-table" title="Excluir tabela" aria-label="Excluir tabela">
  <svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="3" y="4" width="18" height="16" rx="1"/>
  <path d="M3 10h18M9 4v16M15 4v6"/>
  <path d="m13 13 5 5m0-5-5 5"/>
</svg>
</button>
`;
document.querySelector(".toolbar")?.append(tableToolbar);
const cardToolbar = document.createElement("div");
cardToolbar.className = "card-toolbar";
cardToolbar.setAttribute("role", "toolbar");
cardToolbar.setAttribute("aria-label", "Ações da grade de cards");
cardToolbar.hidden = true;
cardToolbar.innerHTML = `
  <button type="button" data-card-action="add"
    aria-label="Adicionar cartão" title="Adicionar cartão">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
  </button>
  <button type="button" data-card-action="remove"
    aria-label="Excluir cartão" title="Excluir cartão">
    <svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="3" y="5" width="18" height="14" rx="2"/>
  <circle cx="8" cy="10" r="2"/>
  <path d="M5 16l4-3 3 2"/>
  <path d="m15 10 4 4m0-4-4 4"/>
</svg>
  </button>
`;
document.querySelector(".toolbar")?.append(cardToolbar);
let activeCardPosition: number | null = null;
let activeCardGridPosition: number | null = null;
let pages: PageSummary[] = [];
let currentSlug: string | null = null;
let knownUpdatedAt: string | null = null;
let dirty = false;
let isLoadingPage = false;
let mode: "edit" | "preview" = "edit";
let zoom = 100;
let editor: Editor;
function updateWordCount(): void {
  const text = `${titleInput.value} ${editor.getText()}`.trim();
  const count = text ? text.split(/\s+/).filter(Boolean).length : 0;
  wordCount.textContent = `${count} ${count === 1 ? "palavra" : "palavras"}`;
}
function updatePreview(): void {
  updateWordCount();
  if (mode === "preview") renderPreview();
}
function encodeSlug(slug: string): string {
  return slug.split("/").map(encodeURIComponent).join("/");
}
function renderPageList(): void {
  pageOpenButton.disabled = false;
  pagePublishButton.disabled = isLoadingPage;
  pageDeleteButton.disabled = !currentSlug;
  if (!currentSlug) {
    documentLocation.textContent = "Novo documento · ainda não publicado";
  } else {
    documentLocation.textContent = `/${currentSlug}.html · ${
      pagePublished.checked ? "publicado" : "rascunho"
    }`;
  }
}
// ---------------------------------------------------------------------
// Avisos e diálogos não bloqueantes (sem alert/confirm/prompt nativos).
// Usam <dialog> com showModal: foco preso, Esc cancela, e o JavaScript
// da página continua rodando.
// ---------------------------------------------------------------------
function notify(message: string): void {
  pageNoticeText.textContent = message;
  pageNotice.hidden = false;
}
function clearNotice(): void {
  pageNotice.hidden = true;
  pageNoticeText.textContent = "";
}
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
// Abre um diálogo modal. `setup` recebe o elemento e uma função `finish`
// que o fecha resolvendo a promessa; fechar por Esc resolve `null`.
function openModal<T>(
  className: string,
  html: string,
  setup: (dialog: HTMLDialogElement, finish: (value: T | null) => void) => void
): Promise<T | null> {
  return new Promise((resolve) => {
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const dialog = document.createElement("dialog");
    dialog.className = `app-dialog ${className}`;
    dialog.innerHTML = html;
    let result: T | null = null;
    dialog.addEventListener("close", () => {
      dialog.remove();
      opener?.focus();
      resolve(result);
    });
    document.body.append(dialog);
    setup(dialog, (value) => {
      result = value;
      dialog.close();
    });
    dialog.showModal();
  });
}
async function confirmDialog(options: {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
}): Promise<boolean> {
  const answer = await openModal<boolean>(
    "confirm-dialog",
    `<form method="dialog">
      <h2>${escapeHtml(options.title)}</h2>
      <p>${escapeHtml(options.message)}</p>
      <div class="app-dialog-actions">
        <button type="button" data-cancel autofocus>Cancelar</button>
        <button type="button" data-ok class="${options.danger ? "danger" : "primary"}">${escapeHtml(options.confirmLabel)}</button>
      </div>
    </form>`,
    (dialog, finish) => {
      dialog
        .querySelector("[data-cancel]")!
        .addEventListener("click", () => finish(false));
      dialog
        .querySelector("[data-ok]")!
        .addEventListener("click", () => finish(true));
    }
  );
  return answer === true;
}
// Pastas de páginas para organizar o conteúdo sem expor caminhos internos.
function knownFolders(): string[] {
  const folders = new Set<string>();
  for (const page of pages) {
    const parts = page.slug.split("/").slice(0, -1);
    for (let index = 1; index <= parts.length; index++) {
      folders.add(parts.slice(0, index).join("/"));
    }
  }
  folders.add(`espetaculos/${new Date().getFullYear()}`);
  return [...folders].sort((a, b) => a.localeCompare(b));
}
function splitSlug(slug: string): { folder: string; name: string } {
  const index = slug.lastIndexOf("/");
  return index < 0
    ? { folder: "", name: slug }
    : { folder: slug.slice(0, index), name: slug.slice(index + 1) };
}
function joinSlug(folder: string, name: string): string {
  return [folder, name].filter(Boolean).join("/");
}
async function openLocationDialog(options: {
  mode: "create" | "move";
  title?: string;
  slug?: string;
}): Promise<{ title: string; slug: string } | null> {
  const create = options.mode === "create";
  const initial = splitSlug(options.slug ?? "");
  const folders = knownFolders();
  const NEW_FOLDER = "\u0000new";
  const folderLabel = (folder: string): string =>
    folder
      .split("/")
      .map((part) =>
        part === "espetaculos"
          ? "Espetáculos"
          : part.charAt(0).toUpperCase() + part.slice(1)
      )
      .join(" · ");
  const folderOptions = [
    `<option value="">Páginas principais</option>`,
    ...folders.map(
      (folder) =>
        `<option value="${escapeHtml(folder)}">${escapeHtml(folderLabel(folder))}</option>`
    ),
    `<option value="${NEW_FOLDER}">Criar nova seção…</option>`
  ].join("");
  return openModal<{ title: string; slug: string }>(
    "location-dialog",
    `<form method="dialog" novalidate>
      <h2>${create ? "Novo documento" : "Alterar endereço do documento"}</h2>
      ${
        create
          ? `<label for="loc-title">Título</label>
             <input id="loc-title" type="text" autocomplete="off" />`
          : ""
      }
      ${
        create
          ? ""
          : `<label for="loc-folder">Pasta</label>
             <select id="loc-folder">${folderOptions}</select>
             <div data-new-folder-row hidden>
               <label for="loc-new-folder">Nome da pasta</label>
               <input id="loc-new-folder" type="text" spellcheck="false" autocomplete="off" placeholder="Espetáculos / 2026" />
             </div>`
      }
      <details class="loc-help">
        <summary>${create ? "Endereço da página" : "Endereço e opções avançadas"}</summary>
        <label for="loc-name">Endereço do site</label>
        <div class="loc-name-row">
          <input id="loc-name" type="text" spellcheck="false" autocomplete="off" aria-describedby="loc-preview loc-error" />
          <span class="slug-affix">.html</span>
        </div>
        <p id="loc-preview" class="loc-preview"></p>
      </details>
      <p id="loc-error" class="loc-error" role="alert"></p>
      ${
        create
          ? ""
          : `<p class="loc-warning">Links e QR codes que apontam para o endereço antigo deixarão de funcionar quando a página for publicada.</p>`
      }
      <div class="app-dialog-actions">
        <button type="button" data-cancel>Cancelar</button>
        <button type="submit" class="primary">${create ? "Criar documento" : "Salvar endereço"}</button>
      </div>
    </form>`,
    (dialog, finish) => {
      const form = dialog.querySelector("form")!;
      const titleField = dialog.querySelector<HTMLInputElement>("#loc-title");
      const folderField = dialog.querySelector<HTMLSelectElement>("#loc-folder");
      const newFolderRow = dialog.querySelector<HTMLElement>("[data-new-folder-row]");
      const newFolderField = dialog.querySelector<HTMLInputElement>("#loc-new-folder");
      const nameField = dialog.querySelector<HTMLInputElement>("#loc-name")!;
      const preview = dialog.querySelector<HTMLElement>("#loc-preview")!;
      const error = dialog.querySelector<HTMLElement>("#loc-error")!;
      let nameEdited = !create;
      if (titleField) titleField.value = options.title ?? "";
      nameField.value = initial.name;
      if (folderField && newFolderField) {
        if (!folders.includes(initial.folder) && initial.folder) {
          folderField.value = NEW_FOLDER;
          newFolderField.value = initial.folder;
        } else {
          folderField.value = initial.folder;
        }
      }
      const currentFolder = (): string =>
        !folderField
          ? ""
          : folderField.value === NEW_FOLDER
            ? slugify(newFolderField?.value ?? "")
            : folderField.value;
      const currentName = (): string =>
        create && !nameEdited
          ? slugify(titleField?.value ?? "")
          : slugify(nameField.value.replace(/\.html$/i, ""));
      const currentSlugValue = (): string =>
        joinSlug(currentFolder(), currentName());
      const refresh = (): string | null => {
        if (newFolderRow && folderField) {
          newFolderRow.hidden = folderField.value !== NEW_FOLDER;
        }
        const slug = currentSlugValue();
        let problem: string | null = null;
        if (!slug) problem = "Informe o nome do arquivo.";
        else if (create && slug.includes("/"))
          problem = "O nome do arquivo não deve conter pastas.";
        else if (!isValidSlug(slug))
          problem =
            "Endereço inválido ou reservado (máximo de 4 níveis; não use api, assets, editor, index, media ou 404 como pasta inicial).";
        else if (
          !create &&
          slug !== options.slug &&
          pages.some((page) => page.slug === slug)
        )
          problem = "Já existe uma página com esse endereço.";
        else if (create && !titleField!.value.trim())
          problem = "Informe o título da página.";
        preview.textContent = slug
          ? create
            ? `Nome do arquivo: ${slug}.html (a pasta será escolhida a seguir)`
            : `Endereço: /${slug}.html`
          : "";
        return problem;
      };
      const syncName = (): void => {
        if (!nameEdited && titleField) {
          nameField.value = slugify(titleField.value);
        }
      };
      titleField?.addEventListener("input", () => {
        syncName();
        error.textContent = "";
        refresh();
      });
      nameField.addEventListener("input", () => {
        nameEdited = true;
        error.textContent = "";
        // "pasta/arquivo" digitado no nome vira pasta + arquivo.
        refresh();
      });
      folderField?.addEventListener("change", () => {
        error.textContent = "";
        refresh();
        if (folderField.value === NEW_FOLDER) newFolderField?.focus();
      });
      newFolderField?.addEventListener("input", () => {
        error.textContent = "";
        refresh();
      });
      dialog
        .querySelector("[data-cancel]")!
        .addEventListener("click", () => finish(null));
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const problem = refresh();
        if (problem) {
          error.textContent = problem;
          return;
        }
        finish({
          title: titleField?.value.trim() ?? options.title ?? "",
          slug: create ? currentName() : currentSlugValue()
        });
      });
      syncName();
      refresh();
      (titleField ?? nameField).focus();
    }
  );
}
async function choosePageFolder(initialFolder = ""): Promise<string | null> {
  const response = await fetch("/api/page-folders", { cache: "no-store" });
  if (!response.ok) throw new Error(await readError(response));
  const data: { folders: string[] } = await response.json();
  const folders = new Set(data.folders);
  let currentFolder = folders.has(initialFolder) ? initialFolder : "";

  return openModal<string>(
    "folder-picker-dialog",
    `<div class="folder-picker">
      <h2>Escolher pasta do projeto</h2>
      <p class="folder-picker-help">Escolha a pasta onde o documento será salvo.</p>
      <nav class="folder-breadcrumb" aria-label="Local atual"></nav>
      <ul class="folder-list" aria-label="Pastas"></ul>
      <p class="folder-empty" hidden>Esta pasta não contém outras pastas.</p>
      <form class="folder-create-form" hidden>
        <label for="new-project-folder">Nome da nova pasta</label>
        <div class="folder-create-row">
          <input id="new-project-folder" type="text" autocomplete="off" placeholder="Ex.: 2026" />
          <button type="submit">Criar pasta</button>
        </div>
        <p class="folder-error" role="alert"></p>
      </form>
      <div class="app-dialog-actions">
        <button type="button" data-folder-cancel>Cancelar</button>
        <button type="button" class="primary" data-folder-select>Usar esta pasta</button>
      </div>
    </div>`,
    (dialog, finish) => {
      const breadcrumb = dialog.querySelector<HTMLElement>(".folder-breadcrumb")!;
      const list = dialog.querySelector<HTMLUListElement>(".folder-list")!;
      const empty = dialog.querySelector<HTMLElement>(".folder-empty")!;
      const createForm = dialog.querySelector<HTMLFormElement>(".folder-create-form")!;
      const newFolderInput =
        dialog.querySelector<HTMLInputElement>("#new-project-folder")!;
      const folderError = dialog.querySelector<HTMLElement>(".folder-error")!;

      const render = (): void => {
        breadcrumb.replaceChildren();
        const segments = currentFolder ? currentFolder.split("/") : [];
        const crumbs = [
          { label: "Páginas principais", path: "" },
          ...segments.map((segment, index) => ({
            label: segment === "espetaculos"
              ? "Espetáculos"
              : segment.charAt(0).toUpperCase() + segment.slice(1),
            path: segments.slice(0, index + 1).join("/")
          }))
        ];
        crumbs.forEach((crumb, index) => {
          if (index > 0) breadcrumb.append(document.createTextNode(" / "));
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = crumb.label;
          if (index === crumbs.length - 1) button.setAttribute("aria-current", "page");
          button.addEventListener("click", () => {
            currentFolder = crumb.path;
            createForm.hidden = true;
            render();
          });
          breadcrumb.append(button);
        });

        list.replaceChildren();
        const prefix = currentFolder ? `${currentFolder}/` : "";
        const children = [...folders]
          .filter((folder) => folder.startsWith(prefix))
          .map((folder) => folder.slice(prefix.length))
          .filter((remainder) => remainder.length > 0 && !remainder.includes("/"))
          .sort((a, b) => a.localeCompare(b));
        for (const child of children) {
          const item = document.createElement("li");
          const button = document.createElement("button");
          button.type = "button";
          button.className = "folder-item";
          button.textContent = `📁  ${child === "espetaculos" ? "Espetáculos" : child}`;
          button.setAttribute("aria-label", `Abrir pasta ${child}`);
          button.addEventListener("click", () => {
            currentFolder = joinSlug(currentFolder, child);
            createForm.hidden = true;
            render();
          });
          item.append(button);
          list.append(item);
        }
        empty.hidden = children.length > 0;
        const selectButton =
          dialog.querySelector<HTMLButtonElement>("[data-folder-select]")!;
        const folderTooDeep =
          currentFolder.split("/").filter(Boolean).length > 3;
        selectButton.disabled = folderTooDeep;
        selectButton.textContent = folderTooDeep
          ? "Pasta muito profunda para uma página"
          : currentFolder
            ? "Salvar nesta pasta"
            : "Salvar na pasta principal";
      };

      dialog
        .querySelector("[data-folder-cancel]")!
        .addEventListener("click", () => finish(null));
      dialog
        .querySelector("[data-folder-select]")!
        .addEventListener("click", () => finish(currentFolder));
      const newFolderButton = document.createElement("button");
      newFolderButton.type = "button";
      newFolderButton.className = "folder-new-button";
      newFolderButton.textContent = "Nova pasta";
      newFolderButton.addEventListener("click", () => {
        createForm.hidden = !createForm.hidden;
        if (!createForm.hidden) newFolderInput.focus();
      });
      breadcrumb.insertAdjacentElement("afterend", newFolderButton);
      createForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const name = slugify(newFolderInput.value.trim());
        const folder = joinSlug(currentFolder, name);
        if (
          !name ||
          name.includes("/") ||
          !isValidSlug(folder) ||
          folder.split("/").length > 3
        ) {
          folderError.textContent = "Informe um nome válido para a pasta.";
          return;
        }
        if (folders.has(folder)) {
          folderError.textContent = "Já existe uma pasta com esse nome.";
          return;
        }
        try {
          const createResponse = await fetch("/api/page-folders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ folder })
          });
          if (!createResponse.ok) throw new Error(await readError(createResponse));
          folders.add(folder);
          currentFolder = folder;
          newFolderInput.value = "";
          createForm.hidden = true;
          folderError.textContent = "";
          render();
        } catch (error) {
          console.error("Falha ao criar a pasta:", error);
          folderError.textContent =
            error instanceof Error ? error.message : "Não foi possível criar a pasta.";
        }
      });
      render();
      dialog.querySelector<HTMLButtonElement>("[data-folder-select]")!.focus();
    }
  );
}
// Lista de páginas existentes, com busca.
async function openPagesDialog(): Promise<string | null> {
  return openModal<string>(
    "pages-dialog",
    `<div class="pages-dialog-inner">
      <h2>Abrir página existente</h2>
      <label for="pages-search">Buscar por título ou endereço</label>
      <input id="pages-search" type="search" autocomplete="off" />
      <ul class="pages-list" aria-label="Páginas existentes"></ul>
      <p class="pages-empty" hidden>Nenhuma página encontrada.</p>
      <div class="app-dialog-actions">
        <button type="button" data-cancel>Fechar</button>
      </div>
    </div>`,
    (dialog, finish) => {
      const search = dialog.querySelector<HTMLInputElement>("#pages-search")!;
      const list = dialog.querySelector<HTMLUListElement>(".pages-list")!;
      const empty = dialog.querySelector<HTMLElement>(".pages-empty")!;
      const render = (): void => {
        const query = slugify(search.value) || search.value.trim().toLowerCase();
        const matches = pages.filter((page) =>
          `${slugify(page.title)} ${page.title.toLowerCase()} ${page.slug}`.includes(
            query
          )
        );
        list.replaceChildren();
        for (const page of matches) {
          const item = document.createElement("li");
          const button = document.createElement("button");
          button.type = "button";
          button.className = "pages-item";
          if (page.slug === currentSlug) button.setAttribute("aria-current", "true");
          const title = document.createElement("strong");
          title.textContent = page.title.trim() || "(sem título)";
          const meta = document.createElement("span");
          meta.textContent = `/${page.slug}.html · ${page.published ? "No site" : "Rascunho"}${
            page.slug === currentSlug ? " · aberto agora" : ""
          }`;
          button.append(title, meta);
          button.addEventListener("click", () => finish(page.slug));
          item.append(button);
          list.append(item);
        }
        empty.hidden = matches.length > 0;
      };
      search.addEventListener("input", render);
      dialog
        .querySelector("[data-cancel]")!
        .addEventListener("click", () => finish(null));
      render();
      search.focus();
    }
  );
}
async function readError(response: Response): Promise<string> {
  try {
    const data: { error?: string } = await response.json();
    return data.error ?? `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}
// Não há salvamento automático: o arquivo HTML só é gravado em
// "Publicar página". Aqui apenas se marca o documento como alterado.
function scheduleSave(): void {
  if (isLoadingPage) return;
  if (!currentSlug && !titleInput.value.trim() && !editor.getText().trim()) {
    dirty = false;
    saveStatus.textContent = "Novo documento em branco";
    updatePreview();
    return;
  }
  dirty = true;
  updatePreview();
  saveStatus.textContent = "Alterações ainda não publicadas";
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
function updateCardToolbar(): void {
  activeCardPosition = null;
  activeCardGridPosition = null;
  const { selection } = editor.state;
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    const position = $from.before(depth);
    if (node.type.name === "card") {
      activeCardPosition = position;
    }
    if (node.type.name === "cardGrid") {
      activeCardGridPosition = position;
      break;
    }
  }
  cardToolbar.hidden =
    activeCardPosition === null ||
    activeCardGridPosition === null;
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
    "underline",
    "strike",
    "link",
    "bulletList",
    "orderedList",
    "blockquote",
    "alignLeft",
    "alignCenter",
    "alignRight",
    "alignJustify"
  ];
  for (const action of actions) {
    const button = document.querySelector<HTMLButtonElement>(
      `[data-action="${action}"]`
    );
    if (!button) continue;
    let active = false;
    switch (action) {
      case "alignLeft":
        active = editor.isActive({ textAlign: "left" });
        break;
      case "alignCenter":
        active = editor.isActive({ textAlign: "center" });
        break;
      case "alignRight":
        active = editor.isActive({ textAlign: "right" });
        break;
      case "alignJustify":
        active = editor.isActive({ textAlign: "justify" });
        break;
      default:
        active = editor.isActive(action);
    }
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  }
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
    StarterKit.configure({
      link: false,
      underline: false,
    }),
    Underline,
    Link.configure({
      openOnClick: false,
    }),
    TextAlign.configure({
      types: ["heading", "paragraph"],
    }),
    InfoboxTableResize,
    Image.configure({
      inline: false,
      allowBase64: false
    }),
    ColoredTable.configure({
      resizable: true,
      cellMinWidth: 50,
      lastColumnResizable: false
    }),
    TableRow,
    ColoredTableHeader,
    ColoredTableCell,
    Callout,
    Card,
    CardGrid,
    PhotoGallery,
    Infobox,
    FormattingMarks
  ],
  content: "<p></p>",
  onUpdate: () => {
    scheduleSave();
    updateToolbar();
    updateInfoboxToolbar();
    updateTableToolbar();
    updateCardToolbar();
  },
  onSelectionUpdate: () => {
    updateToolbar();
    updateInfoboxToolbar();
    updateTableToolbar();
    updateCardToolbar();
  },
  editorProps: {
    attributes: {
      class: "tiptap-content",
      spellcheck: "true"
    },
    handleClickOn(view, position, node, nodePosition, event, direct) {
      if (
        direct &&
        node.type.name === "photoGallery" &&
        node.childCount === 0
      ) {
        view.dispatch(
          view.state.tr.setSelection(
            NodeSelection.create(view.state.doc, nodePosition)
          )
        );
        pickGalleryPhotos();
        return true;
      }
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
    console.log("Botão clicado:", action);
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
      case "underline":
        editor.chain().focus().toggleUnderline().run();
        break;
      case "strike":
        editor.chain().focus().toggleStrike().run();
        break;
      case "link": {
        const { from, to, empty } = editor.state.selection;
        const linkActive = editor.isActive("link");
        const previousHref = linkActive
          ? editor.getAttributes("link").href as string | undefined
          : undefined;
        if (empty && !previousHref) {
          console.warn("Selecione o texto que deseja transformar em link.");
          break;
        }
        const overlay = document.createElement("div");
        overlay.className = "link-dialog-overlay";
        const dialog = document.createElement("form");
        dialog.className = "link-dialog";
        const label = document.createElement("label");
        label.textContent = "Endereço do link";
        label.htmlFor = "link-dialog-url";
        const input = document.createElement("input");
        input.id = "link-dialog-url";
        input.type = "url";
        input.placeholder = "https://exemplo.com";
        input.value = previousHref || "";
        input.required = true;
        const actions = document.createElement("div");
        actions.className = "link-dialog-actions";
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Remover link";
        remove.hidden = !previousHref;
        remove.addEventListener("click", () => {
          editor
            .chain()
            .focus()
            .setTextSelection({ from, to })
            .unsetLink()
            .run();
          overlay.remove();
          updateToolbar();
        });
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.textContent = "Cancelar";
        const apply = document.createElement("button");
        apply.type = "submit";
        apply.textContent = "Aplicar link";
        cancel.addEventListener("click", () => overlay.remove());
        dialog.addEventListener("submit", (event) => {
          event.preventDefault();
          const value = input.value.trim();
          if (!value) return;
          const href = /^(https?:\/\/|mailto:|tel:)/i.test(value)
            ? value
            : `https://${value}`;
          editor
            .chain()
            .focus()
            .setTextSelection({ from, to })
            .setLink({ href })
            .run();
          overlay.remove();
          updateToolbar();
        });
        actions.append(remove, cancel, apply);
        dialog.append(label, input, actions);
        overlay.append(dialog);
        document.body.append(overlay);
        input.focus();
        input.select();
        break;
      }
      case "bulletList":
        editor.chain().focus().toggleBulletList().run();
        break;
      case "orderedList":
        editor.chain().focus().toggleOrderedList().run();
        break;
      case "blockquote":
        editor.chain().focus().toggleBlockquote().run();
        break;
      case "alignLeft":
        editor.chain().focus().setTextAlign("left").run();
        break;
      case "alignCenter":
        editor.chain().focus().setTextAlign("center").run();
        break;
      case "alignRight":
        editor.chain().focus().setTextAlign("right").run();
        break;
      case "alignJustify":
        editor.chain().focus().setTextAlign("justify").run();
        break;
    }
    updateToolbar();
  });
});
const formattingMarksButton = getElement(
  "#toggle-formatting-marks",
  HTMLButtonElement
);
formattingMarksButton.addEventListener("click", () => {
  showFormattingMarks = !showFormattingMarks;
  formattingMarksButton.setAttribute(
    "aria-pressed",
    String(showFormattingMarks)
  );
  formattingMarksButton.setAttribute(
    "aria-label",
    showFormattingMarks
      ? "Ocultar caracteres não imprimíveis"
      : "Mostrar caracteres não imprimíveis"
  );
  formattingMarksButton.classList.toggle(
    "is-active",
    showFormattingMarks
  );
  editor.view.dispatch(editor.state.tr.setMeta("formattingMarks", true));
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
  });
});
cardToolbar.querySelectorAll<HTMLButtonElement>(
  "[data-card-action]"
).forEach((button) => {
  button.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });
  button.addEventListener("click", () => {
    if (
      activeCardPosition === null ||
      activeCardGridPosition === null
    ) {
      return;
    }
    const action = button.dataset.cardAction;
    const { state } = editor;
    const card = state.doc.nodeAt(activeCardPosition);
    const grid = state.doc.nodeAt(activeCardGridPosition);
    if (!card || card.type.name !== "card") return;
    if (!grid || grid.type.name !== "cardGrid") return;
    if (action === "add") {
      const newCard = {
        type: "card",
        content: [
          {
            type: "paragraph",
            attrs: { class: "card-category" },
            content: [
              { type: "text", text: "CATEGORIA" }
            ]
          },
          {
            type: "paragraph",
            attrs: { class: "card-institution" },
            content: [
              {
                type: "text",
                text: "Instituição",
                marks: [{ type: "bold" }]
              }
            ]
          }
        ]
      };
      const insertPosition =
        activeCardGridPosition + grid.nodeSize - 1;
      editor
        .chain()
        .focus()
        .insertContentAt(insertPosition, newCard)
        .run();
    }
    if (action === "remove") {
      const gridPosition = activeCardGridPosition;
      const cardPosition = activeCardPosition;
      const currentGrid = editor.state.doc.nodeAt(gridPosition);
      const currentCard = editor.state.doc.nodeAt(cardPosition);
      if (!currentGrid || !currentCard) return;
      if (currentGrid.childCount === 1) {
        editor
          .chain()
          .focus()
          .deleteRange({
            from: gridPosition,
            to: gridPosition + currentGrid.nodeSize
          })
          .run();
      } else {
        editor
          .chain()
          .focus()
          .deleteRange({
            from: cardPosition,
            to: cardPosition + currentCard.nodeSize
          })
          .run();
      }
    }
    updateCardToolbar();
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
      case "merge-cells":
        editor.chain().focus().mergeCells().run();
        break;
      case "split-cell":
        editor.chain().focus().splitCell().run();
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
  <div class="insert-menu-group">
    <button type="button" class="insert-menu-item has-submenu" data-submenu="imagem">
      Imagem <span>›</span>
    </button>
    <div class="insert-submenu" data-submenu-content="imagem" hidden>
      <button type="button" class="insert-menu-item" data-insert="image">Fazer upload do computador</button>
      <button type="button" class="insert-menu-item" data-insert="image-url">Por URL</button>
      <button type="button" class="insert-menu-item" data-insert="media-library">Da biblioteca de imagens</button>
    </div>
  </div>
  <button type="button" class="insert-menu-item" data-insert="table">Tabela</button>
  <div class="insert-menu-group">
    <button type="button" class="insert-menu-item has-submenu" data-submenu="elementos">
      Elementos especiais <span>›</span>
    </button>
    <div class="insert-submenu" data-submenu-content="elementos" hidden>
      <button type="button" class="insert-menu-item" data-insert="infobox">Infobox</button>
      <button type="button" class="insert-menu-item" data-insert="photo-gallery">Galeria de fotos</button>
      <button type="button" class="insert-menu-item" data-insert="card-grid">Grade de cards</button>
    </div>
  </div>
`;
document.querySelector(".toolbar")?.after(insertMenu);
const mediaDialog = document.createElement("dialog");
mediaDialog.className = "media-dialog";
mediaDialog.innerHTML = `
  <div class="media-dialog-header">
    <h2>Biblioteca de mídia</h2>
    <div class="media-dialog-actions">
      <button type="button" data-media-upload>Enviar imagem</button>
      <button type="button" data-media-close aria-label="Fechar">×</button>
    </div>
  </div>
  <p class="media-dialog-description">
  Selecione uma imagem para visualizar, inserir ou excluir.
</p>
<div class="media-library-controls">
  <input
    type="search"
    data-media-search
    placeholder="Buscar por nome..."
    aria-label="Buscar imagens por nome"
  >
  <select data-media-sort aria-label="Ordenar imagens">
    <option value="newest">Mais recentes</option>
    <option value="oldest">Mais antigas</option>
    <option value="name">Nome (A–Z)</option>
    <option value="largest">Maior tamanho</option>
    <option value="smallest">Menor tamanho</option>
  </select>
</div>
<div class="media-rename-form" data-media-rename-form hidden>
  <label for="media-rename-input">Novo nome da imagem</label>
  <input
    id="media-rename-input"
    type="text"
    data-media-rename-input
    maxlength="100"
    placeholder="Ex.: fachada-casa-cultura"
  >
  <div class="media-rename-actions">
    <button type="button" data-media-rename-save>Salvar nome</button>
    <button type="button" data-media-rename-cancel>Cancelar</button>
  </div>
</div>
<div class="media-library-grid" data-media-grid></div>
  <p class="media-library-status" data-media-status></p>
`;
document.body.append(mediaDialog);
const mediaPreviewDialog = document.createElement("dialog");
mediaPreviewDialog.className = "media-preview-dialog";
mediaPreviewDialog.innerHTML = `
  <div class="media-preview-header">
    <span data-preview-name></span>
    <div class="media-preview-actions">
      <button type="button" data-preview-insert>Inserir no documento</button>
      <button type="button" data-preview-close>Fechar</button>
    </div>
  </div>
  <img data-preview-image alt="Visualização da imagem">
  <p data-preview-info></p>
`;
document.body.append(mediaPreviewDialog);
const mediaPreviewImage =
  mediaPreviewDialog.querySelector<HTMLImageElement>(
    "[data-preview-image]"
  )!;
const mediaPreviewName =
  mediaPreviewDialog.querySelector<HTMLSpanElement>(
    "[data-preview-name]"
  )!;
const mediaPreviewInfo =
  mediaPreviewDialog.querySelector<HTMLParagraphElement>(
    "[data-preview-info]"
  )!;
let selectedPreviewItem: {
  name: string;
  url: string;
} | null = null;
mediaPreviewDialog
  .querySelector<HTMLButtonElement>("[data-preview-insert]")!
  .addEventListener("click", () => {
    if (!selectedPreviewItem) return;
    editor
      .chain()
      .focus()
      .setImage({
        src: selectedPreviewItem.url,
        alt: selectedPreviewItem.name
      })
      .run();
    mediaPreviewDialog.close();
    mediaDialog.close();
    updatePreview();
    updateToolbar();
  });
mediaPreviewDialog
  .querySelector<HTMLButtonElement>("[data-preview-close]")!
  .addEventListener("click", () => {
    mediaPreviewDialog.close();
  });
const mediaGrid =
  mediaDialog.querySelector<HTMLDivElement>("[data-media-grid]")!;
const mediaStatus =
  mediaDialog.querySelector<HTMLParagraphElement>("[data-media-status]")!;
const mediaSearch =
  mediaDialog.querySelector<HTMLInputElement>("[data-media-search]")!;
const mediaSort =
  mediaDialog.querySelector<HTMLSelectElement>("[data-media-sort]")!;
const mediaRenameForm =
  mediaDialog.querySelector<HTMLDivElement>("[data-media-rename-form]")!;
const mediaRenameInput =
  mediaDialog.querySelector<HTMLInputElement>("[data-media-rename-input]")!;
const mediaRenameSave =
  mediaDialog.querySelector<HTMLButtonElement>("[data-media-rename-save]")!;
const mediaRenameCancel =
  mediaDialog.querySelector<HTMLButtonElement>("[data-media-rename-cancel]")!;
let mediaItemToRename: { name: string; url: string } | null = null;
mediaRenameCancel.addEventListener("click", () => {
  mediaRenameForm.hidden = true;
  mediaRenameInput.value = "";
  mediaItemToRename = null;
  mediaStatus.textContent = "";
});
mediaRenameSave.addEventListener("click", async () => {
  if (!mediaItemToRename) return;
  const newName = mediaRenameInput.value.trim();
  if (!newName) {
    mediaStatus.textContent = "Informe um nome para a imagem.";
    mediaRenameInput.focus();
    return;
  }
  try {
    mediaRenameSave.disabled = true;
    mediaStatus.textContent = "Renomeando imagem...";
    // O servidor atualiza as páginas salvas: grava o que está pendente antes.
    const response = await fetch(
      `/api/media/${encodeURIComponent(mediaItemToRename.name)}/rename`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ name: newName })
      }
    );
    const result: {
      success?: boolean;
      filename?: string;
      url?: string;
      error?: string;
    } = await response.json();
    if (!response.ok || !result.url) {
      mediaStatus.textContent =
        result.error ?? "Não foi possível renomear a imagem.";
      return;
    }
    const oldUrl = mediaItemToRename.url;
    await syncKnownTimestamp();
    const transaction = editor.state.tr;
    editor.state.doc.descendants((node, position) => {
      if (
        node.type.name === "image" &&
        node.attrs.src === oldUrl
      ) {
        transaction.setNodeMarkup(position, undefined, {
          ...node.attrs,
          src: result.url
        });
      }
    });
    if (transaction.docChanged) {
      editor.view.dispatch(transaction);
    }
    const renamedFilename = result.filename;
    mediaRenameForm.hidden = true;
    mediaRenameInput.value = "";
    mediaItemToRename = null;
    await openMediaLibrary();
    mediaStatus.textContent = renamedFilename
      ? `Imagem renomeada para ${renamedFilename}.`
      : "Imagem renomeada.";
  } catch (error) {
    mediaStatus.textContent =
      error instanceof Error
        ? error.message
        : "Não foi possível renomear a imagem.";
  } finally {
    mediaRenameSave.disabled = false;
  }
});
function updateMediaLibraryView(): void {
  const cards = Array.from(
    mediaGrid.querySelectorAll<HTMLDivElement>(".media-library-card")
  );
  const query = mediaSearch.value.trim().toLowerCase();
  const sortBy = mediaSort.value;
  cards.sort((a, b) => {
    if (sortBy === "name") {
      return (a.dataset.mediaName ?? "").localeCompare(
        b.dataset.mediaName ?? "",
        "pt-BR"
      );
    }
    if (sortBy === "largest") {
      return Number(b.dataset.mediaSize) - Number(a.dataset.mediaSize);
    }
    if (sortBy === "smallest") {
      return Number(a.dataset.mediaSize) - Number(b.dataset.mediaSize);
    }
    const dateA = Date.parse(a.dataset.mediaUpdated ?? "");
    const dateB = Date.parse(b.dataset.mediaUpdated ?? "");
    return sortBy === "oldest" ? dateA - dateB : dateB - dateA;
  });
  let visible = 0;
  for (const card of cards) {
    const name = card.dataset.mediaName ?? "";
    const matches = name.includes(query);
    card.hidden = !matches;
    if (matches) visible++;
    mediaGrid.append(card);
  }
  mediaStatus.textContent = query
    ? `${visible} de ${cards.length} imagem(ns) encontrada(s).`
    : `${cards.length} imagem(ns) na biblioteca.`;
}
mediaSearch.addEventListener("input", updateMediaLibraryView);
mediaSort.addEventListener("change", updateMediaLibraryView);
mediaDialog
  .querySelector<HTMLButtonElement>("[data-media-close]")!
  .addEventListener("click", () => {
    mediaDialog.close();
  });
mediaDialog
  .querySelector<HTMLButtonElement>("[data-media-upload]")!
  .addEventListener("click", () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/jpeg,image/png,image/webp,image/gif";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        mediaStatus.textContent = "Enviando imagem...";
        await uploadImageFile(file);
        await openMediaLibrary();
        mediaStatus.textContent = "Imagem enviada. Selecione-a para inserir no documento.";
      } catch (error) {
        console.error("Erro ao enviar imagem à biblioteca:", error);
        mediaStatus.textContent =
          error instanceof Error
            ? error.message
            : "Não foi possível enviar a imagem.";
      }
    });
    input.click();
  });
function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
async function openMediaLibrary(): Promise<void> {
  if (!mediaDialog.open) {
    mediaDialog.showModal();
  }
  mediaGrid.replaceChildren();
  mediaStatus.textContent = "Carregando imagens...";
  try {
    const response = await fetch("/api/media");
    const result: {
      media?: Array<{
        name: string;
        url: string;
        size: number;
        updatedAt: string;
      }>;
      error?: string;
    } = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "Não foi possível carregar a biblioteca.");
    }
    const media = result.media ?? [];
    if (media.length === 0) {
      mediaStatus.textContent = "A biblioteca ainda não contém imagens.";
      return;
    }
    for (const item of media) {
      const card = document.createElement("div");
      card.className = "media-library-card";
      card.dataset.mediaName = item.name.toLowerCase();
      card.dataset.mediaSize = String(item.size);
      card.dataset.mediaUpdated = item.updatedAt;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "media-library-item";
      button.title = `Inserir ${item.name}`;
      const image = document.createElement("img");
      image.src = item.url;
      image.alt = item.name;
      image.loading = "lazy";
      const filename = document.createElement("span");
      filename.textContent = item.name;
      button.append(image, filename);
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "media-library-delete";
      deleteButton.textContent = "Excluir";
      deleteButton.title = `Excluir ${item.name}`;
      const renameButton = document.createElement("button");
      renameButton.type = "button";
      renameButton.className = "media-library-rename";
      renameButton.textContent = "Renomear";
      renameButton.title = `Renomear ${item.name}`;
      card.append(button, renameButton, deleteButton);
      renameButton.addEventListener("mousedown", (event) => {
        event.preventDefault();
      });
      renameButton.addEventListener("click", () => {
        mediaItemToRename = {
          name: item.name,
          url: item.url
        };
        mediaRenameInput.value = item.name.replace(/\.[^.]+$/, "");
        mediaRenameForm.hidden = false;
        mediaRenameInput.focus();
        mediaStatus.textContent = `Renomeando: ${item.name}`;
      });
      deleteButton.addEventListener("mousedown", (event) => {
        event.preventDefault();
      });
      deleteButton.addEventListener("click", async () => {
        const currentHtml = editor.getHTML();
        if (currentHtml.includes(item.url)) {
          mediaStatus.textContent =
            "Esta imagem está sendo usada no documento aberto e não pode ser excluída.";
          return;
        }
        const confirmed = await confirmDialog({
          title: "Excluir imagem",
          message: `Excluir permanentemente “${item.name}”? Esta ação não pode ser desfeita.`,
          confirmLabel: "Excluir",
          danger: true
        });
        if (!confirmed) return;
        try {
          const response = await fetch(
            `/api/media/${encodeURIComponent(item.name)}`,
            { method: "DELETE" }
          );
          const result: { error?: string } = await response.json();
          if (!response.ok) {
            throw new Error(result.error || "Não foi possível excluir a imagem.");
          }
          await openMediaLibrary();
        } catch (error) {
          console.error("Erro ao excluir imagem:", error);
          mediaStatus.textContent =
            error instanceof Error
              ? error.message
              : "Não foi possível excluir a imagem.";
        }
      });
      button.addEventListener("click", () => {
        selectedPreviewItem = {
          name: item.name,
          url: item.url
        };
        mediaPreviewName.textContent = item.name;
        mediaPreviewImage.src = item.url;
        mediaPreviewImage.alt = item.name;
        mediaPreviewInfo.textContent = `Tamanho do arquivo: ${formatFileSize(item.size)}. Carregando dimensões...`;
        mediaPreviewImage.onload = () => {
          mediaPreviewInfo.textContent =
            `${mediaPreviewImage.naturalWidth} × ${mediaPreviewImage.naturalHeight} px · ${formatFileSize(item.size)}`;
        };
        mediaPreviewImage.onerror = () => {
          mediaPreviewInfo.textContent =
            `Não foi possível carregar a imagem · ${formatFileSize(item.size)}`;
        };
        mediaPreviewDialog.showModal();
      });
      mediaGrid.append(card);
    }
    updateMediaLibraryView();
  } catch (error) {
    console.error("Erro ao carregar a biblioteca:", error);
    mediaStatus.textContent =
      error instanceof Error
        ? error.message
        : "Não foi possível carregar a biblioteca.";
  }
}
const insertMenuButton = document.querySelector<HTMLButtonElement>(
  "#insert-menu-button"
);
insertMenuButton?.addEventListener("click", () => {
  insertMenu.hidden = !insertMenu.hidden;
  if (!insertMenu.hidden) {
    const buttonRect = insertMenuButton.getBoundingClientRect();
    insertMenu.style.top = `${buttonRect.bottom}px`;
    insertMenu.style.left = `${buttonRect.left}px`;
  }
  insertMenuButton.setAttribute(
    "aria-expanded",
    String(!insertMenu.hidden)
  );
});
insertMenu.querySelectorAll<HTMLButtonElement>("[data-submenu]").forEach((button) => {
  const showSubmenu = () => {
    const name = button.dataset.submenu;
    const submenu = insertMenu.querySelector<HTMLElement>(
      `[data-submenu-content="${name}"]`
    );
    if (!submenu) return;
    insertMenu.querySelectorAll<HTMLElement>(".insert-submenu").forEach((item) => {
      item.hidden = true;
    });
    submenu.hidden = false;
  };
  const group = button.closest(".insert-menu-group");
  group?.addEventListener("mouseenter", showSubmenu);
  group?.addEventListener("mouseleave", () => {
    const submenu = group.querySelector<HTMLElement>(".insert-submenu");
    if (submenu) submenu.hidden = true;
  });
});
document.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (
    !insertMenu.contains(target) &&
    !insertMenuButton?.contains(target)
  ) {
    insertMenu.hidden = true;
    insertMenuButton?.setAttribute("aria-expanded", "false");
    insertMenu.querySelectorAll<HTMLElement>(".insert-submenu").forEach((item) => {
      item.hidden = true;
    });
  }
});
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
async function imageMimeType(file: File): Promise<string> {
  if (IMAGE_TYPES.includes(file.type)) return file.type;
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
      (byte, index) => bytes[index] === byte
    )
  ) {
    return "image/png";
  }
  const signature = new TextDecoder().decode(bytes);
  if (signature.startsWith("GIF87a") || signature.startsWith("GIF89a")) {
    return "image/gif";
  }
  if (signature.slice(0, 4) === "RIFF" && signature.slice(8, 12) === "WEBP") {
    return "image/webp";
  }
  throw new Error(`“${file.name}”: selecione uma imagem JPG, PNG, WebP ou GIF.`);
}
async function uploadImageFile(file: File): Promise<string> {
  if (file.size > 8 * 1024 * 1024) {
    throw new Error(`“${file.name}”: a imagem deve ter no máximo 8 MB.`);
  }
  const type = await imageMimeType(file);
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Não foi possível ler a imagem."));
        return;
      }
      resolve(reader.result.split(",")[1] ?? "");
    };
    reader.onerror = () => reject(new Error("Erro ao ler o arquivo."));
    reader.readAsDataURL(file);
  });
  const response = await fetch("/api/media", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, data: base64 })
  });
  const result = await response.json();
  if (!response.ok || typeof result.url !== "string") {
    throw new Error(result.error || "Falha ao enviar a imagem.");
  }
  return result.url;
}
// Galeria que contém a seleção atual (ou null).
function findActiveGallery(): { node: ProseMirrorNode; pos: number } | null {
  const { selection } = editor.state;
  if (
    selection instanceof NodeSelection &&
    selection.node.type.name === "photoGallery"
  ) {
    return { node: selection.node, pos: selection.from };
  }
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name === "photoGallery") {
      return { node: $from.node(depth), pos: $from.before(depth) };
    }
  }
  return null;
}
// Insere fotos: se o cursor está numa galeria, acrescenta ao final dela;
// senão cria uma galeria já com as fotos (nunca uma galeria vazia, em que
// não seria possível digitar nem inserir nada).
function insertGalleryImages(images: { src: string; alt: string }[]): void {
  const nodes = images.map(({ src, alt }) => ({
    type: "image",
    attrs: { src, alt }
  }));
  const active = findActiveGallery();
  if (active) {
    editor
      .chain()
      .focus()
      .insertContentAt(active.pos + active.node.nodeSize - 1, nodes)
      .run();
  } else {
    editor
      .chain()
      .focus()
      .insertContent([{ type: "photoGallery", content: nodes }, { type: "paragraph" }])
      .run();
  }
}
function captureEditorSelection(): () => void {
  const bookmark = editor.state.selection.getBookmark();
  return () => {
    const state = editor.state;
    editor.view.dispatch(state.tr.setSelection(bookmark.resolve(state.doc)));
  };
}
function pickGalleryPhotos(): void {
  const restoreSelection = captureEditorSelection();
  const input = document.createElement("input");
  input.type = "file";
  input.multiple = true;
  input.accept = IMAGE_TYPES.join(",");
  input.addEventListener("change", async () => {
    const files = [...(input.files ?? [])];
    if (files.length === 0) return;
    const uploaded: { src: string; alt: string }[] = [];
    try {
      for (const [index, file] of files.entries()) {
        saveStatus.textContent = `Enviando foto ${index + 1} de ${files.length}...`;
        uploaded.push({ src: await uploadImageFile(file), alt: file.name });
      }
    } catch (error) {
      console.error("Erro ao enviar fotos da galeria:", error);
      notify(
        error instanceof Error ? error.message : "Não foi possível enviar as fotos."
      );
    }
    saveStatus.textContent = "Salvando...";
    if (uploaded.length > 0) {
      try {
        restoreSelection();
        insertGalleryImages(uploaded);
        updatePreview();
        updateToolbar();
      } catch (error) {
        console.error("Falha ao restaurar a posição da galeria:", error);
        notify("As fotos foram enviadas, mas não foi possível restaurar o cursor para inseri-las.");
      }
    }
  });
  input.click();
}
insertMenu.querySelectorAll<HTMLButtonElement>("[data-insert]").forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.dataset.insert;
    switch (action) {
      case "photo-gallery": {
        insertMenu.hidden = true;
        pickGalleryPhotos();
        break;
      }
      case "image-url": {
        const overlay = document.createElement("div");
        overlay.className = "link-dialog-overlay";
        const dialog = document.createElement("form");
        dialog.className = "link-dialog";
        const title = document.createElement("h2");
        title.textContent = "Inserir imagem por URL";
        const label = document.createElement("label");
        label.textContent = "Endereço da imagem";
        label.htmlFor = "image-url-input";
        const input = document.createElement("input");
        input.id = "image-url-input";
        input.type = "url";
        input.placeholder = "https://exemplo.com/imagem.jpg";
        input.required = true;
        const actions = document.createElement("div");
        actions.className = "link-dialog-actions";
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.textContent = "Cancelar";
        cancel.addEventListener("click", () => overlay.remove());
        const insert = document.createElement("button");
        insert.type = "submit";
        insert.textContent = "Inserir imagem";
        actions.append(cancel, insert);
        dialog.append(title, label, input, actions);
        overlay.append(dialog);
        document.body.append(overlay);
        dialog.addEventListener("submit", (event) => {
          event.preventDefault();
          const url = input.value.trim();
          if (!/^https?:\/\/\S+$/i.test(url)) {
            notify("Informe um endereço iniciado por http:// ou https://.");
            return;
          }
          editor.chain().focus().setImage({ src: url }).run();
          overlay.remove();
          updatePreview();
          updateToolbar();
        });
        input.focus();
        insertMenu.hidden = true;
        break;
      }
      case "media-library":
        void openMediaLibrary();
        insertMenu.hidden = true;
        break;
      case "image": {
        const restoreSelection = captureEditorSelection();
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/jpeg,image/png,image/webp,image/gif";
        input.addEventListener("change", async () => {
          const file = input.files?.[0];
          if (!file) return;
          try {
            saveStatus.textContent = "Enviando imagem...";
            const src = await uploadImageFile(file);
            restoreSelection();
            editor
              .chain()
              .focus()
              .setImage({ src, alt: file.name })
              .run();
            updatePreview();
            updateToolbar();
          } catch (error) {
            console.error("Erro ao inserir imagem:", error);
            notify(error instanceof Error ? error.message : "Não foi possível inserir a imagem.");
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
      case "card":
        editor.chain().focus().insertContent({
          type: "card",
          content: [
            {
              type: "paragraph",
              attrs: { class: "card-category" },
              content: [
                {
                  type: "text",
                  text: "CATEGORIA"
                }
              ]
            },
            {
              type: "paragraph",
              attrs: { class: "card-institution" },
              content: [
                {
                  type: "text",
                  text: "Instituição",
                  marks: [{ type: "bold" }]
                }
              ]
            }
          ]
        }).run();
        break;
      case "card-grid":
        editor.chain().focus().insertContent({
          type: "cardGrid",
          content: [
            {
              type: "card",
              content: [
                {
                  type: "paragraph",
                  attrs: { class: "card-category" },
                  content: [{ type: "text", text: "CATEGORIA" }]
                },
                {
                  type: "paragraph",
                  attrs: { class: "card-institution" },
                  content: [
                    {
                      type: "text",
                      text: "Instituição",
                      marks: [{ type: "bold" }]
                    }
                  ]
                }
              ]
            }
          ]
        }).run();
        break;
      case "infobox":
        editor.chain().focus().insertContent({
          type: "infobox",
          content: [
            {
              type: "heading",
              attrs: { level: 3 },
              content: [
                { type: "text", text: "Título da informação" }
              ]
            },
            {
              type: "table",
              content: [
                {
                  type: "tableRow",
                  content: [
                    {
                      type: "tableHeader",
                      content: [
                        {
                          type: "paragraph",
                          content: [{ type: "text", text: "Campo" }]
                        }
                      ]
                    },
                    {
                      type: "tableHeader",
                      content: [
                        {
                          type: "paragraph",
                          content: [{ type: "text", text: "Informação" }]
                        }
                      ]
                    }
                  ]
                },
                {
                  type: "tableRow",
                  content: [
                    {
                      type: "tableCell",
                      content: [
                        {
                          type: "paragraph",
                          content: [{ type: "text", text: "Nome" }]
                        }
                      ]
                    },
                    {
                      type: "tableCell",
                      content: [
                        {
                          type: "paragraph",
                          content: [{ type: "text", text: "Escreva aqui" }]
                        }
                      ]
                    }
                  ]
                },
                {
                  type: "tableRow",
                  content: [
                    {
                      type: "tableCell",
                      content: [
                        {
                          type: "paragraph",
                          content: [{ type: "text", text: "Descrição" }]
                        }
                      ]
                    },
                    {
                      type: "tableCell",
                      content: [
                        {
                          type: "paragraph",
                          content: [{ type: "text", text: "Escreva aqui" }]
                        }
                      ]
                    }
                  ]
                }
              ]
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
// Compatibilidade com rascunhos antigos em texto simples.
function contentToHtml(raw: string): string {
  const content = raw.trim();
  if (content.startsWith("<") && content.includes(">")) return content;
  if (!content) return "<p></p>";
  return content
    .split("\n")
    .map(
      (line) =>
        `<p>${line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") || "<br>"}</p>`
    )
    .join("");
}
// Depois que o servidor altera a página aberta (ex.: renomear imagem).
async function syncKnownTimestamp(): Promise<void> {
  if (!currentSlug) return;
  try {
    const response = await fetch(`/api/pages/${encodeSlug(currentSlug)}`, {
      cache: "no-store"
    });
    if (response.ok) {
      const page: LoadedPage = await response.json();
      knownUpdatedAt = page.updatedAt;
    }
  } catch (error) {
    console.error("Falha ao atualizar a página:", error);
  }
}
function setEditingEnabled(enabled: boolean): void {
  editor.setEditable(enabled);
  titleInput.disabled = !enabled;
  modePreviewButton.disabled = !enabled;
  renderPageList();
}
function rememberPage(slug: string | null): void {
  const url = new URL(window.location.href);
  if (slug) {
    url.searchParams.set("pagina", slug);
    localStorage.setItem("aeca:pagina", slug);
  } else {
    url.searchParams.delete("pagina");
  }
  window.history.replaceState(null, "", url);
}
async function openPage(slug: string): Promise<void> {
  saveStatus.textContent = "Carregando...";
  isLoadingPage = true;
  try {
    const response = await fetch(`/api/pages/${encodeSlug(slug)}`, {
      cache: "no-store"
    });
    if (!response.ok) throw new Error(await readError(response));
    const page: LoadedPage = await response.json();
    currentSlug = page.slug;
    knownUpdatedAt = page.updatedAt;
    dirty = false;
    titleInput.value = page.title;
    pagePublished.checked = page.published;
    setEditingEnabled(true);
    editor.commands.setContent(contentToHtml(page.content), {
      emitUpdate: false
    });
    saveStatus.textContent = "Arquivo carregado";
    rememberPage(page.slug);
  } catch (error) {
    console.error("Falha ao carregar a página:", error);
    saveStatus.textContent = "Erro ao carregar";
    notify(error instanceof Error ? error.message : "Não foi possível abrir a página.");
  } finally {
    isLoadingPage = false;
  }
  renderPageList();
  updatePreview();
  updateToolbar();
}
// Documento HTML em branco, ainda sem arquivo no projeto.
function startBlankDocument(): void {
  isLoadingPage = true;
  currentSlug = null;
  knownUpdatedAt = null;
  dirty = false;
  titleInput.value = "";
  pagePublished.checked = false;
  editor.commands.setContent("<p></p>", { emitUpdate: false });
  isLoadingPage = false;
  setEditingEnabled(true);
  setMode("edit");
  rememberPage(null);
  saveStatus.textContent = "Novo documento em branco";
  updatePreview();
  updateToolbar();
}
async function refreshPages(): Promise<void> {
  const response = await fetch("/api/pages", { cache: "no-store" });
  if (!response.ok) throw new Error(await readError(response));
  const data: { pages: PageSummary[] } = await response.json();
  pages = data.pages;
  renderPageList();
}
// Pede confirmação antes de descartar alterações ainda não publicadas.
async function confirmDiscardChanges(action: string): Promise<boolean> {
  if (!dirty) return true;
  return confirmDialog({
    title: "Alterações não publicadas",
    message: `Há alterações que ainda não foram gravadas em HTML. ${action} e descartá-las?`,
    confirmLabel: "Descartar",
    danger: true
  });
}
async function chooseAndOpenPage(): Promise<void> {
  try {
    await refreshPages();
    const slug = await openPagesDialog();
    if (!slug) return;
    if (slug === currentSlug && !dirty) return;
    if (!(await confirmDiscardChanges("Abrir outra página"))) return;
    await openPage(slug);
  } catch (error) {
    console.error("Falha ao carregar as páginas existentes:", error);
    notify(error instanceof Error ? error.message : "Não foi possível carregar as páginas existentes.");
  }
}
async function createPage(): Promise<void> {
  clearNotice();
  if (!(await confirmDiscardChanges("Criar um novo documento"))) return;
  startBlankDocument();
  titleInput.focus();
}
// Documento HTML completo, gerado pelo mesmo renderer do site público.
function buildDocumentHtml(slug: string, title: string, content: string): string {
  const current: PageRecord = { slug, title, content, published: true };
  const publishedPages: PageRecord[] = pages
    .filter((page) => page.slug !== slug && page.published)
    .map((page) => ({ ...page, content: "", updatedAt: undefined }));
  publishedPages.push(current);
  return renderPageDocument(current, {
    pages: publishedPages,
    stylesheet: { href: "/src/site/style.css" }
  });
}
// Escolhe título, nome do arquivo e pasta. Devolve null se cancelado.
async function chooseDocumentLocation(): Promise<{ slug: string; title: string } | null> {
  let title = titleInput.value.trim();
  if (currentSlug) return { slug: currentSlug, title };
  const choice = await openLocationDialog({ mode: "create", title });
  if (!choice) return null;
  title = choice.title;
  const folder = await choosePageFolder("");
  if (folder === null) return null;
  const folderSlug = folder
    .split("/")
    .filter(Boolean)
    .map((segment) => slugify(segment));
  if (folderSlug.some((segment) => !segment)) {
    throw new Error("Não foi possível converter essa pasta em um endereço de página válido.");
  }
  const slug = joinSlug(folderSlug.join("/"), choice.slug);
  if (!isValidSlug(slug)) {
    throw new Error("Essa pasta é profunda demais ou reservada para o endereço de uma página.");
  }
  return { slug, title };
}
// Grava o documento como HTML no local escolhido, com status publicado.
let publishing = false;
async function publishPage(): Promise<void> {
  if (publishing || isLoadingPage) return;
  publishing = true;
  clearNotice();
  try {
    const location = await chooseDocumentLocation();
    if (!location) return;
    const { slug, title } = location;
    const content = editor.getHTML();
    const overwrite = slug === currentSlug;
    if (!overwrite && pages.some((page) => page.slug === slug)) {
      notify("Já existe uma página com esse endereço. Escolha outra pasta ou outro nome.");
      return;
    }
    saveStatus.textContent = "Publicando...";
    const response = await fetch(
      overwrite ? `/api/pages/${encodeSlug(slug)}` : "/api/pages",
      {
        method: overwrite ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(overwrite ? { expectedUpdatedAt: knownUpdatedAt } : { slug }),
          title,
          content,
          published: true,
          documentHtml: buildDocumentHtml(slug, title, content)
        })
      }
    );
    if (!response.ok) {
      saveStatus.textContent = "Erro ao publicar";
      notify(await readError(response));
      return;
    }
    const result: { page: LoadedPage } = await response.json();
    currentSlug = result.page.slug;
    knownUpdatedAt = result.page.updatedAt;
    titleInput.value = title;
    pagePublished.checked = true;
    dirty = false;
    rememberPage(currentSlug);
    await refreshPages();
    saveStatus.textContent = "Publicado";
    updatePreview();
  } catch (error) {
    console.error("Falha ao publicar a página:", error);
    saveStatus.textContent = "Erro ao publicar";
    notify(error instanceof Error ? error.message : "Não foi possível publicar a página.");
  } finally {
    publishing = false;
    renderPageList();
  }
}
async function deletePage(): Promise<void> {
  if (!currentSlug) return;
  const slug = currentSlug;
  if (
    !(await confirmDialog({
      title: "Excluir página",
      message: `Excluir permanentemente o arquivo /${slug}.html (“${titleInput.value.trim() || "Documento sem título"}”)? Será possível recuperar pelo histórico do projeto.`,
      confirmLabel: "Excluir",
      danger: true
    }))
  ) {
    return;
  }
  try {
    const response = await fetch(`/api/pages/${encodeSlug(slug)}`, {
      method: "DELETE"
    });
    if (!response.ok) {
      notify(await readError(response));
      return;
    }
    await refreshPages();
    startBlankDocument();
    saveStatus.textContent = "Página excluída";
  } catch (error) {
    console.error("Falha ao excluir a página:", error);
    notify("Não foi possível excluir a página.");
  }
}
// Prévia = o mesmo renderer e o mesmo CSS do site publicado, em um iframe
// isolado dos estilos do editor.
function renderPreview(): void {
  const previewSlug =
    currentSlug ?? (slugify(titleInput.value) || "novo-documento");
  const current: PageRecord = {
    slug: previewSlug,
    title: titleInput.value,
    content: editor.getHTML(),
    published: pagePublished.checked
  };
  const publishedPages: PageRecord[] = pages
    .filter((page) => page.slug !== previewSlug && page.published)
    .map((page) => ({ ...page, content: "", updatedAt: undefined }));
  if (current.published) publishedPages.push(current);
  previewFrame.srcdoc = renderPageDocument(current, {
    pages: publishedPages,
    stylesheet: { inline: siteCss },
    preview: true
  });
  const address = current.slug === HOME_SLUG ? "/" : pageHref(current.slug);
  previewNote.textContent = current.published
    ? `Prévia exata de ${address}, como será publicada.`
    : `Prévia de ${address}. Esta página ainda não foi publicada: use Arquivo → Publicar página.`;
}
function setMode(next: "edit" | "preview"): void {
  mode = next;
  const preview = next === "preview";
  document.querySelector<HTMLElement>(".toolbar")!.hidden = preview;
  document.querySelector<HTMLElement>(".editor-workspace")!.hidden = preview;
  previewSection.hidden = !preview;
  modeEditButton.setAttribute("aria-pressed", String(!preview));
  modePreviewButton.setAttribute("aria-pressed", String(preview));
  if (preview) renderPreview();
  else editor.commands.focus();
}
pageOpenButton.addEventListener("click", () => void chooseAndOpenPage());
pageNewButton.addEventListener("click", () => void createPage());
pageDeleteButton.addEventListener("click", () => void deletePage());
pagePublishButton.addEventListener("click", () => void publishPage());
function setFileMenuOpen(open: boolean): void {
  fileMenuPanel.hidden = !open;
  fileMenuButton.setAttribute("aria-expanded", String(open));
  if (!open) return;

  const buttonRect = fileMenuButton.getBoundingClientRect();
  const panelRect = fileMenuPanel.getBoundingClientRect();
  const left = Math.max(
    8,
    Math.min(buttonRect.left, window.innerWidth - panelRect.width - 8)
  );
  const belowTop = buttonRect.bottom + 6;
  const top =
    belowTop + panelRect.height <= window.innerHeight - 8
      ? belowTop
      : Math.max(8, buttonRect.top - panelRect.height - 6);
  fileMenuPanel.style.left = `${left}px`;
  fileMenuPanel.style.top = `${top}px`;
}
fileMenuButton.addEventListener("click", () => {
  setFileMenuOpen(fileMenuPanel.hidden === true);
});
fileMenuPanel.addEventListener("click", (event) => {
  if ((event.target as Element).closest("button")) {
    setFileMenuOpen(false);
  }
});
const closeFileMenuOnEscape = (event: KeyboardEvent): void => {
  if (event.key === "Escape") {
    setFileMenuOpen(false);
    fileMenuButton.focus();
  }
};
fileMenuPanel.addEventListener("keydown", closeFileMenuOnEscape);
fileMenuButton.addEventListener("keydown", closeFileMenuOnEscape);
document.addEventListener("click", (event) => {
  const target = event.target;
  if (
    target instanceof globalThis.Node &&
    !fileMenuPanel.contains(target) &&
    !fileMenuButton.contains(target)
  ) {
    setFileMenuOpen(false);
  }
});
pageNoticeClose.addEventListener("click", clearNotice);
modeEditButton.addEventListener("click", () => setMode("edit"));
modePreviewButton.addEventListener("click", () => setMode("preview"));
window.addEventListener("beforeunload", (event) => {
  if (dirty) event.preventDefault();
});
window.addEventListener("keydown", (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === "s") {
    event.preventDefault();
    void publishPage();
  } else if (key === "o") {
    event.preventDefault();
    void chooseAndOpenPage();
  } else if (key === "n") {
    event.preventDefault();
    void createPage();
  }
});
async function initialize(): Promise<void> {
  saveStatus.textContent = "Carregando...";
  setEditingEnabled(false);
  try {
    await refreshPages();
  } catch (error) {
    console.error("Falha ao listar as páginas:", error);
    saveStatus.textContent = "Erro ao carregar (o servidor do editor está ativo?)";
    return;
  }
  const wanted = new URL(window.location.href).searchParams.get("pagina");
  const requested = pages.find((page) => page.slug === wanted);
  if (requested) await openPage(requested.slug);
  else startBlankDocument();
}
void initialize();
