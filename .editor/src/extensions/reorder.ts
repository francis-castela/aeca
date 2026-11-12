import { Extension } from "@tiptap/core";
import { Fragment } from "@tiptap/pm/model";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { Plugin, Selection } from "@tiptap/pm/state";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export function reorderChildren(
  state: EditorState,
  position: number,
  expected: ProseMirrorNode,
  order: readonly number[]
): Transaction | null {
  const parent = state.doc.nodeAt(position);
  if (parent !== expected || order.length !== parent.childCount ||
      new Set(order).size !== parent.childCount ||
      order.some((index) => !Number.isInteger(index) || index < 0 || index >= parent.childCount)) {
    return null;
  }
  if (order.every((index, current) => index === current)) return null;
  return closeHistory(state.tr).replaceWith(
    position + 1,
    position + parent.nodeSize - 1,
    Fragment.fromArray(order.map((index) => parent.child(index)))
  );
}

export function movedOrder(count: number, from: number, to: number): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  const [item] = order.splice(from, 1);
  order.splice(to, 0, item);
  return order;
}

export const CardDrag = Extension.create({
  name: "cardDrag",
  addProseMirrorPlugins() {
    let dragging: { gridPos: number; grid: ProseMirrorNode; index: number } | null = null;
    let marked: HTMLElement | null = null;
    function clearMarker() {
      marked?.classList.remove("card-drop-before", "card-drop-after");
      marked = null;
    }
    return [new Plugin({
      props: {
        decorations(state) {
          const widgets: Decoration[] = [];
          state.doc.descendants((node, pos, parent, index) => {
            if (node.type.name !== "card" || parent?.type.name !== "cardGrid") return;
            const gridPos = state.doc.resolve(pos).before();
            widgets.push(Decoration.widget(pos + 1, () => {
              const handle = document.createElement("span");
              handle.className = "card-drag-handle";
              handle.contentEditable = "false";
              handle.draggable = true;
              handle.title = "Arraste para mudar a posição do card";
              handle.setAttribute("aria-label", "Arraste para mudar a posição do card; use os botões Mover para organizar pelo teclado");
              handle.dataset.cardIndex = String(index);
              handle.dataset.gridPos = String(gridPos);
              handle.textContent = "⠿";
              return handle;
            }, { side: -1 }));
          });
          return DecorationSet.create(state.doc, widgets);
        },
        handleDOMEvents: {
          dragstart(view, event) {
            const target = event.target;
            if (!(target instanceof HTMLElement) || !target.classList.contains("card-drag-handle")) return false;
            const gridPos = Number(target.dataset.gridPos);
            const index = Number(target.dataset.cardIndex);
            const grid = view.state.doc.nodeAt(gridPos);
            if (!grid || grid.type.name !== "cardGrid" || !event.dataTransfer) return false;
            dragging = { gridPos, grid, index };
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", "card");
            return true;
          },
          dragover(view, event) {
            if (!dragging || !(event.target instanceof Element)) return false;
            const card = event.target.closest<HTMLElement>(".editor-card-grid > .editor-card");
            const handle = card?.querySelector<HTMLElement>(":scope > .card-drag-handle");
            clearMarker();
            if (!card || !handle || Number(handle.dataset.gridPos) !== dragging.gridPos ||
                view.state.doc.nodeAt(dragging.gridPos) !== dragging.grid) return false;
            event.preventDefault();
            if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
            card.classList.add(event.clientX < card.getBoundingClientRect().left + card.offsetWidth / 2
              ? "card-drop-before" : "card-drop-after");
            marked = card;
            return true;
          },
          drop(view, event) {
            if (!dragging) return false;
            const source = dragging;
            dragging = null;
            const card = marked;
            const after = card?.classList.contains("card-drop-after") ?? false;
            const handle = card?.querySelector<HTMLElement>(":scope > .card-drag-handle");
            clearMarker();
            event.preventDefault();
            if (!handle) return true;
            const target = Number(handle.dataset.cardIndex) + (after ? 1 : 0);
            const to = target > source.index ? target - 1 : target;
            const order = movedOrder(source.grid.childCount, source.index, to);
            const tr = reorderChildren(view.state, source.gridPos, source.grid, order);
            if (tr) {
              const movedPos = source.gridPos + 2 + order.slice(0, to)
                .reduce((offset, index) => offset + source.grid.child(index).nodeSize, 0);
              view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(movedPos))).scrollIntoView());
            }
            view.focus();
            return true;
          },
          dragend() {
            dragging = null;
            clearMarker();
            return false;
          }
        }
      }
    })];
  }
});
