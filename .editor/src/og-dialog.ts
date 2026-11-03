import { openModal } from "./dialogs";
import { convertToOgJpeg } from "./og-image";
import { DEFAULT_OG_IMAGE } from "../../src/shared/page-renderer";

export type OgSource = "computer" | "library" | "url";
export type OgChoice =
  | { kind: "keep" }
  | { kind: "default" }
  | { kind: "new"; blob: Blob };

/** Escolha da imagem de compartilhamento, na hora de publicar. `null` = cancelou. */
export function openOgDialog(
  currentPath: string | null,
  pickBlob: (source: OgSource) => Promise<Blob | null>
): Promise<OgChoice | null> {
  const initial = currentPath ?? DEFAULT_OG_IMAGE;
  return openModal<OgChoice>(
    "og-dialog",
    `<form method="dialog">
      <h2>Imagem de compartilhamento</h2>
      <p>É a imagem que aparece quando o link da página é enviado por WhatsApp, Facebook e outras redes.</p>
      <figure class="og-preview">
        <img data-og-preview src="${initial}" alt="Imagem de compartilhamento atual" />
        <figcaption data-og-info>${
          currentPath ? "Imagem atual desta página." : "Padrão: logo da A.E.C.A."
        }</figcaption>
      </figure>
      <div class="source-options">
        <button type="button" data-source="computer">Do computador</button>
        <button type="button" data-source="library">Da biblioteca de imagens</button>
        <button type="button" data-source="url">Por endereço (URL)</button>
        <button type="button" data-default>Usar a logo padrão</button>
      </div>
      <p class="loc-error" role="alert"></p>
      <div class="app-dialog-actions">
        <button type="button" data-cancel>Cancelar</button>
        <button type="button" data-publish class="primary">Publicar</button>
      </div>
    </form>`,
    (dialog, finish) => {
      const preview = dialog.querySelector<HTMLImageElement>("[data-og-preview]")!;
      const info = dialog.querySelector<HTMLElement>("[data-og-info]")!;
      const error = dialog.querySelector<HTMLElement>(".loc-error")!;
      let choice: OgChoice = { kind: "keep" };
      let objectUrl: string | null = null;
      const setPreview = (src: string): void => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = src.startsWith("blob:") ? src : null;
        preview.src = src;
      };
      dialog.querySelectorAll<HTMLButtonElement>("[data-source]").forEach((button) => {
        button.addEventListener("click", async () => {
          error.textContent = "";
          try {
            const picked = await pickBlob(button.dataset.source as OgSource);
            if (!picked) return;
            info.textContent = "Convertendo para JPG...";
            const jpeg = await convertToOgJpeg(picked);
            choice = { kind: "new", blob: jpeg };
            setPreview(URL.createObjectURL(jpeg));
            info.textContent = `Pronta: JPG de ${Math.round(jpeg.size / 1024)} KB.`;
          } catch (problem) {
            info.textContent = "";
            error.textContent =
              problem instanceof Error ? problem.message : "Não foi possível usar essa imagem.";
          }
        });
      });
      dialog.querySelector("[data-default]")!.addEventListener("click", () => {
        error.textContent = "";
        choice = { kind: "default" };
        setPreview(DEFAULT_OG_IMAGE);
        info.textContent = "Padrão: logo da A.E.C.A.";
      });
      dialog.querySelector("[data-cancel]")!.addEventListener("click", () => finish(null));
      dialog.querySelector("[data-publish]")!.addEventListener("click", () => finish(choice));
    }
  );
}
