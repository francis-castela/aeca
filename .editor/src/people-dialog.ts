import { openModal } from "./dialogs";
import { escapeHtml } from "./util";

export type Person = { name: string; url: string };

const key = (name: string): string => name.trim().replace(/\s+/g, " ").toLowerCase();

async function readError(response: Response): Promise<string> {
  try {
    return (await response.json()).error ?? "Não foi possível salvar a lista.";
  } catch {
    return "Não foi possível salvar a lista.";
  }
}

/**
 * Tela simples para editar a lista de pessoas (nome + link). `missing` traz
 * nomes que ainda não estão na lista, já preenchidos para receber o link.
 * Devolve true se a lista foi salva.
 */
export async function openPeopleDialog(missing: string[] = []): Promise<boolean | null> {
  let people: Person[] = [];
  try {
    const response = await fetch("/api/people", { cache: "no-store" });
    if (response.ok) people = (await response.json()).people ?? [];
  } catch (error) {
    console.error("Falha ao ler a lista de pessoas:", error);
  }
  const known = new Set(people.map((person) => key(person.name)));
  const rows: { name: string; url: string; fresh: boolean }[] = [
    ...missing.filter((name) => !known.has(key(name))).map((name) => ({ name, url: "", fresh: true })),
    ...people.map((person) => ({ ...person, fresh: false }))
  ];

  const rowHtml = (row: { name: string; url: string; fresh: boolean }): string => `<tr data-fresh="${row.fresh}">
      <td><input type="text" data-field="name" value="${escapeHtml(row.name)}" aria-label="Nome" /></td>
      <td><input type="url" data-field="url" value="${escapeHtml(row.url)}" placeholder="https://www.instagram.com/..." aria-label="Link" /></td>
      <td><button type="button" data-remove aria-label="Remover ${escapeHtml(row.name)}" title="Remover">✕</button></td>
    </tr>`;

  return openModal<boolean>(
    "people-dialog review-dialog",
    `<form novalidate>
      <h2>Lista de pessoas</h2>
      <p>Quando um destes nomes aparece em uma tabela de espetáculo, ele vira link para o endereço ao lado. Escreva o nome exatamente como aparece nas tabelas.</p>
      <input type="search" data-search placeholder="Buscar pessoa..." aria-label="Buscar pessoa" />
      <div class="people-scroll"><table class="people-table"><thead><tr><th>Nome</th><th>Link</th><th></th></tr></thead>
        <tbody>${rows.map(rowHtml).join("")}</tbody></table></div>
      <p class="people-error" role="alert" hidden></p>
      <div class="app-dialog-actions">
        <button type="button" data-add>Adicionar pessoa</button>
        <button type="button" data-cancel>Cancelar</button>
        <button type="submit" class="primary">Salvar lista</button>
      </div>
    </form>`,
    (dialog, finish) => {
      const body = dialog.querySelector("tbody")!;
      const error = dialog.querySelector<HTMLElement>(".people-error")!;
      const showError = (message: string): void => {
        error.textContent = message;
        error.hidden = !message;
      };
      const search = dialog.querySelector<HTMLInputElement>("[data-search]")!;
      search.addEventListener("input", () => {
        const term = key(search.value);
        body.querySelectorAll<HTMLTableRowElement>("tr").forEach((row) => {
          const name = row.querySelector<HTMLInputElement>('[data-field="name"]')!.value;
          row.hidden = !!term && !key(name).includes(term);
        });
      });
      dialog.querySelector("[data-add]")!.addEventListener("click", () => {
        body.insertAdjacentHTML("afterbegin", rowHtml({ name: "", url: "", fresh: false }));
        body.querySelector<HTMLInputElement>("input")!.focus();
      });
      body.addEventListener("click", (event) => {
        const button = (event.target as HTMLElement).closest("[data-remove]");
        if (button) button.closest("tr")!.remove();
      });
      dialog.querySelector("[data-cancel]")!.addEventListener("click", () => finish(null));
      dialog.querySelector("form")!.addEventListener("submit", async (event) => {
        event.preventDefault();
        const list: Person[] = [];
        const seen = new Set<string>();
        for (const row of body.querySelectorAll<HTMLTableRowElement>("tr")) {
          const name = row.querySelector<HTMLInputElement>('[data-field="name"]')!.value.trim();
          const url = row.querySelector<HTMLInputElement>('[data-field="url"]')!.value.trim();
          if (!name && !url) continue;
          // Nomes sugeridos que ficaram sem link simplesmente não entram na lista.
          if (name && !url && row.dataset.fresh === "true") continue;
          if (!name) return showError("Há um link sem nome.");
          if (!/^https?:\/\/\S+$/i.test(url)) {
            return showError(`O link de “${name}” precisa começar com http:// ou https://.`);
          }
          if (seen.has(key(name))) return showError(`“${name}” aparece mais de uma vez.`);
          seen.add(key(name));
          list.push({ name, url });
        }
        const response = await fetch("/api/people", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ people: list })
        });
        if (!response.ok) return showError(await readError(response));
        finish(true);
      });
    }
  );
}
