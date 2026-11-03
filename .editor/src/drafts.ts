/**
 * Rascunho automático no navegador. Fica só no localStorage deste computador:
 * nada é publicado e nenhum arquivo do projeto é alterado.
 */

export type Draft = {
  /** Endereço da página aberta; `null` para documento novo. */
  slug: string | null;
  title: string;
  html: string;
  /** `updatedAt` da página no disco quando a edição começou. */
  baseUpdatedAt: string | null;
  savedAt: string;
};

export type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const PREFIX = "aeca-editor-draft:v1:";
const NEW_DOCUMENT_KEY = "__novo__";

const keyFor = (slug: string | null) => `${PREFIX}${slug ?? NEW_DOCUMENT_KEY}`;

export function saveDraft(storage: DraftStorage, draft: Omit<Draft, "savedAt">, now = new Date()): boolean {
  try {
    storage.setItem(keyFor(draft.slug), JSON.stringify({ ...draft, savedAt: now.toISOString() }));
    return true;
  } catch {
    // Cota cheia ou armazenamento bloqueado: o editor continua funcionando.
    return false;
  }
}

export function loadDraft(storage: DraftStorage, slug: string | null): Draft | null {
  try {
    const raw = storage.getItem(keyFor(slug));
    if (!raw) return null;
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    const d = data as Record<string, unknown>;
    if (typeof d.title !== "string" || typeof d.html !== "string" || typeof d.savedAt !== "string") return null;
    return {
      slug,
      title: d.title,
      html: d.html,
      baseUpdatedAt: typeof d.baseUpdatedAt === "string" ? d.baseUpdatedAt : null,
      savedAt: d.savedAt
    };
  } catch {
    return null;
  }
}

export function clearDraft(storage: DraftStorage, slug: string | null): void {
  try {
    storage.removeItem(keyFor(slug));
  } catch {
    // Sem acesso ao armazenamento: nada a limpar.
  }
}

/** Texto curto para o aviso "Encontramos um rascunho de …". */
export function describeDraftAge(savedAt: string, now = new Date()): string {
  const minutes = Math.max(0, Math.round((now.getTime() - new Date(savedAt).getTime()) / 60000));
  if (minutes < 1) return "agora há pouco";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  return `há ${days} ${days === 1 ? "dia" : "dias"}`;
}
