import { openModal } from "./dialogs";
import { escapeHtml } from "./util";
import type { ReviewIssue } from "./review";

export type ReviewChoice = "publish" | "optimize-images" | "edit-people";

const FIX_LABELS: Record<NonNullable<ReviewIssue["fix"]>, string> = {
  "optimize-images": "Otimizar fotos",
  "edit-people": "Adicionar à lista"
};

/** Mostra os problemas encontrados. Devolve `null` quando a pessoa volta para corrigir. */
export function openReviewDialog(issues: ReviewIssue[]): Promise<ReviewChoice | null> {
  const hasError = issues.some((issue) => issue.level === "erro");
  const items = issues
    .map(
      (issue, index) => `<li class="review-item review-${issue.level}">
        <span class="review-icon" aria-hidden="true">${issue.level === "erro" ? "⛔" : "⚠️"}</span>
        <span class="review-text">${escapeHtml(issue.message)}</span>
        ${issue.fix ? `<button type="button" data-fix="${index}">${FIX_LABELS[issue.fix]}</button>` : ""}
      </li>`
    )
    .join("");
  return openModal<ReviewChoice>(
    "review-dialog",
    `<form method="dialog">
      <h2>Revisar antes de publicar</h2>
      <p>${
        hasError
          ? "Encontramos coisas que merecem atenção antes de a página ir ao ar:"
          : "Está quase tudo certo. Confira estes avisos:"
      }</p>
      <ul class="review-list">${items}</ul>
      <div class="app-dialog-actions">
        <button type="button" data-back class="primary" autofocus>Voltar e corrigir</button>
        <button type="button" data-publish>Publicar mesmo assim</button>
      </div>
    </form>`,
    (dialog, finish) => {
      dialog.querySelector("[data-back]")!.addEventListener("click", () => finish(null));
      dialog.querySelector("[data-publish]")!.addEventListener("click", () => finish("publish"));
      dialog.querySelectorAll<HTMLButtonElement>("[data-fix]").forEach((button) => {
        button.addEventListener("click", () => {
          const fix = issues[Number(button.dataset.fix)].fix;
          if (fix) finish(fix);
        });
      });
    }
  );
}
