import { Extension, mergeAttributes } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { TableMap } from "@tiptap/pm/tables";
import { createColGroup, Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";

export const ColoredTable = Table.extend({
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
  renderHTML({ node, HTMLAttributes }) {
    const { colgroup, tableWidth, tableMinWidth } = createColGroup(
      node,
      this.options.cellMinWidth
    );
    return [
      "table",
      mergeAttributes(HTMLAttributes, {
        style: HTMLAttributes.style ||
          (tableWidth ? `width: ${tableWidth}` : `min-width: ${tableMinWidth}`),
        "data-header-background":
          HTMLAttributes["data-header-background"] || "#eee4da",
        "data-body-background":
          HTMLAttributes["data-body-background"] || "#fffdf9"
      }),
      colgroup,
      ["tbody", 0]
    ];
  }
});

function parseColumnWidth(element: HTMLElement): number[] | null {
  const ownWidth = element.getAttribute("colwidth");
  if (ownWidth && /^\d+(,\d+)*$/.test(ownWidth)) {
    return ownWidth.split(",").map(Number);
  }

  const row = element.parentElement;
  const table = element.closest("table");
  if (!row || !table) return null;
  const cells = Array.from(row.children) as HTMLTableCellElement[];
  const index = cells.indexOf(element as HTMLTableCellElement);
  if (index < 0) return null;
  const columnIndex = cells
    .slice(0, index)
    .reduce((count, cell) => count + cell.colSpan, 0);
  const span = (element as HTMLTableCellElement).colSpan;
  const columns = Array.from(
    table.querySelectorAll(":scope > colgroup > col")
  ).slice(columnIndex, columnIndex + span) as HTMLTableColElement[];
  const widths = columns.map((column) =>
    Number.parseInt(
      column.getAttribute("width") || column.style.width || "",
      10
    )
  );
  if (
    widths.length === span &&
    widths.every((width) => Number.isFinite(width) && width > 0)
  ) {
    return widths;
  }
  const width = columns[0]?.getAttribute("width") ||
    columns[0]?.style.width ||
    "";
  const parsedWidth = Number.parseInt(width, 10);
  return Number.isFinite(parsedWidth) && parsedWidth > 0
    ? [parsedWidth]
    : null;
}

function findTablePosition(
  view: EditorView,
  table: HTMLTableElement,
  cell: HTMLTableCellElement
): number {
  let position = -1;
  view.state.doc.descendants((node, pos) => {
    if (node.type.name !== "table") return true;
    const nodeDom = view.nodeDOM(pos);
    if (
      nodeDom === table ||
      (nodeDom instanceof Node && nodeDom.contains(table))
    ) {
      position = pos;
      return false;
    }
    return true;
  });
  if (position >= 0) return position;

  try {
    const resolved = view.state.doc.resolve(view.posAtDOM(cell, 0));
    for (let depth = resolved.depth; depth > 0; depth--) {
      if (resolved.node(depth).type.name === "table") {
        return resolved.before(depth);
      }
    }
  } catch (error) {
    console.error("Não foi possível localizar a tabela redimensionada:", error);
  }
  console.error("Não foi possível localizar a tabela redimensionada no documento.");
  return -1;
}

export const InfoboxTableResize = Extension.create({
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
                  
                  // Garantir que a soma das larguras não ultrapasse availableWidth
                  const totalWidth = widths.reduce((sum, w) => sum + w, 0);
                  if (totalWidth > availableWidth) {
                    const scale = availableWidth / totalWidth;
                    for (let i = 0; i < widths.length; i++) {
                      widths[i] = widths[i] * scale;
                    }
                  }
                  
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
                  const tablePosition = findTablePosition(view, table, cell);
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
                
                // Garantir que a soma das larguras não ultrapasse availableWidth
                const totalWidth = widths.reduce((sum, w) => sum + w, 0);
                if (totalWidth > availableWidth) {
                  const scale = availableWidth / totalWidth;
                  for (let i = 0; i < widths.length; i++) {
                    widths[i] = widths[i] * scale;
                  }
                }
                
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
                const tablePosition = findTablePosition(view, table, cell);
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

export const ResizableTableRow = TableRow.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      rowHeight: {
        default: null,
        parseHTML: (element) => {
          const value = parseInt(element.style.height, 10);
          return Number.isFinite(value) && value > 0 ? value : null;
        },
        renderHTML: (attributes) =>
          attributes.rowHeight
            ? { style: `height: ${attributes.rowHeight}px` }
            : {}
      }
    };
  }
});

const ROW_EDGE = 6;
const MIN_ROW_HEIGHT = 24;
const rowResizeKey = new PluginKey<{ rowPos: number }>("tableRowResize");

// A borda é detectada dos dois lados, como nas colunas.
function rowEdgeAt(view: EditorView, event: MouseEvent) {
  const target = event.target as HTMLElement | null;
  const cell = target?.closest("td, th") as HTMLTableCellElement | null;
  let row = cell?.parentElement as HTMLTableRowElement | null;
  if (!cell || !row || !view.dom.contains(row)) return null;
  const rect = row.getBoundingClientRect();
  if (Math.abs(event.clientY - rect.bottom) <= ROW_EDGE) return row;
  const previous = row.previousElementSibling as HTMLTableRowElement | null;
  if (previous && Math.abs(event.clientY - rect.top) <= ROW_EDGE) {
    row = previous;
    return row;
  }
  return null;
}

function rowPosition(view: EditorView, row: HTMLTableRowElement): number {
  try {
    const inside = view.posAtDOM(row, 0);
    return view.state.doc.resolve(inside).before();
  } catch {
    return -1;
  }
}

export const TableRowResize = Extension.create({
  name: "tableRowResize",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: rowResizeKey,
        state: {
          init: () => ({ rowPos: -1 }),
          apply(transaction, value) {
            const meta = transaction.getMeta(rowResizeKey);
            if (meta) return meta as { rowPos: number };
            return transaction.docChanged && value.rowPos >= 0
              ? { rowPos: transaction.mapping.map(value.rowPos) }
              : value;
          }
        },
        props: {
          decorations(state) {
            const { rowPos } = rowResizeKey.getState(state)!;
            const node = rowPos >= 0 ? state.doc.nodeAt(rowPos) : null;
            if (!node || node.type.name !== "tableRow") return null;
            return DecorationSet.create(state.doc, [
              Decoration.node(rowPos, rowPos + node.nodeSize, {
                class: "row-resize-active"
              })
            ]);
          },
          handleDOMEvents: {
            mousemove: (view, event) => {
              if (dragging) return false;
              const row = view.dom.classList.contains("resize-cursor")
                ? null
                : rowEdgeAt(view, event as MouseEvent);
              view.dom.classList.toggle("row-resize-cursor", !!row);
              const rowPos = row ? rowPosition(view, row) : -1;
              if (rowPos !== rowResizeKey.getState(view.state)!.rowPos) {
                view.dispatch(view.state.tr.setMeta(rowResizeKey, { rowPos }));
              }
              return false;
            },
            mouseleave: (view) => {
              if (dragging) return false;
              view.dom.classList.remove("row-resize-cursor");
              if (rowResizeKey.getState(view.state)!.rowPos >= 0) {
                view.dispatch(view.state.tr.setMeta(rowResizeKey, { rowPos: -1 }));
              }
              return false;
            },
            mousedown: (view, event) => {
              const mouse = event as MouseEvent;
              if (mouse.button !== 0 || view.dom.classList.contains("resize-cursor")) {
                return false;
              }
              const row = rowEdgeAt(view, mouse);
              if (!row) return false;
              const rowPos = rowPosition(view, row);
              if (rowPos < 0) return false;
              const startY = mouse.clientY;
              const startHeight = row.getBoundingClientRect().height;
              const win = view.dom.ownerDocument.defaultView;
              if (!win) return false;
              event.preventDefault();
              event.stopPropagation();
              dragging = true;
              let height = Math.round(startHeight);
              const move = (e: MouseEvent) => {
                height = Math.max(MIN_ROW_HEIGHT, Math.round(startHeight + e.clientY - startY));
                row.style.height = `${height}px`;
              };
              const finish = () => {
                win.removeEventListener("mousemove", move);
                win.removeEventListener("mouseup", finish);
                dragging = false;
                const node = view.state.doc.nodeAt(rowPos);
                if (node?.type.name === "tableRow") {
                  view.dispatch(
                    view.state.tr.setNodeMarkup(rowPos, undefined, {
                      ...node.attrs,
                      rowHeight: height
                    })
                  );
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
let dragging = false;

export const ColoredTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      colwidth: {
        default: null,
        parseHTML: parseColumnWidth
      },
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

export const ColoredTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      colwidth: {
        default: null,
        parseHTML: parseColumnWidth
      },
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
