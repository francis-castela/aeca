import { isValidSlug, slugify } from "../../src/shared/page-renderer";
import { openModal } from "./dialogs";
import type { PageSummary } from "./types";
import { escapeHtml, readError } from "./util";

// Pastas de páginas para organizar o conteúdo sem expor caminhos internos.
export function knownFolders(pages: PageSummary[]): string[] {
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

export function splitSlug(slug: string): { folder: string; name: string } {
  const index = slug.lastIndexOf("/");
  return index < 0
    ? { folder: "", name: slug }
    : { folder: slug.slice(0, index), name: slug.slice(index + 1) };
}

export function joinSlug(folder: string, name: string): string {
  return [folder, name].filter(Boolean).join("/");
}

export async function openLocationDialog(
  pages: PageSummary[],
  options: {
    mode: "create" | "move";
    title?: string;
    slug?: string;
  }
): Promise<{ title: string; slug: string } | null> {
  const create = options.mode === "create";
  const initial = splitSlug(options.slug ?? "");
  const folders = knownFolders(pages);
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
            "Endereço inválido ou reservado (máximo de 4 níveis; não use api, assets, editor, media ou 404 como pasta inicial).";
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

export async function choosePageFolder(initialFolder = ""): Promise<string | null> {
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
export async function openPagesDialog(
  pages: PageSummary[],
  currentSlug: string | null
): Promise<string | null> {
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
          meta.textContent = `${page.slug === "index" ? "Página inicial do site (/)" : `/${page.slug}.html`} · ${page.published ? "No site" : "Rascunho"}${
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
