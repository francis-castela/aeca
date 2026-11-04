/**
 * Modelo "Novo espetáculo": a mesma estrutura das páginas de espetáculo já
 * publicadas (infobox, ingressos, classificação, elenco e ficha técnica).
 * Os textos entre colchetes são campos a preencher; a revisão antes de
 * publicar avisa se algum ficar para trás.
 */

const TABLE = 'data-header-background="#eee4da" data-body-background="#fffdf9"';

const cell = (text: string, align: "left" | "right" | "center" = "left", tag = "td"): string =>
  `<${tag}><p style="text-align: ${align}">${text}</p></${tag}>`;

const card = (category: string, name: string): string =>
  `<div data-card="true" class="editor-card"><p class="card-category">${category}</p><p class="card-institution"><strong>${name}</strong></p></div>`;

const infoRow = (label: string, ...lines: string[]): string =>
  `<tr>${cell(label, "right")}<td>${lines
    .map((line) => `<p style="text-align: left">${line}</p>`)
    .join("")}</td></tr>`;

export const SHOW_TEMPLATE_HTML = [
  `<aside data-alignment="right" class="editor-infobox" data-infobox="true">`,
  `<p style="text-align: center">[Clique nesta caixa e use “Adicionar imagem” para colocar o cartaz]</p>`,
  `<table ${TABLE}><tbody>`,
  infoRow("Apresentações", "[DD/MM - HH:MM]", "[DD/MM - HH:MM]"),
  infoRow("Locais", "[Nome do local]", "[Rua, número, bairro, cidade - UF]"),
  `</tbody></table></aside>`,
  `<p>[Escreva aqui a sinopse do espetáculo. Este primeiro parágrafo também aparece na lista de espetáculos e ao compartilhar a página]</p>`,
  `<h3>Venda de ingressos</h3>`,
  `<div class="editor-button-block" data-action-button="true" data-align="full"><a class="editor-button" href="" data-kind="ticket" style="background-color: rgb(125, 38, 48); color: rgb(255, 255, 255)">Comprar ingresso</a></div>`,
  `<table ${TABLE}><tbody>`,
  `<tr>${cell("INGRESSOS", "center", "th")}${cell("INTEIRA", "center", "th")}${cell("MEIA", "center", "th")}</tr>`,
  `<tr>${cell("[1º LOTE]", "center")}${cell("[R$ 00,00]", "center")}${cell("[R$ 00,00]", "center")}</tr>`,
  `<tr>${cell("[2º LOTE]", "center")}${cell("[R$ 00,00]", "center")}${cell("[R$ 00,00]", "center")}</tr>`,
  `</tbody></table>`,
  `<h3>Autoclassificação indicativa</h3>`,
  `<table ${TABLE}><tbody><tr><td><p style="text-align: left">[Não recomendado para menores de XX anos.]</p><p style="text-align: left">[Contém: ...]</p></td></tr></tbody></table>`,
  `<h3>Elenco</h3>`,
  `<table ${TABLE}><tbody>`,
  `<tr>${cell("PERSONAGEM", "right", "th")}${cell("ATOR / ATRIZ", "left", "th")}</tr>`,
  `<tr>${cell("[Personagem]", "right")}${cell("[Nome do ator ou atriz]", "left")}</tr>`,
  `<tr>${cell("[Personagem]", "right")}${cell("[Nome do ator ou atriz]", "left")}</tr>`,
  `</tbody></table>`,
  `<h3>Ficha técnica</h3>`,
  `<table ${TABLE}><tbody>`,
  `<tr>${cell("FUNÇÃO", "right", "th")}${cell("RESPONSÁVEL", "left", "th")}</tr>`,
  `<tr>${cell("Direção", "right")}${cell("[Nome]", "left")}</tr>`,
  `<tr>${cell("[Função]", "right")}${cell("[Nome]", "left")}</tr>`,
  `</tbody></table>`,
  `<h3>Apoiadores do espetáculo</h3>`,
  `<p>Este espetáculo contou com o apoio das seguintes instituições:</p>`,
  `<div data-card-grid="true" class="editor-card-grid">`,
  card("INSTITUCIONAL", "Prefeitura de Itajaí"),
  card("INSTITUCIONAL", "Fundação Cultural de Itajaí"),
  card("INSTITUCIONAL", "UNIVALI - Universidade do Vale do Itajaí"),
  card("Espaço cultural", "Casa da Cultura Dide Brandão"),
  card("Parceria local", "Tupã Contabilidade"),
  `</div>`
].join("");
