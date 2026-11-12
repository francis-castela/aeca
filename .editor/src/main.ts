import "./style.css";
import { Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { CellSelection } from "@tiptap/pm/tables";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import {
  ActionButton,
  BUTTON_COLORS,
  BUTTON_KINDS,
  buildButtonHref,
  isValidPhone,
  normalizeColor,
  readButtonValue,
  type ButtonAttrs,
  type ButtonKind
} from "./blocks/action-button";
import { getElement } from "./dom";
import {
  IMAGE_TYPES,
  configureMedia,
  onMediaDialogClose,
  openMediaLibrary,
  setMediaPickHandler,
  uploadImageFile
} from "./media";
import { askText, clearNotice, confirmDialog, notify, openModal } from "./dialogs";
import { encodeSlug, escapeHtml, readError } from "./util";
import type { LoadedPage, PageSummary } from "./types";
import {
  choosePageFolder,
  joinSlug,
  openLocationDialog,
  openPagesDialog
} from "./location-dialogs";
import { EDITOR_TEMPLATE } from "./template";
import { clearDraft, describeDraftAge, loadDraft, saveDraft } from "./drafts";
import { libraryImagesIn, reviewDocument } from "./review";
import { openDescribeDialog, openReviewDialog } from "./review-dialog";
import { openOgDialog, type OgSource } from "./og-dialog";
import { fetchImageBlob, saveOgImage } from "./og-image";
import { compressImage } from "./compress";
import { FormattingMarks, toggleFormattingMarks } from "./extensions/formatting-marks";
import { Callout, Card, CardGrid, Infobox, PhotoGallery, Video } from "./extensions/blocks";
import { CardDrag, reorderChildren } from "./extensions/reorder";
import { organizeGallery } from "./gallery-order";
import {
  ColoredTable,
  ColoredTableCell,
  ColoredTableHeader,
  InfoboxTableResize,
  ResizableTableRow,
  TableRowResize
} from "./extensions/tables";
import { EmptyPlaceholder, ParagraphClass } from "./extensions/editing";
import { DEFAULT_FONT_POINTS, FONT_SIZES, FontSize } from "./extensions/font-size";
import { SHOW_TEMPLATE_HTML } from "./show-template";
import { toEmbedUrl } from "../../src/shared/video";
import { openPeopleDialog } from "./people-dialog";
import siteCss from "../../src/site/style.css?inline";
import {
  demoteLegacyHeadings,
  HOME_SLUG,
  isValidSlug,
  pageHref,
  renderPageDocument,
  slugify,
  type MediaInfo,
  type PersonLink,
  type PageRecord
} from "../../src/shared/page-renderer";
const app = getElement("#editor-app", HTMLDivElement);
app.innerHTML = EDITOR_TEMPLATE;
const titleInput = getElement("#page-title", HTMLInputElement);
const saveStatus = getElement("#save-status", HTMLElement);
const pageOpenButton = getElement("#page-open", HTMLButtonElement);
const pagePublishButton = getElement("#page-publish", HTMLButtonElement);
const pagePublishQuickButton = getElement("#page-publish-quick", HTMLButtonElement);
const fileMenuButton = getElement("#file-menu-button", HTMLButtonElement);
const fileMenuPanel = getElement("#file-menu-panel", HTMLDivElement);
document.body.append(fileMenuPanel);
const documentLocation = getElement("#document-location", HTMLElement);
const documentKicker = getElement("#document-kicker", HTMLElement);
const pageNoticeClose = getElement("#page-notice-close", HTMLButtonElement);
const pageNewButton = getElement("#page-new", HTMLButtonElement);
const pageNewShowButton = getElement("#page-new-show", HTMLButtonElement);
const peopleListButton = getElement("#people-list", HTMLButtonElement);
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
const fontSizeSelect = getElement("#font-size", HTMLSelectElement);
const infoboxToolbar = document.createElement("div");
infoboxToolbar.className = "infobox-toolbar";
infoboxToolbar.setAttribute("role", "toolbar");
infoboxToolbar.setAttribute("aria-label", "Ações da infobox");
infoboxToolbar.hidden = true;
infoboxToolbar.innerHTML = `
  <strong class="block-name">Infobox</strong>
  <button type="button" data-infobox-action="left"
    aria-label="Mover à esquerda" title="Mover à esquerda">
    <svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="3" y="3" width="18" height="18" rx="1"/>
  <rect x="5" y="6" width="6" height="12" rx="1" fill="currentColor" stroke="none"/>
  <path d="M13 7h5M13 10h5M13 13h5M13 16h5"/>
</svg><span class="tool-label">À esquerda</span>
  </button>
  <button type="button" data-infobox-action="right"
    aria-label="Mover à direita" title="Mover à direita">
    <svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="3" y="3" width="18" height="18" rx="1"/>
  <rect x="13" y="6" width="6" height="12" rx="1" fill="currentColor" stroke="none"/>
  <path d="M6 7h5M6 10h5M6 13h5M6 16h5"/>
</svg><span class="tool-label">À direita</span>
  </button>
  <button type="button" data-infobox-action="image"
    aria-label="Adicionar imagem" title="Adicionar imagem no topo da infobox">
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8" cy="10" r="1.5"/><path d="m5 17 4-4 3 3 3-3 4 4"/></svg><span class="tool-label">Imagem</span>
  </button>
  <button type="button" data-infobox-action="remove"
    aria-label="Remover infobox" title="Remover infobox">
    <svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="4" y="4" width="16" height="16" rx="2"/>
  <path d="M8 8h8M8 12h5M8 16h3"/>
  <path d="m16 14 4 4m0-4-4 4"/>
</svg><span class="tool-label">Remover</span>
  </button>
`;
document.querySelector(".toolbar")?.append(infoboxToolbar);
const tableToolbar = document.createElement("div");
tableToolbar.className = "table-toolbar";
tableToolbar.setAttribute("role", "toolbar");
tableToolbar.setAttribute("aria-label", "Ações da tabela");
tableToolbar.hidden = true;
tableToolbar.innerHTML = `
  <strong class="block-name">Tabela</strong>
  <button type="button" data-table-action="add-row-before" title="Inserir linha acima" aria-label="Inserir linha acima">
  <svg viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="11" rx="1"/><path d="M4 14h16M10 9v11M15 9v11M12 7V2M9 5l3-3 3 3"/></svg><span class="tool-label">Linha acima</span>
</button>
<button type="button" data-table-action="add-row-after" title="Inserir linha abaixo" aria-label="Inserir linha abaixo">
  <svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="11" rx="1"/><path d="M4 9h16M10 4v11M15 4v11M12 17v5M9 19l3 3 3-3"/></svg><span class="tool-label">Linha abaixo</span>
</button>
<button type="button" data-table-action="add-column-before" title="Inserir coluna à esquerda" aria-label="Inserir coluna à esquerda">
  <svg viewBox="0 0 24 24"><rect x="9" y="4" width="11" height="16" rx="1"/><path d="M14 4v16M9 10h11M7 12H2M5 9l-3 3 3 3"/></svg><span class="tool-label">Coluna à esquerda</span>
</button>
<button type="button" data-table-action="add-column-after" title="Inserir coluna à direita" aria-label="Inserir coluna à direita">
  <svg viewBox="0 0 24 24"><rect x="4" y="4" width="11" height="16" rx="1"/><path d="M9 4v16M4 10h11M17 12h5M19 9l3 3-3 3"/></svg><span class="tool-label">Coluna à direita</span>
</button>
<button type="button" data-table-action="move-row-up" title="Mover a linha para cima" aria-label="Mover a linha para cima">
  <svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="9" rx="1"/><path d="M12 8V3M9 6l3-3 3 3"/></svg><span class="tool-label">Linha ↑</span>
</button>
<button type="button" data-table-action="move-row-down" title="Mover a linha para baixo" aria-label="Mover a linha para baixo">
  <svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="9" rx="1"/><path d="M12 16v5M9 18l3 3 3-3"/></svg><span class="tool-label">Linha ↓</span>
</button>
<button type="button" data-table-action="toggle-header-row" title="Transformar a primeira linha em linha de título (ou desfazer)" aria-label="Alternar a primeira linha como título">
  <svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 10h16M4 15h16M10 4v16" /><path d="M5 7h4"/></svg><span class="tool-label">Linha de título</span>
</button>
<button type="button" data-table-fill-toggle="row" title="Cor de fundo da linha" aria-label="Cor de fundo da linha"><span class="tool-label">Cor da linha</span>
  <svg viewBox="0 0 24 24"><path d="m12 3 7 7-7 7-7-7 7-7Z"/><path d="m5 10 7 7 7-7M4 20h16"/></svg>
</button>
<button type="button" data-table-action="delete-row" title="Excluir linha" aria-label="Excluir linha">
  <svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="1"/><path d="M4 10h16M10 5v14M15 5v14"/><path d="m9 12 5 4m0-4-5 4"/></svg><span class="tool-label">Excluir linha</span>
</button>
<button type="button" data-table-action="delete-column" title="Excluir coluna" aria-label="Excluir coluna">
  <svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="16" rx="1"/><path d="M10 4v16M5 10h14"/><path d="m12 7 4 4m0-4-4 4"/></svg><span class="tool-label">Excluir coluna</span>
</button>
<button type="button" data-table-action="merge-cells" title="Mesclar células" aria-label="Mesclar células">
  <svg viewBox="0 0 24 24"><rect x="3" y="5" width="8" height="14" rx="1"/><rect x="13" y="5" width="8" height="14" rx="1"/><path d="M8 12h8m-3-3 3 3-3 3"/></svg><span class="tool-label">Mesclar</span>
</button>
<button type="button" data-table-action="split-cell" title="Dividir célula" aria-label="Dividir célula">
  <svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="1"/><path d="M12 4v16M4 12h16M8 8l4-4 4 4"/></svg><span class="tool-label">Dividir</span>
</button>
<div class="table-fill-menu">
  <button type="button" data-table-fill-toggle="cell" title="Cor de fundo da célula" aria-label="Cor de fundo da célula"><span class="tool-label">Cor da célula</span>
    <svg viewBox="0 0 24 24"><path d="m12 3 7 7-7 7-7-7 7-7Z"/><path d="m5 10 7 7 7-7M4 20h16"/></svg>
  </button>
  <div class="table-fill-palette" data-table-fill-palette hidden>
    <p class="fill-title">Cores do site</p>
    <div class="fill-swatches">
${[
  ["#FFFDF9", "Branco creme"],
  ["#FDF8F4", "Fundo do site"],
  ["#EEE4DA", "Bege"],
  ["#D9CEC5", "Bege escuro"],
  ["#F2E3E1", "Vinho bem claro"],
  ["#E3BFC3", "Vinho claro"],
  ["#C98B93", "Vinho médio"],
  ["#DFE9E1", "Verde bem claro"],
  ["#BFD3C4", "Verde claro"],
  ["#8FB09A", "Verde médio"],
  ["#F6E7C8", "Dourado claro"],
  ["#E8D2A0", "Dourado"],
  ["transparent", "Transparente (sem fundo)"]
]
  .map(
    ([color, name]) =>
      `<button type="button" class="fill-swatch${color === "transparent" ? " fill-swatch-transparent" : ""}" data-fill-color="${color}" title="${name}" aria-label="${name}" style="background:${color}"></button>`
  )
  .join("\n")}
    </div>
    <label class="fill-custom">Outra cor
      <input type="color" data-fill-custom value="#fdf8f4" aria-label="Escolher outra cor">
    </label>
    <button type="button" class="fill-clear" data-fill-clear>Cor padrão da tabela</button>
  </div>
</div>
<button type="button" data-table-action="delete-table" title="Excluir tabela" aria-label="Excluir tabela">
  <svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="3" y="4" width="18" height="16" rx="1"/>
  <path d="M3 10h18M9 4v16M15 4v6"/>
  <path d="m13 13 5 5m0-5-5 5"/>
</svg><span class="tool-label">Excluir tabela</span>
</button>
`;
document.querySelector(".toolbar")?.append(tableToolbar);
const cardToolbar = document.createElement("div");
cardToolbar.className = "card-toolbar";
cardToolbar.setAttribute("role", "toolbar");
cardToolbar.setAttribute("aria-label", "Ações da grade de cards");
cardToolbar.hidden = true;
cardToolbar.innerHTML = `
  <strong class="block-name">Apoiadores</strong>
  <button type="button" data-card-action="add"
    aria-label="Adicionar apoiador" title="Adicionar apoiador">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span class="tool-label">Adicionar</span>
  </button>
  <button type="button" data-card-action="before"
    aria-label="Mover para trás" title="Mover para trás">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg><span class="tool-label">Mover</span>
  </button>
  <button type="button" data-card-action="after"
    aria-label="Mover para frente" title="Mover para frente">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg><span class="tool-label">Mover</span>
  </button>
  <button type="button" data-card-action="logo"
    aria-label="Adicionar logo" title="Adicionar logo ao apoiador">
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8" cy="10" r="1.5"/><path d="m5 17 4-4 3 3 3-3 4 4"/></svg><span class="tool-label">Logo</span>
  </button>
  <button type="button" data-card-action="remove"
    aria-label="Excluir apoiador" title="Excluir apoiador">
    <svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="3" y="5" width="18" height="14" rx="2"/>
  <circle cx="8" cy="10" r="2"/>
  <path d="M5 16l4-3 3 2"/>
  <path d="m15 10 4 4m0-4-4 4"/>
</svg><span class="tool-label">Excluir</span>
  </button>
`;
document.querySelector(".toolbar")?.append(cardToolbar);
const galleryToolbar = document.createElement("div");
galleryToolbar.className = "gallery-toolbar";
galleryToolbar.setAttribute("role", "toolbar");
galleryToolbar.setAttribute("aria-label", "Ações da galeria");
galleryToolbar.hidden = true;
galleryToolbar.innerHTML = `
  <strong class="block-name">Galeria</strong>
  <button type="button" data-gallery-action="upload" title="Adicionar fotos do computador">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V5M7 9l5-5 5 5M5 19h14"/></svg><span class="tool-label">Do computador</span>
  </button>
  <button type="button" data-gallery-action="library" title="Adicionar da biblioteca de imagens">
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8" cy="10" r="1.5"/><path d="m5 17 4-4 3 3 3-3 4 4"/></svg><span class="tool-label">Da biblioteca</span>
  </button>
  <button type="button" data-gallery-action="url" title="Adicionar foto por endereço (URL)">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/></svg><span class="tool-label">Por URL</span>
  </button>
  <button type="button" data-gallery-action="organize" title="Ver e organizar todas as fotos">
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="7" height="7"/><rect x="14" y="4" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg><span class="tool-label">Organizar fotos</span>
  </button>
  <button type="button" data-gallery-action="before" title="Mover a foto para trás">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg><span class="tool-label">Foto para trás</span>
  </button>
  <button type="button" data-gallery-action="after" title="Mover a foto para frente">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg><span class="tool-label">Foto para frente</span>
  </button>
  <button type="button" data-gallery-action="alt" title="Descrever a foto (texto alternativo)">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18 12 5l7 13M8 14h8"/></svg><span class="tool-label">Descrição</span>
  </button>
  <button type="button" data-gallery-action="remove-photo" title="Remover a foto selecionada">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg><span class="tool-label">Remover foto</span>
  </button>
  <button type="button" data-gallery-action="remove" title="Excluir a galeria inteira">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/></svg><span class="tool-label">Excluir galeria</span>
  </button>
`;
document.querySelector(".toolbar")?.append(galleryToolbar);
const actionButtonToolbar = document.createElement("div");
actionButtonToolbar.className = "action-button-toolbar";
actionButtonToolbar.setAttribute("role", "toolbar");
actionButtonToolbar.setAttribute("aria-label", "Ações do botão");
actionButtonToolbar.hidden = true;
actionButtonToolbar.innerHTML = `
  <strong class="block-name">Botão</strong>
  <button type="button" data-button-action="edit" title="Mudar texto, destino e cor do botão">
    <span class="tool-label">Editar botão</span>
  </button>
  <button type="button" data-button-action="remove" title="Remover o botão">
    <span class="tool-label">Remover</span>
  </button>
`;
document.querySelector(".toolbar")?.append(actionButtonToolbar);
let activeCardPosition: number | null = null;
let activeCardGridPosition: number | null = null;
let pages: PageSummary[] = [];
let currentSlug: string | null = null;
let knownUpdatedAt: string | null = null;
let currentOgImage: string | null = null;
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
function renderPageList(): void {
  pageOpenButton.disabled = false;
  pagePublishButton.disabled = isLoadingPage;
  pagePublishQuickButton.disabled = isLoadingPage;
  pageDeleteButton.disabled = !currentSlug;
  if (!currentSlug) {
    documentLocation.textContent = "Novo documento · ainda não publicado";
    documentKicker.textContent = "PÁGINA NOVA";
  } else {
    documentLocation.textContent = `/${currentSlug} · ${
      pagePublished.checked ? "publicado" : "rascunho"
    }`;
    documentKicker.textContent = pagePublished.checked
      ? "PÁGINA PUBLICADA"
      : "RASCUNHO";
  }
}
// O arquivo HTML só é gravado em "Publicar página". Enquanto isso, uma
// cópia de segurança do que está sendo editado fica só neste navegador.
let draftTimer: number | undefined;
function currentDraftPayload() {
  return {
    slug: currentSlug,
    title: titleInput.value,
    html: editor.getHTML(),
    baseUpdatedAt: knownUpdatedAt
  };
}
function flushDraft(): void {
  window.clearTimeout(draftTimer);
  draftTimer = undefined;
  if (dirty) saveDraft(localStorage, currentDraftPayload());
}
async function offerDraftRestore(): Promise<void> {
  const draft = loadDraft(localStorage, currentSlug);
  if (!draft) return;
  const same = draft.title === titleInput.value && draft.html === editor.getHTML();
  if (same) {
    clearDraft(localStorage, currentSlug);
    return;
  }
  const changedOnDisk = Boolean(currentSlug) && draft.baseUpdatedAt !== knownUpdatedAt;
  const restore = await confirmDialog({
    title: "Recuperar alterações?",
    message:
      `Encontramos alterações não publicadas, salvas automaticamente ${describeDraftAge(draft.savedAt)}.` +
      (changedOnDisk ? " Atenção: o arquivo da página mudou desde então; recuperar vai substituir essa versão ao publicar." : "") +
      " Quer recuperá-las?",
    confirmLabel: "Recuperar"
  });
  if (!restore) {
    clearDraft(localStorage, currentSlug);
    return;
  }
  isLoadingPage = true;
  titleInput.value = draft.title;
  editor.commands.setContent(draft.html, { emitUpdate: false });
  isLoadingPage = false;
  dirty = true;
  saveStatus.textContent = "Alterações recuperadas, ainda não publicadas";
  updatePreview();
  updateToolbar();
}
function scheduleSave(): void {
  if (isLoadingPage) return;
  if (!currentSlug && !titleInput.value.trim() && editor.isEmpty) {
    // Só descarta o rascunho se a pessoa mesmo apagou tudo.
    if (dirty) clearDraft(localStorage, null);
    dirty = false;
    saveStatus.textContent = "Novo documento em branco";
    updatePreview();
    return;
  }
  dirty = true;
  window.clearTimeout(draftTimer);
  draftTimer = window.setTimeout(flushDraft, 800);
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
function activeActionButtonPosition(): number | null {
  const { selection } = editor.state;
  if (
    selection instanceof NodeSelection &&
    selection.node.type.name === "actionButton"
  ) {
    return selection.from;
  }
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name === "actionButton") return $from.before(depth);
  }
  return null;
}
function updateActionButtonToolbar(): void {
  actionButtonToolbar.hidden = activeActionButtonPosition() === null;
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
  const undoButton = document.querySelector<HTMLButtonElement>('[data-action="undo"]');
  const redoButton = document.querySelector<HTMLButtonElement>('[data-action="redo"]');
  if (undoButton) undoButton.disabled = !editor.can().undo();
  if (redoButton) redoButton.disabled = !editor.can().redo();
  styleSelect.value = editor.isActive("heading", { level: 2 })
    ? "h2"
    : editor.isActive("heading", { level: 3 })
      ? "h3"
      : editor.isActive("heading", { level: 4 })
        ? "h4"
        : "paragraph";
  const currentPx = editor.getAttributes("fontSize").size as number | undefined;
  const currentSize = FONT_SIZES.find((item) => item.px === currentPx);
  const inInfoboxTable =
    editor.isActive("table") && !!editor.view.domAtPos(editor.state.selection.from).node.parentElement?.closest(".editor-infobox");
  fontSizeSelect.value = String(currentSize?.points ?? (inInfoboxTable ? 8 : DEFAULT_FONT_POINTS));
}
editor = new Editor({
  element: getElement("#rich-editor", HTMLDivElement),
  extensions: [
    StarterKit.configure({
      // O título da página já é o h1; "Título 1/2/3" usam h2/h3/h4.
      heading: { levels: [2, 3, 4] },
      // Criar ou continuar uma lista mantém o tamanho da fonte e demais marcas.
      bulletList: { keepMarks: true },
      orderedList: { keepMarks: true },
      link: false,
      underline: false,
    }),
    Underline,
    FontSize,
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
    ResizableTableRow,
    TableRowResize,
    ColoredTableHeader,
    ColoredTableCell,
    Callout,
    Card,
    CardGrid,
    CardDrag,
    PhotoGallery,
    Video,
    Infobox,
    ActionButton,
    ParagraphClass,
    FormattingMarks,
    EmptyPlaceholder
  ],
  content: "<p></p>",
  onUpdate: () => {
    scheduleSave();
    updateToolbar();
    updateInfoboxToolbar();
    updateTableToolbar();
    updateCardToolbar();
    updateGalleryToolbar();
    updateActionButtonToolbar();
  },
  onSelectionUpdate: () => {
    updateToolbar();
    updateInfoboxToolbar();
    updateTableToolbar();
    updateCardToolbar();
    updateGalleryToolbar();
    updateActionButtonToolbar();
  },
  editorProps: {
    attributes: {
      class: "tiptap-content",
      spellcheck: "true"
    },
    handleDoubleClickOn(_view, _position, node, nodePosition) {
      if (node.type.name !== "actionButton") return false;
      void editActionButton(nodePosition);
      return true;
    },
    handleClickOn(view, _position, node, nodePosition, event, direct) {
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
const ACTION_BUTTON_ALIGNS = [
  { value: "left", name: "Esquerda" },
  { value: "center", name: "Centro" },
  { value: "right", name: "Direita" },
  { value: "full", name: "Largura total (ocupa toda a linha)" }
] as const;
// Diálogo único para criar e editar o botão; `position` nulo cria um novo.
async function editActionButton(position: number | null): Promise<void> {
  const current =
    position === null ? null : editor.state.doc.nodeAt(position);
  if (position !== null && current?.type.name !== "actionButton") return;
  const initial: ButtonAttrs = current
    ? (current.attrs as ButtonAttrs)
    : { label: BUTTON_KINDS[0].label, href: "", kind: "ticket", color: BUTTON_KINDS[0].color, align: "center" };
  const initialValue = readButtonValue(initial.kind, initial.href);
  const restoreSelection = position === null ? captureEditorSelection() : null;
  const result = await openModal<ButtonAttrs>(
    "button-dialog",
    `<form novalidate>
      <h2>${current ? "Editar botão" : "Inserir botão"}</h2>
      <label for="btn-kind">O que o botão faz?</label>
      <select id="btn-kind">
        ${BUTTON_KINDS.map(
          (item) =>
            `<option value="${item.kind}"${item.kind === initial.kind ? " selected" : ""}>${escapeHtml(item.name)}</option>`
        ).join("")}
      </select>
      <label for="btn-label">Texto do botão</label>
      <input id="btn-label" type="text" value="${escapeHtml(initial.label)}" maxlength="60" />
      <label for="btn-value" id="btn-value-label"></label>
      <input id="btn-value" type="text" value="${escapeHtml(initialValue.value)}" />
      <label for="btn-message" id="btn-message-label">Mensagem inicial (opcional)</label>
      <input id="btn-message" type="text" value="${escapeHtml(initialValue.message)}" placeholder="Ex.: Olá! Quero saber mais sobre o espetáculo." />
      <label>Cor do botão</label>
      <div class="button-colors" role="radiogroup" aria-label="Cor do botão">
        ${BUTTON_COLORS.map(
          (item) =>
            `<button type="button" class="button-color" role="radio" data-color="${item.value}" style="background:${item.value}" title="${item.name}" aria-label="${item.name}"></button>`
        ).join("")}
        <input type="color" id="btn-color" value="${normalizeColor(initial.color).toLowerCase()}" aria-label="Outra cor" title="Outra cor" />
      </div>
      <label for="btn-align">Posição na página</label>
      <select id="btn-align">
        ${ACTION_BUTTON_ALIGNS.map(
          (item) =>
            `<option value="${item.value}"${item.value === initial.align ? " selected" : ""}>${item.name}</option>`
        ).join("")}
      </select>
      <p class="loc-error" id="btn-error" role="alert"></p>
      <div class="app-dialog-actions">
        ${current ? '<button type="button" data-remove class="danger">Excluir botão</button>' : ""}
        <button type="button" data-cancel>Cancelar</button>
        <button type="submit" class="primary">${current ? "Salvar" : "Inserir botão"}</button>
      </div>
    </form>`,
    (dialog, finish) => {
      const q = <T extends HTMLElement>(selector: string) =>
        dialog.querySelector<T>(selector)!;
      const kindSelect = q<HTMLSelectElement>("#btn-kind");
      const labelInput = q<HTMLInputElement>("#btn-label");
      const valueInput = q<HTMLInputElement>("#btn-value");
      const messageInput = q<HTMLInputElement>("#btn-message");
      const colorInput = q<HTMLInputElement>("#btn-color");
      const error = q("#btn-error");
      let labelEdited = Boolean(current);
      let colorEdited = Boolean(current);
      const markColor = (): void => {
        dialog.querySelectorAll<HTMLButtonElement>(".button-color").forEach((swatch) => {
          swatch.setAttribute(
            "aria-checked",
            String(swatch.dataset.color?.toLowerCase() === colorInput.value.toLowerCase())
          );
        });
      };
      const refreshKind = (): void => {
        const kind = kindSelect.value as ButtonKind;
        const info = BUTTON_KINDS.find((item) => item.kind === kind)!;
        q("#btn-value-label").textContent = info.hint;
        valueInput.placeholder =
          kind === "email" ? "contato@exemplo.com" : kind === "link" || kind === "ticket" ? "https://exemplo.com" : "(21) 99999-9999";
        const whatsapp = kind === "whatsapp";
        q("#btn-message-label").hidden = !whatsapp;
        messageInput.hidden = !whatsapp;
        if (!labelEdited) labelInput.value = info.label;
        if (!colorEdited) colorInput.value = info.color.toLowerCase();
        markColor();
      };
      labelInput.addEventListener("input", () => {
        labelEdited = true;
      });
      colorInput.addEventListener("input", () => {
        colorEdited = true;
        markColor();
      });
      dialog.querySelectorAll<HTMLButtonElement>(".button-color").forEach((swatch) => {
        swatch.addEventListener("click", () => {
          colorEdited = true;
          colorInput.value = swatch.dataset.color!.toLowerCase();
          markColor();
        });
      });
      kindSelect.addEventListener("change", refreshKind);
      refreshKind();
      q("[data-cancel]").addEventListener("click", () => finish(null));
      dialog.querySelector("[data-remove]")?.addEventListener("click", () => {
        if (position === null) return;
        editor.view.dispatch(
          editor.state.tr.delete(position, position + (current?.nodeSize ?? 1))
        );
        finish(null);
      });
      dialog.querySelector("form")!.addEventListener("submit", (event) => {
        event.preventDefault();
        const kind = kindSelect.value as ButtonKind;
        const label = labelInput.value.trim();
        const value = valueInput.value.trim();
        if (!label) {
          error.textContent = "Escreva o texto que aparece no botão.";
          labelInput.focus();
          return;
        }
        if (!value || ((kind === "whatsapp" || kind === "phone") && !isValidPhone(value))) {
          error.textContent =
            kind === "whatsapp" || kind === "phone"
              ? "Digite o número com DDD, por exemplo (21) 99999-9999."
              : kind === "email"
                ? "Digite o endereço de e-mail."
                : "Digite o endereço do link.";
          valueInput.focus();
          return;
        }
        if (kind === "email" && !/^\S+@\S+\.\S+$/.test(value)) {
          error.textContent = "O e-mail parece incompleto.";
          valueInput.focus();
          return;
        }
        finish({
          label,
          kind,
          href: buildButtonHref(kind, value, messageInput.value),
          color: normalizeColor(colorInput.value),
          align: q<HTMLSelectElement>("#btn-align").value as ButtonAttrs["align"]
        });
      });
    }
  );
  if (!result) return;
  if (position === null) {
    restoreSelection?.();
    editor
      .chain()
      .focus()
      .insertContent([
        { type: "actionButton", attrs: result },
        { type: "paragraph" }
      ])
      .run();
  } else {
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(position, undefined, result)
    );
    editor.commands.focus();
  }
  updatePreview();
}
function applyBlockStyle(value: string): void {
  if (value === "paragraph") {
    editor.chain().focus().setParagraph().run();
  } else {
    const level = Number(value.slice(1)) as 2 | 3 | 4;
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
      case "underline":
        editor.chain().focus().toggleUnderline().run();
        break;
      case "strike":
        editor.chain().focus().toggleStrike().run();
        break;
      case "clearFormat": {
        const chain = editor.chain().focus().unsetAllMarks().unsetTextAlign();
        if (editor.isActive("heading")) chain.setParagraph();
        chain.run();
        break;
      }
      case "link": {
        const { from, to, empty } = editor.state.selection;
        const linkActive = editor.isActive("link");
        const previousHref = linkActive
          ? editor.getAttributes("link").href as string | undefined
          : undefined;
        const needsText = empty && !previousHref;
        const overlay = document.createElement("div");
        overlay.className = "link-dialog-overlay";
        const dialog = document.createElement("form");
        dialog.className = "link-dialog";
        const label = document.createElement("label");
        label.textContent = "Endereço do link";
        label.htmlFor = "link-dialog-url";
        const input = document.createElement("input");
        input.id = "link-dialog-url";
        input.type = "text";
        input.placeholder = "exemplo.com ou https://exemplo.com";
        input.value = previousHref || "";
        input.required = true;
        const textLabel = document.createElement("label");
        textLabel.textContent = "Texto do link";
        textLabel.htmlFor = "link-dialog-text";
        textLabel.hidden = !needsText;
        const textInput = document.createElement("input");
        textInput.id = "link-dialog-text";
        textInput.type = "text";
        textInput.placeholder = "Ex.: Compre seu ingresso";
        textInput.hidden = !needsText;
        textInput.required = needsText;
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
          if (needsText) {
            const text = textInput.value.trim();
            if (!text) return;
            editor
              .chain()
              .focus()
              .insertContentAt(from, {
                type: "text",
                text,
                marks: [{ type: "link", attrs: { href } }]
              })
              .run();
          } else {
            editor
              .chain()
              .focus()
              .setTextSelection({ from, to })
              .extendMarkRange("link")
              .setLink({ href })
              .run();
          }
          overlay.remove();
          updateToolbar();
        });
        overlay.addEventListener("keydown", (event) => {
          if (event.key === "Escape") overlay.remove();
        });
        actions.append(remove, cancel, apply);
        if (needsText) dialog.append(textLabel, textInput);
        dialog.append(label, input, actions);
        overlay.append(dialog);
        document.body.append(overlay);
        (needsText ? textInput : input).focus();
        if (!needsText) input.select();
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
  const marksVisible = toggleFormattingMarks();
  formattingMarksButton.setAttribute(
    "aria-pressed",
    String(marksVisible)
  );
  formattingMarksButton.setAttribute(
    "aria-label",
    marksVisible
      ? "Ocultar caracteres não imprimíveis"
      : "Mostrar caracteres não imprimíveis"
  );
  formattingMarksButton.classList.toggle(
    "is-active",
    marksVisible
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
      case "move-row-up":
        moveRow(-1);
        break;
      case "move-row-down":
        moveRow(1);
        break;
      case "toggle-header-row":
        editor.chain().focus().toggleHeaderRow().run();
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
// Troca a linha atual com a vizinha, mantendo o cursor na linha movida.
function moveRow(direction: -1 | 1): void {
  const { state, view } = editor;
  const { $from } = state.selection;
  let rowDepth = -1;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name === "tableRow") {
      rowDepth = depth;
      break;
    }
  }
  if (rowDepth < 0) return;
  const table = $from.node(rowDepth - 1);
  const index = $from.index(rowDepth - 1);
  const otherIndex = index + direction;
  if (otherIndex < 0 || otherIndex >= table.childCount) return;
  let merged = false;
  table.forEach((row) =>
    row.forEach((cell) => {
      if (Number(cell.attrs.rowspan) > 1) merged = true;
    })
  );
  if (merged) {
    notify("Esta tabela tem células mescladas entre linhas. Desfaça a mesclagem para mover linhas.");
    return;
  }
  const first = Math.min(index, otherIndex);
  const tableStart = $from.start(rowDepth - 1);
  let start = tableStart;
  for (let i = 0; i < first; i++) start += table.child(i).nodeSize;
  const upper = table.child(first);
  const lower = table.child(first + 1);
  const transaction = state.tr.replaceWith(start, start + upper.nodeSize + lower.nodeSize, [lower, upper]);
  const movedStart = direction === -1 ? start : start + lower.nodeSize;
  transaction.setSelection(TextSelection.near(transaction.doc.resolve(movedStart + 2)));
  view.dispatch(transaction.scrollIntoView());
  editor.commands.focus();
}
const fillToggles = [
  ...tableToolbar.querySelectorAll<HTMLButtonElement>("[data-table-fill-toggle]")
];
const fillPalette = tableToolbar.querySelector<HTMLDivElement>(
  "[data-table-fill-palette]"
);
let fillTarget: "cell" | "row" = "cell";
let fillToggle: HTMLButtonElement | null = null;
const customColorInput = tableToolbar.querySelector<HTMLInputElement>(
  "[data-fill-custom]"
);
function applyCellBackground(color: string | null, scope: "cell" | "row" = fillTarget): void {
  const { state, view } = editor;
  const { selection } = state;
  const cells: Array<{ pos: number }> = [];
  const rows = new Set<number>();
  const noteCell = (pos: number): void => {
    const $cell = state.doc.resolve(pos);
    rows.add($cell.before($cell.depth));
    cells.push({ pos });
  };
  if (selection instanceof CellSelection) {
    selection.forEachCell((_node, pos) => noteCell(pos));
  } else {
    const { $from } = selection;
    for (let depth = $from.depth; depth > 0; depth--) {
      const node = $from.node(depth);
      if (
        node.type.name === "tableCell" ||
        node.type.name === "tableHeader"
      ) {
        noteCell($from.before(depth));
        break;
      }
    }
  }
  if (scope === "row") {
    cells.length = 0;
    for (const rowPos of rows) {
      const row = state.doc.nodeAt(rowPos);
      row?.forEach((_cell, offset) => cells.push({ pos: rowPos + 1 + offset }));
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
fillToggles.forEach((toggle) =>
  toggle.addEventListener("mousedown", (event) => event.preventDefault())
);
// A paleta vai para o body: dentro da barra ela ficava cortada e inacessível
if (fillPalette) document.body.append(fillPalette);
fillToggles.forEach((toggle) =>
  toggle.addEventListener("click", () => {
    if (!fillPalette) return;
    const target = toggle.dataset.tableFillToggle === "row" ? "row" : "cell";
    const sameButton = fillToggle === toggle;
    fillToggle = toggle;
    fillTarget = target;
    fillPalette.hidden = !fillPalette.hidden && sameButton;
    if (fillPalette.hidden) return;
    const title = fillPalette.querySelector(".fill-title");
    if (title) title.textContent = target === "row" ? "Cor da linha" : "Cor da célula";
    const rect = toggle.getBoundingClientRect();
    const width = fillPalette.offsetWidth;
    fillPalette.style.top = `${rect.bottom + 6}px`;
    fillPalette.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
  })
);
document.addEventListener("mousedown", (event) => {
  if (!fillPalette || fillPalette.hidden) return;
  const target = event.target as Node;
  if (fillPalette.contains(target) || fillToggles.some((toggle) => toggle.contains(target))) return;
  fillPalette.hidden = true;
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && fillPalette) fillPalette.hidden = true;
});
fillPalette?.addEventListener("mousedown", (event) => {
  if ((event.target as HTMLElement).closest("input")) return;
  event.preventDefault();
});
(fillPalette?.querySelectorAll<HTMLButtonElement>(
  "[data-fill-color]"
) ?? []).forEach((button) => {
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
customColorInput?.addEventListener("input", () => {
  applyCellBackground(customColorInput.value);
});
customColorInput?.addEventListener("change", () => {
  if (fillPalette) fillPalette.hidden = true;
});
const clearFillButton =
  fillPalette?.querySelector<HTMLButtonElement>(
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
fontSizeSelect.addEventListener("change", () => {
  const points = Number(fontSizeSelect.value);
  const size = FONT_SIZES.find((item) => item.points === points);
  const chain = editor.chain().focus();
  if (!size || points === DEFAULT_FONT_POINTS) chain.unsetFontSize().run();
  else chain.setFontSize(size.px).run();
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
  <button type="button" class="insert-menu-item" data-insert="video">Vídeo (YouTube ou Vimeo)</button>
  <button type="button" class="insert-menu-item" data-insert="table">Tabela</button>
  <div class="insert-menu-group">
    <button type="button" class="insert-menu-item has-submenu" data-submenu="elementos">
      Elementos especiais <span>›</span>
    </button>
    <div class="insert-submenu" data-submenu-content="elementos" hidden>
      <button type="button" class="insert-menu-item" data-insert="infobox">Infobox</button>
      <button type="button" class="insert-menu-item" data-insert="photo-gallery">Galeria de fotos</button>
      <button type="button" class="insert-menu-item" data-insert="card-grid">Grade de cards</button>
      <button type="button" class="insert-menu-item" data-insert="action-button">Botão (ingresso, WhatsApp…)</button>
    </div>
  </div>
`;
document.querySelector(".toolbar")?.after(insertMenu);
configureMedia({
  getEditor: () => editor,
  afterInsert: () => {
    updatePreview();
    updateToolbar();
  },
  syncKnownTimestamp: () => syncKnownTimestamp()
});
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
  button.addEventListener("click", showSubmenu);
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
  let inserted: boolean;
  if (active) {
    inserted = editor
      .chain()
      .focus()
      .insertContentAt(active.pos + active.node.nodeSize - 1, nodes)
      .run();
  } else {
    inserted = editor
      .chain()
      .focus()
      .insertContent([{ type: "photoGallery", content: nodes }, { type: "paragraph" }])
      .run();
  }
  if (!inserted) {
    throw new Error("As fotos foram enviadas à biblioteca, mas não puderam ser inseridas neste lugar do documento.");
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
    const previousStatus = saveStatus.textContent;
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
    saveStatus.textContent = dirty ? "Alterações ainda não publicadas" : previousStatus;
    if (uploaded.length > 0) {
      try {
        restoreSelection();
        insertGalleryImages(uploaded);
        updatePreview();
        updateToolbar();
      } catch (error) {
        console.error("Falha ao inserir as fotos da galeria:", error);
        notify(error instanceof Error ? error.message : "As fotos foram enviadas, mas não foi possível inseri-las no documento.");
      }
    }
  });
  input.click();
}
type PickedImage = { src: string; alt: string };
function pickFromComputer(multiple: boolean): Promise<PickedImage[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = multiple;
    input.accept = IMAGE_TYPES.join(",");
    input.addEventListener("cancel", () => resolve([]));
    input.addEventListener("change", async () => {
      const files = [...(input.files ?? [])];
      const uploaded: PickedImage[] = [];
      const previousStatus = saveStatus.textContent;
      try {
        for (const [index, file] of files.entries()) {
          saveStatus.textContent = `Enviando imagem ${index + 1} de ${files.length}...`;
          uploaded.push({ src: await uploadImageFile(file), alt: "" });
        }
      } catch (error) {
        notify(
          error instanceof Error ? error.message : "Não foi possível enviar a imagem."
        );
      }
      saveStatus.textContent = dirty ? "Alterações ainda não publicadas" : previousStatus;
      resolve(uploaded);
    });
    input.click();
  });
}
function pickFromLibrary(): Promise<PickedImage[]> {
  return new Promise((resolve) => {
    setMediaPickHandler((item) => resolve([{ src: item.url, alt: "" }]));
    onMediaDialogClose(() => resolve([]));
    void openMediaLibrary();
  });
}
async function pickFromUrl(): Promise<PickedImage[]> {
  const url = await openModal<string>(
    "url-dialog",
    `<form novalidate>
      <h2>Imagem por endereço (URL)</h2>
      <label for="pick-url">Endereço da imagem</label>
      <input id="pick-url" type="text" placeholder="https://exemplo.com/foto.jpg" />
      <p class="loc-error" role="alert"></p>
      <div class="app-dialog-actions">
        <button type="button" data-cancel>Cancelar</button>
        <button type="submit" class="primary">Usar imagem</button>
      </div>
    </form>`,
    (dialog, finish) => {
      const input = dialog.querySelector<HTMLInputElement>("#pick-url")!;
      const error = dialog.querySelector<HTMLElement>(".loc-error")!;
      dialog.querySelector("[data-cancel]")!.addEventListener("click", () => finish(null));
      dialog.querySelector("form")!.addEventListener("submit", (event) => {
        event.preventDefault();
        const value = input.value.trim();
        if (!/^https?:\/\/\S+$/i.test(value)) {
          error.textContent = "Informe um endereço iniciado por http:// ou https://.";
          return;
        }
        finish(value);
      });
    }
  );
  return url ? [{ src: url, alt: "" }] : [];
}
async function chooseImages(multiple: boolean): Promise<PickedImage[]> {
  type ImageSource = { source: "computer"; images: Promise<PickedImage[]> }
    | { source: "library" | "url" };
  const source = await openModal<ImageSource>(
    "source-dialog",
    `<form method="dialog">
      <h2>De onde vem a imagem?</h2>
      <div class="source-options">
        <button type="button" data-source="computer">Do computador</button>
        <button type="button" data-source="library">Da biblioteca de imagens</button>
        <button type="button" data-source="url">Por endereço (URL)</button>
      </div>
      <div class="app-dialog-actions"><button type="button" data-cancel>Cancelar</button></div>
    </form>`,
    (dialog, finish) => {
      dialog.querySelector("[data-cancel]")!.addEventListener("click", () => finish(null));
      dialog.querySelectorAll<HTMLButtonElement>("[data-source]").forEach((button) => {
        button.addEventListener("click", () => {
          const source = button.dataset.source!;
          if (source === "computer") finish({ source, images: pickFromComputer(multiple) });
          else if (source === "library" || source === "url") finish({ source });
        });
      });
    }
  );
  if (source?.source === "computer") return source.images;
  if (source?.source === "library") return pickFromLibrary();
  if (source?.source === "url") return pickFromUrl();
  return [];
}
function galleryContext(): {
  pos: number;
  node: ProseMirrorNode;
  photoPos: number | null;
} | null {
  const { selection, doc } = editor.state;
  if (selection instanceof NodeSelection && selection.node.type.name === "image") {
    const $pos = doc.resolve(selection.from);
    if ($pos.parent.type.name === "photoGallery") {
      return { pos: $pos.before(), node: $pos.parent, photoPos: selection.from };
    }
  }
  const active = findActiveGallery();
  return active ? { ...active, photoPos: null } : null;
}
function updateGalleryToolbar(): void {
  const ctx = galleryContext();
  galleryToolbar.hidden = ctx === null;
  if (ctx?.photoPos != null) {
    const dom = editor.view.nodeDOM(ctx.photoPos);
    if (dom instanceof HTMLElement && dom.parentElement) {
      const strip = dom.parentElement;
      strip.scrollTo({ left: dom.offsetLeft, behavior: "smooth" });
    }
  }
}
function imageNodes(images: PickedImage[]): { type: string; attrs: PickedImage }[] {
  return images.map(({ src, alt }) => ({ type: "image", attrs: { src, alt } }));
}
function addGalleryPhotos(images: PickedImage[]): void {
  if (images.length === 0) return;
  const ctx = galleryContext();
  if (ctx) {
    const inserted = editor
      .chain()
      .focus()
      .insertContentAt(ctx.pos + ctx.node.nodeSize - 1, imageNodes(images))
      .run();
    if (!inserted) {
      notify("As fotos foram enviadas à biblioteca, mas não puderam ser inseridas nesta galeria.");
      return;
    }
  } else {
    try {
      insertGalleryImages(images);
    } catch (error) {
      console.error("Não foi possível inserir as fotos:", error);
      notify(error instanceof Error ? error.message : "Não foi possível inserir as fotos.");
      return;
    }
  }
  // Seleciona a última foto para que a barra da galeria fique visível.
  let galleryPos = ctx?.pos ?? -1;
  if (!ctx) {
    const limit = editor.state.selection.from;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "photoGallery" && pos < limit) galleryPos = pos;
      return node.type.name !== "photoGallery";
    });
  }
  const gallery = galleryPos >= 0 ? editor.state.doc.nodeAt(galleryPos) : null;
  if (gallery?.type.name === "photoGallery" && gallery.childCount > 0) {
    editor.view.dispatch(
      editor.state.tr.setSelection(
        NodeSelection.create(editor.state.doc, galleryPos + gallery.nodeSize - 2)
      )
    );
  }
  updatePreview();
  updateToolbar();
  updateGalleryToolbar();
}
function moveSibling(pos: number, direction: -1 | 1): number | null {
  const { doc } = editor.state;
  const node = doc.nodeAt(pos);
  if (!node) return null;
  const $pos = doc.resolve(pos);
  const index = $pos.index();
  const neighbour = $pos.parent.maybeChild(index + direction);
  if (!neighbour) return null;
  const newPos = direction === -1 ? pos - neighbour.nodeSize : pos + neighbour.nodeSize;
  const tr = editor.state.tr.delete(pos, pos + node.nodeSize).insert(newPos, node);
  editor.view.dispatch(tr);
  return newPos;
}
[galleryToolbar, infoboxToolbar, cardToolbar, actionButtonToolbar].forEach((bar) => {
  bar.addEventListener("mousedown", (event) => event.preventDefault());
});
actionButtonToolbar.querySelectorAll<HTMLButtonElement>("[data-button-action]").forEach((button) => {
  button.addEventListener("click", () => {
    const position = activeActionButtonPosition();
    if (position === null) return;
    if (button.dataset.buttonAction === "edit") {
      void editActionButton(position);
      return;
    }
    const node = editor.state.doc.nodeAt(position);
    if (!node) return;
    editor
      .chain()
      .focus()
      .deleteRange({ from: position, to: position + node.nodeSize })
      .run();
  });
});
galleryToolbar.querySelectorAll<HTMLButtonElement>("[data-gallery-action]").forEach((button) => {
  button.addEventListener("click", async () => {
    const action = button.dataset.galleryAction;
    const ctx = galleryContext();
    if (!ctx) return;
    if (action === "upload") addGalleryPhotos(await pickFromComputer(true));
    else if (action === "library") addGalleryPhotos(await pickFromLibrary());
    else if (action === "url") addGalleryPhotos(await pickFromUrl());
    else if (action === "organize") {
      const order = await organizeGallery(ctx.node);
      if (order) {
        const tr = reorderChildren(editor.state, ctx.pos, ctx.node, order);
        if (tr) {
          editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, ctx.pos + 1)));
        }
        else if (editor.state.doc.nodeAt(ctx.pos) !== ctx.node) {
          notify("A galeria foi alterada. Abra a organização novamente.");
        }
      }
    }
    else if (action === "remove") {
      editor.view.dispatch(editor.state.tr.delete(ctx.pos, ctx.pos + ctx.node.nodeSize));
      editor.commands.focus();
    } else if (ctx.photoPos === null) {
      notify("Clique primeiro em uma foto da galeria.");
    } else if (action === "remove-photo") {
      editor.view.dispatch(editor.state.tr.delete(ctx.photoPos, ctx.photoPos + 1));
      editor.commands.focus();
    } else if (action === "alt") {
      const image = editor.state.doc.nodeAt(ctx.photoPos);
      const text = await askText(
        "Descrição da foto",
        "Descreva a foto para quem não consegue vê-la",
        (image?.attrs.alt as string) ?? ""
      );
      if (text !== null && image) {
        editor.view.dispatch(
          editor.state.tr.setNodeMarkup(ctx.photoPos, undefined, { ...image.attrs, alt: text })
        );
      }
    } else if (action === "before" || action === "after") {
      const moved = moveSibling(ctx.photoPos, action === "before" ? -1 : 1);
      if (moved !== null) {
        editor.view.dispatch(
          editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, moved))
        );
      }
    }
    updatePreview();
    updateGalleryToolbar();
  });
});
infoboxToolbar.querySelector('[data-infobox-action="image"]')!.addEventListener("click", async () => {
  const position = activeInfoboxPosition;
  if (position === null) return;
  const [image] = await chooseImages(false);
  const infobox = editor.state.doc.nodeAt(position);
  if (!image || infobox?.type.name !== "infobox") return;
  const first = infobox.firstChild;
  const at = position + 1 + (first?.type.name === "heading" ? first.nodeSize : 0);
  editor.chain().focus().insertContentAt(at, imageNodes([image])).run();
  updatePreview();
});
cardToolbar.querySelectorAll<HTMLButtonElement>("[data-card-action]").forEach((button) => {
  const action = button.dataset.cardAction;
  if (action !== "before" && action !== "after" && action !== "logo") return;
  button.addEventListener("click", async () => {
    const position = activeCardPosition;
    if (position === null) return;
    if (action === "logo") {
      const [image] = await chooseImages(false);
      const card = editor.state.doc.nodeAt(position);
      if (!image || card?.type.name !== "card") return;
      const hasLogo = card.firstChild?.type.name === "image";
      const tr = editor.state.tr;
      if (hasLogo) tr.delete(position + 1, position + 1 + card.firstChild!.nodeSize);
      tr.insert(position + 1, editor.schema.nodes.image.create(image));
      editor.view.dispatch(tr);
    } else {
      const moved = moveSibling(position, action === "before" ? -1 : 1);
      if (moved !== null) {
        editor.view.dispatch(editor.state.tr.setSelection(TextSelection.near(editor.state.doc.resolve(moved + 1))));
        editor.commands.focus();
      }
    }
    updateCardToolbar();
    updatePreview();
  });
});
async function insertVideo(): Promise<void> {
  const restoreSelection = captureEditorSelection();
  const result = await openModal<{ src: string; title: string }>(
    "text-dialog",
    `<form novalidate>
      <h2>Inserir vídeo</h2>
      <label for="video-url">Endereço do vídeo (YouTube ou Vimeo)</label>
      <input id="video-url" type="url" placeholder="https://www.youtube.com/watch?v=..." />
      <label for="video-title">Descrição do vídeo (para quem não enxerga a tela)</label>
      <input id="video-title" type="text" placeholder="Ex.: Trailer do espetáculo" />
      <p class="people-error" role="alert" hidden></p>
      <div class="app-dialog-actions">
        <button type="button" data-cancel>Cancelar</button>
        <button type="submit" class="primary">Inserir</button>
      </div>
    </form>`,
    (dialog, finish) => {
      const url = dialog.querySelector<HTMLInputElement>("#video-url")!;
      const title = dialog.querySelector<HTMLInputElement>("#video-title")!;
      const error = dialog.querySelector<HTMLElement>(".people-error")!;
      dialog.querySelector("[data-cancel]")!.addEventListener("click", () => finish(null));
      dialog.querySelector("form")!.addEventListener("submit", (event) => {
        event.preventDefault();
        const src = toEmbedUrl(url.value);
        if (!src) {
          error.textContent = "Use um link de vídeo do YouTube ou do Vimeo.";
          error.hidden = false;
          url.focus();
          return;
        }
        finish({ src, title: title.value.trim() || "Vídeo" });
      });
    }
  );
  restoreSelection();
  if (!result) return;
  editor
    .chain()
    .focus()
    .insertContent([{ type: "video", attrs: result }, { type: "paragraph" }])
    .run();
}
insertMenu.querySelectorAll<HTMLButtonElement>("[data-insert]").forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.dataset.insert;
    switch (action) {
      case "action-button": {
        insertMenu.hidden = true;
        void editActionButton(null);
        break;
      }
      case "video": {
        insertMenu.hidden = true;
        void insertVideo();
        break;
      }
      case "photo-gallery": {
        insertMenu.hidden = true;
        void chooseImages(true).then(addGalleryPhotos);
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
        input.type = "text";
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
        input.accept = IMAGE_TYPES.join(",");
        input.addEventListener("change", async () => {
          const file = input.files?.[0];
          if (!file) return;
          const previousStatus = saveStatus.textContent;
          try {
            saveStatus.textContent = "Enviando imagem...";
            const src = await uploadImageFile(file);
            restoreSelection();
            const inserted = editor
              .chain()
              .focus()
              .setImage({ src, alt: file.name })
              .run();
            if (!inserted) {
              throw new Error("A imagem foi enviada à biblioteca, mas não pôde ser inserida aqui. Escolha outro lugar no documento.");
            }
            updatePreview();
            updateToolbar();
          } catch (error) {
            console.error("Erro ao inserir imagem:", error);
            notify(error instanceof Error ? error.message : "Não foi possível inserir a imagem.");
            saveStatus.textContent = dirty ? "Alterações ainda não publicadas" : previousStatus;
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
                          content: [{ type: "text", text: "Data" }]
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
  const content = demoteLegacyHeadings(raw.trim());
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
    currentOgImage = page.ogImage ?? null;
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
  await offerDraftRestore();
}
// Documento HTML em branco, ainda sem arquivo no projeto.
function startBlankDocument(): void {
  isLoadingPage = true;
  currentSlug = null;
  knownUpdatedAt = null;
  currentOgImage = null;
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
function discardDraft(): void {
  window.clearTimeout(draftTimer);
  draftTimer = undefined;
  clearDraft(localStorage, currentSlug);
}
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
    const slug = await openPagesDialog(pages, currentSlug);
    if (!slug) return;
    if (slug === currentSlug && !dirty) return;
    if (!(await confirmDiscardChanges("Abrir outra página"))) return;
    discardDraft();
    await openPage(slug);
  } catch (error) {
    console.error("Falha ao carregar as páginas existentes:", error);
    notify(error instanceof Error ? error.message : "Não foi possível carregar as páginas existentes.");
  }
}
// Novo documento já com a estrutura de uma página de espetáculo.
async function createShowFromTemplate(): Promise<void> {
  clearNotice();
  if (!(await confirmDiscardChanges("Criar um novo espetáculo"))) return;
  discardDraft();
  startBlankDocument();
  isLoadingPage = true;
  editor.commands.setContent(SHOW_TEMPLATE_HTML, { emitUpdate: false });
  isLoadingPage = false;
  dirty = true;
  saveStatus.textContent = "Modelo de espetáculo: preencha os campos entre [colchetes]";
  updatePreview();
  updateToolbar();
  titleInput.focus();
}
async function createPage(): Promise<void> {
  clearNotice();
  if (!(await confirmDiscardChanges("Criar um novo documento"))) return;
  discardDraft();
  startBlankDocument();
  titleInput.focus();
}
// Dimensões e versões reduzidas das imagens (srcset); sem isso a página
// ainda funciona, apenas sem essa otimização.
let people: PersonLink[] = [];
let peopleLoaded = false;
async function refreshPeople(): Promise<void> {
  try {
    const response = await fetch("/api/people", { cache: "no-store" });
    if (response.ok) {
      people = (await response.json()).people ?? [];
      peopleLoaded = true;
    }
  } catch (error) {
    console.error("Falha ao ler a lista de pessoas:", error);
  }
}
let mediaInfo: MediaInfo = {};
async function refreshMediaInfo(): Promise<void> {
  try {
    const response = await fetch("/api/media-info");
    if (response.ok) mediaInfo = (await response.json()).media ?? {};
  } catch (error) {
    console.error("Falha ao ler as versões das imagens:", error);
  }
}
// Documento HTML completo, gerado pelo mesmo renderer do site público.
function buildDocumentHtml(
  slug: string,
  title: string,
  content: string,
  ogImage: string | null
): string {
  const current: PageRecord = {
    slug,
    title,
    content,
    published: true,
    ogImage: ogImage ?? undefined
  };
  const publishedPages: PageRecord[] = pages
    .filter((page) => page.slug !== slug && page.published)
    .map((page) => ({ ...page, content: "", updatedAt: undefined }));
  publishedPages.push(current);
  return renderPageDocument(current, {
    pages: publishedPages,
    stylesheet: { href: "/src/site/style.css" },
    stored: true,
    media: mediaInfo
  });
}
// Escolhe título, nome do arquivo e pasta. Devolve null se cancelado.
async function chooseDocumentLocation(): Promise<{ slug: string; title: string } | null> {
  let title = titleInput.value.trim();
  if (currentSlug) return { slug: currentSlug, title };
  const choice = await openLocationDialog(pages, { mode: "create", title });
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
function imageNodesInDocument(): { pos: number; src: string; alt: string }[] {
  const found: { pos: number; src: string; alt: string }[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "image") {
      found.push({ pos, src: String(node.attrs.src ?? ""), alt: String(node.attrs.alt ?? "") });
    }
  });
  return found;
}
async function describeImages(): Promise<void> {
  const missing = imageNodesInDocument().filter((image) => !image.alt.trim());
  if (!missing.length) return;
  const texts = await openDescribeDialog(missing);
  if (!texts) return;
  const transaction = editor.state.tr;
  missing.forEach((image, index) => {
    if (!texts[index]) return;
    const node = editor.state.doc.nodeAt(image.pos);
    if (node) transaction.setNodeMarkup(image.pos, undefined, { ...node.attrs, alt: texts[index] });
  });
  editor.view.dispatch(transaction);
}
async function optimizeImages(sources: string[]): Promise<void> {
  saveStatus.textContent = "Otimizando fotos...";
  let optimized = 0;
  for (const src of sources) {
    try {
      const blob = await (await fetch(src, { cache: "no-store" })).blob();
      const name = decodeURIComponent(src.split("/").pop() ?? "foto");
      const smaller = await compressImage(blob, name, true);
      if (!smaller.changed) continue;
      const newSrc = await uploadImageFile(new File([smaller.blob], smaller.name, { type: smaller.blob.type }));
      const transaction = editor.state.tr;
      for (const image of imageNodesInDocument()) {
        if (image.src !== src) continue;
        const node = editor.state.doc.nodeAt(image.pos);
        if (node) transaction.setNodeMarkup(image.pos, undefined, { ...node.attrs, src: newSrc });
      }
      editor.view.dispatch(transaction);
      optimized++;
    } catch (error) {
      console.error("Falha ao otimizar a foto:", src, error);
    }
  }
  saveStatus.textContent = "Alterações ainda não publicadas";
  if (optimized < sources.length) {
    notify("Algumas fotos não puderam ser otimizadas. Você pode publicar mesmo assim ou trocá-las por versões menores.");
  }
}
async function measureLibraryImages(html: string): Promise<Record<string, number>> {
  const sizes: Record<string, number> = {};
  await Promise.all(
    libraryImagesIn(html).map(async (src) => {
      try {
        sizes[src] = (await (await fetch(src, { cache: "no-store" })).blob()).size;
      } catch {
        // Imagem indisponível: não entra na conta de peso.
      }
    })
  );
  return sizes;
}
// Revisão antes de publicar. Devolve false se a pessoa quiser voltar a editar.
async function reviewBeforePublish(title: string, slug: string): Promise<boolean> {
  for (let round = 0; round < 10; round++) {
    const html = editor.getHTML();
    const issues = reviewDocument({
      title,
      html,
      pageSlugs: pages.map((page) => page.slug),
      imageSizes: await measureLibraryImages(html),
      slug,
      people: peopleLoaded ? people.map((person) => person.name) : undefined
    });
    if (!issues.length) return true;
    const choice = await openReviewDialog(issues);
    if (choice === null) return false;
    if (choice === "publish") return true;
    if (choice === "describe-images") await describeImages();
    else if (choice === "edit-people") {
      const names = issues.find((issue) => issue.fix === "edit-people")?.names ?? [];
      if (await openPeopleDialog(names)) await refreshPeople();
    } else {
      const heavy = issues.find((issue) => issue.fix === "optimize-images")?.images ?? [];
      await optimizeImages(heavy);
    }
  }
  return true;
}
// Devolve a imagem escolhida para o compartilhamento como Blob (ainda não convertida).
async function pickOgBlob(source: OgSource): Promise<Blob | null> {
  if (source === "computer") {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = IMAGE_TYPES.join(",");
      input.addEventListener("cancel", () => resolve(null));
      input.addEventListener("change", () => resolve(input.files?.[0] ?? null));
      input.click();
    });
  }
  const [picked] = source === "library" ? await pickFromLibrary() : await pickFromUrl();
  return picked ? fetchImageBlob(picked.src) : null;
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
    await refreshPeople();
    if (!(await reviewBeforePublish(title, slug))) return;
    const content = editor.getHTML();
    await refreshMediaInfo();
    const overwrite = slug === currentSlug;
    if (!overwrite && pages.some((page) => page.slug === slug)) {
      notify("Já existe uma página com esse endereço. Escolha outra pasta ou outro nome.");
      return;
    }
    const ogChoice = await openOgDialog(currentOgImage, pickOgBlob);
    if (!ogChoice) return;
    saveStatus.textContent = "Publicando...";
    let ogImage = currentOgImage;
    if (ogChoice.kind === "default") ogImage = null;
    else if (ogChoice.kind === "new") ogImage = await saveOgImage(slug, ogChoice.blob);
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
          documentHtml: buildDocumentHtml(slug, title, content, ogImage)
        })
      }
    );
    if (!response.ok) {
      saveStatus.textContent = "Erro ao publicar";
      notify(await readError(response));
      return;
    }
    const result: { page: LoadedPage } = await response.json();
    currentOgImage = ogImage;
    discardDraft();
    clearDraft(localStorage, null);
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
    discardDraft();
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
    preview: true,
    media: mediaInfo,
    people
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
pageNewShowButton.addEventListener("click", () => void createShowFromTemplate());
peopleListButton.addEventListener("click", () => {
  void openPeopleDialog().then(async (saved) => {
    if (saved) {
      await refreshPeople();
      updatePreview();
    }
  });
});
pageDeleteButton.addEventListener("click", () => void deletePage());
pagePublishButton.addEventListener("click", () => void publishPage());
pagePublishQuickButton.addEventListener("click", () => void publishPage());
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
  flushDraft();
  if (dirty) event.preventDefault();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushDraft();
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
    void refreshMediaInfo();
    void refreshPeople();
  } catch (error) {
    console.error("Falha ao listar as páginas:", error);
    saveStatus.textContent = "Erro ao carregar (o servidor do editor está ativo?)";
    return;
  }
  const wanted = new URL(window.location.href).searchParams.get("pagina");
  const requested = pages.find((page) => page.slug === wanted);
  if (requested) await openPage(requested.slug);
  else {
    startBlankDocument();
    await offerDraftRestore();
  }
}
void initialize();
