/**
 * Distribui os cards em linhas que preenchem todo o espaço disponível, mesmo
 * ao lado de uma infobox flutuante, e iguala a altura dos cards de cada linha.
 * Precisa ser JavaScript: os cards são inline-block (para contornar a infobox)
 * e CSS sozinho não consegue nem preencher o espaço ao lado dela nem igualar
 * alturas nesse layout. Sem JavaScript os cards continuam legíveis, em
 * colunas de largura fixa. A função é autocontida: também é serializada para
 * dentro das páginas publicadas.
 */
export function equalizeCardRows(root: ParentNode): void {
  const GAP = 16;
  const MIN = 190;
  const grids = Array.from(root.querySelectorAll<HTMLElement>(".editor-card-grid"));
  grids.forEach((grid) => {
    const cards = Array.from(grid.children).filter((el): el is HTMLElement =>
      el.classList.contains("editor-card")
    );
    cards.forEach((card) => {
      card.style.width = "";
      card.style.minHeight = "";
      card.style.marginRight = "";
    });
    if (window.innerWidth <= 600 || !cards.length) return;
    const page = grid.closest(".page-content, .tiptap-content") ?? grid.parentElement!;
    const infoboxes = Array.from(page.querySelectorAll<HTMLElement>(".editor-infobox"));
    const full = grid.clientWidth - GAP;
    const rows: HTMLElement[][] = [];
    let i = 0;
    while (i < cards.length) {
      const top = cards[i].getBoundingClientRect().top;
      const gridLeft = grid.getBoundingClientRect().left;
      let avail = full;
      for (const box of infoboxes) {
        const rect = box.getBoundingClientRect();
        const style = getComputedStyle(box);
        if (rect.top > top + 1 || rect.bottom + parseFloat(style.marginBottom) <= top + 1) continue;
        const room =
          style.float === "left"
            ? gridLeft + grid.clientWidth - GAP - (rect.right + parseFloat(style.marginRight))
            : rect.left - parseFloat(style.marginLeft) - gridLeft;
        avail = Math.min(avail, room);
      }
      // Sem espaço útil ao lado da infobox: a linha desce para depois dela.
      const space = avail >= MIN ? avail : full;
      const columns = Math.max(1, Math.floor((space + GAP) / (MIN + GAP)));
      const width = Math.floor((space + GAP) / columns - GAP);
      const row = cards.slice(i, i + columns);
      row.forEach((card, index) => {
        card.style.width = `${width}px`;
        if (index === row.length - 1 && row.length === columns) card.style.marginRight = "0";
      });
      // Última linha incompleta mantém a largura das colunas.
      rows.push(row);
      i += columns;
    }
    rows.forEach((row) => {
      if (row.length < 2) return;
      const tallest = Math.max(...row.map((card) => card.offsetHeight));
      row.forEach((card) => (card.style.minHeight = `${tallest}px`));
    });
  });
}

export const CARDS_SCRIPT = `<script>
(function () {
  var equalize = ${equalizeCardRows.toString()};
  var run = function () { equalize(document); };
  run();
  window.addEventListener("load", run);
  window.addEventListener("resize", run);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(run);
})();
</script>`;
