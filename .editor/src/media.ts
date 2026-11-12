import type { Editor } from "@tiptap/core";
import { confirmDialog } from "./dialogs";
import { compressImage } from "./compress";
import { IMAGE_TYPES, imageMimeType } from "./image-type";

export { IMAGE_TYPES } from "./image-type";

type MediaItem = { name: string; url: string };

type MediaHooks = {
  getEditor: () => Editor;
  afterInsert: () => void;
  syncKnownTimestamp: () => Promise<void>;
};

let hooks: MediaHooks | null = null;

// O editor e o estado da página pertencem ao main.ts; ele os informa aqui.
export function configureMedia(next: MediaHooks): void {
  hooks = next;
}

function getHooks(): MediaHooks {
  if (!hooks) throw new Error("A biblioteca de mídia não foi configurada.");
  return hooks;
}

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
let selectedPreviewItem: MediaItem | null = null;
// Quando definido, a biblioteca devolve a imagem escolhida em vez de inseri-la no texto.
let mediaPickHandler: ((item: MediaItem) => void) | null = null;

export function setMediaPickHandler(
  handler: ((item: MediaItem) => void) | null
): void {
  mediaPickHandler = handler;
}

export function onMediaDialogClose(listener: () => void): () => void {
  const wrapped = (): void => {
    mediaDialog.removeEventListener("close", wrapped);
    listener();
  };
  mediaDialog.addEventListener("close", wrapped);
  return () => mediaDialog.removeEventListener("close", wrapped);
}

mediaDialog.addEventListener("close", () => {
  mediaPickHandler = null;
});
mediaPreviewDialog
  .querySelector<HTMLButtonElement>("[data-preview-insert]")!
  .addEventListener("click", () => {
    if (!selectedPreviewItem) return;
    if (mediaPickHandler) {
      mediaPickHandler(selectedPreviewItem);
      mediaPreviewDialog.close();
      mediaDialog.close();
      return;
    }
    const inserted = getHooks()
      .getEditor()
      .chain()
      .focus()
      .setImage({
        src: selectedPreviewItem.url,
        alt: selectedPreviewItem.name
      })
      .run();
    if (!inserted) {
      mediaPreviewInfo.textContent = "Não foi possível inserir a imagem neste lugar. Feche a biblioteca e escolha outro lugar no documento.";
      return;
    }
    mediaPreviewDialog.close();
    mediaDialog.close();
    getHooks().afterInsert();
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
let mediaItemToRename: MediaItem | null = null;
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
    await getHooks().syncKnownTimestamp();
    const editor = getHooks().getEditor();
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
    input.accept = IMAGE_TYPES.join(",");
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
export async function openMediaLibrary(): Promise<void> {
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
        const currentHtml = getHooks().getEditor().getHTML();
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

export async function uploadImageFile(original: File): Promise<string> {
  if (original.size > 40 * 1024 * 1024) {
    throw new Error(`“${original.name}”: a imagem é grande demais (máximo 40 MB).`);
  }
  const originalType = await imageMimeType(original);
  const typed = original.type === originalType
    ? original
    : new File([original], original.name, { type: originalType });
  const shrunk = await compressImage(typed, typed.name);
  const file = shrunk.changed ? new File([shrunk.blob], shrunk.name, { type: shrunk.blob.type }) : typed;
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
  let response: Response;
  try {
    response = await fetch("/api/media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, data: base64 })
    });
  } catch (error) {
    console.error("Erro de conexão ao enviar imagem:", error);
    throw new Error("Não foi possível conectar ao editor para enviar a imagem. Verifique se o editor continua aberto e tente novamente.");
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new Error(`O editor não respondeu corretamente ao envio da imagem (código ${response.status}). Reinicie o editor e tente novamente.`);
  }
  let result: unknown;
  try {
    result = await response.json();
  } catch (error) {
    console.error("Resposta inválida ao enviar imagem:", error);
    throw new Error("O editor retornou uma resposta inválida ao enviar a imagem. Reinicie o editor e tente novamente.");
  }
  if (!result || typeof result !== "object") {
    throw new Error("O editor retornou uma resposta inválida ao enviar a imagem. Reinicie o editor e tente novamente.");
  }
  const data = result as { url?: unknown; error?: unknown };
  if (!response.ok || typeof data.url !== "string" || !data.url) {
    throw new Error(typeof data.error === "string" && data.error
      ? data.error
      : `Falha ao enviar a imagem (código ${response.status}).`);
  }
  return data.url;
}
