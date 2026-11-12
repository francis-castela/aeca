import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { openModal } from "./dialogs";

export function organizeGallery(gallery: ProseMirrorNode): Promise<number[] | null> {
  const order = Array.from({ length: gallery.childCount }, (_, index) => index);
  return openModal<number[]>(
    "gallery-order-dialog",
    `<h2>Organizar fotos</h2>
     <p>Arraste as fotos para mudar a ordem ou use os botões de mover.</p>
     <div class="gallery-order-list" aria-label="Ordem das fotos"></div>
     <div class="app-dialog-actions">
       <button type="button" data-cancel>Cancelar</button>
       <button type="button" class="primary" data-save>Aplicar ordem</button>
     </div>`,
    (dialog, finish) => {
      const list = dialog.querySelector<HTMLElement>(".gallery-order-list")!;
      let dragged: number | null = null;
      function render(focusIndex?: number, focusAction?: string) {
        list.replaceChildren();
        order.forEach((originalIndex, index) => {
          const image = gallery.child(originalIndex);
          const item = document.createElement("div");
          item.className = "gallery-order-item";
          item.draggable = true;
          const preview = document.createElement("img");
          preview.src = String(image.attrs.src);
          preview.alt = "";
          const label = document.createElement("span");
          label.className = "gallery-order-label";
          label.textContent = `${index + 1}. ${image.attrs.alt || "Foto sem descrição"}`;
          const controls = document.createElement("div");
          controls.className = "gallery-order-controls";
          for (const [direction, text] of [[-1, "←"], [1, "→"]] as const) {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = text;
            button.dataset.action = direction < 0 ? "before" : "after";
            button.setAttribute("aria-label", `Mover foto ${index + 1} ${direction < 0 ? "para trás" : "para frente"}`);
            button.disabled = index + direction < 0 || index + direction >= order.length;
            button.addEventListener("click", () => move(index, index + direction, button.dataset.action));
            controls.append(button);
          }
          item.append(preview, label, controls);
          item.addEventListener("dragstart", (event) => {
            if (!event.dataTransfer) return;
            dragged = index;
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", "foto");
            item.classList.add("is-dragging");
          });
          item.addEventListener("dragend", () => {
            dragged = null;
            list.querySelectorAll(".is-dragging, .drop-before, .drop-after")
              .forEach((element) => element.classList.remove("is-dragging", "drop-before", "drop-after"));
          });
          item.addEventListener("dragover", (event) => {
            if (dragged === null) return;
            event.preventDefault();
            list.querySelectorAll(".drop-before, .drop-after")
              .forEach((element) => element.classList.remove("drop-before", "drop-after"));
            const before = event.clientX < item.getBoundingClientRect().left + item.offsetWidth / 2;
            item.classList.add(before ? "drop-before" : "drop-after");
            if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
          });
          item.addEventListener("drop", (event) => {
            if (dragged === null) return;
            event.preventDefault();
            const boundary = index + (item.classList.contains("drop-after") ? 1 : 0);
            const to = boundary > dragged ? boundary - 1 : boundary;
            move(dragged, to);
            dragged = null;
          });
          list.append(item);
        });
        if (focusIndex !== undefined && focusAction) {
          const item = list.children[focusIndex];
          const button = item?.querySelector<HTMLButtonElement>(`[data-action="${focusAction}"]:not(:disabled)`)
            ?? item?.querySelector<HTMLButtonElement>("button:not(:disabled)");
          button?.focus();
        }
      }
      function move(from: number, to: number, focusAction?: string) {
        const [item] = order.splice(from, 1);
        order.splice(to, 0, item);
        render(to, focusAction);
      }
      dialog.querySelector("[data-cancel]")!.addEventListener("click", () => finish(null));
      dialog.querySelector("[data-save]")!.addEventListener("click", () => finish(order));
      render();
    }
  );
}
