import { getElement } from "./dom";
import { escapeHtml } from "./util";

// ---------------------------------------------------------------------
// Avisos e diálogos não bloqueantes (sem alert/confirm/prompt nativos).
// Usam <dialog> com showModal: foco preso, Esc cancela, e o JavaScript
// da página continua rodando.
// ---------------------------------------------------------------------
// Os elementos são buscados sob demanda: o template só existe depois de
// o main.ts renderizá-lo.
export function notify(message: string): void {
  getElement("#page-notice-text", HTMLElement).textContent = message;
  getElement("#page-notice", HTMLElement).hidden = false;
}

export function clearNotice(): void {
  getElement("#page-notice", HTMLElement).hidden = true;
  getElement("#page-notice-text", HTMLElement).textContent = "";
}

// Abre um diálogo modal. `setup` recebe o elemento e uma função `finish`
// que o fecha resolvendo a promessa; fechar por Esc resolve `null`.
export function openModal<T>(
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

export async function confirmDialog(options: {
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

export async function askText(title: string, label: string, value: string): Promise<string | null> {
  return openModal<string>(
    "text-dialog",
    `<form novalidate>
      <h2>${escapeHtml(title)}</h2>
      <label for="ask-text">${escapeHtml(label)}</label>
      <input id="ask-text" type="text" value="${escapeHtml(value)}" />
      <div class="app-dialog-actions">
        <button type="button" data-cancel>Cancelar</button>
        <button type="submit" class="primary">Salvar</button>
      </div>
    </form>`,
    (dialog, finish) => {
      const input = dialog.querySelector<HTMLInputElement>("#ask-text")!;
      dialog.querySelector("[data-cancel]")!.addEventListener("click", () => finish(null));
      dialog.querySelector("form")!.addEventListener("submit", (event) => {
        event.preventDefault();
        finish(input.value.trim());
      });
    }
  );
}
