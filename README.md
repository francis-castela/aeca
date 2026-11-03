# A.E.C.A. — site e editor

Site estático (Vite + TypeScript) publicado no GitHub Pages e editor editorial local (Tiptap).

## Comandos

- `npm start` — editor + servidor local (`/editor.html`) e site em desenvolvimento.
- `npm run build` — typecheck e geração do site estático em `dist/`.
- `npm run editor-server` — somente a API local (127.0.0.1:4179). Nunca é usada pelo site publicado.

## Páginas

Cada página é um **arquivo HTML** dentro do projeto, com o slug como caminho. `espetaculos/2026/nome-do-espetaculo`
é gravado em `espetaculos/2026/nome-do-espetaculo.html` e publicado em `/espetaculos/2026/nome-do-espetaculo.html`
(URLs de QR codes continuam válidas se o slug não mudar). Páginas novas nunca são gravadas como JSON; JSONs antigos
(`conteudo/paginas` e pastas do projeto) continuam sendo lidos e, ao publicar de novo a página, o HTML os substitui.

O menu **Arquivo** do editor tem somente:

- **Novo documento** — começa um documento HTML em branco (ainda sem arquivo). Pede confirmação se houver alterações não publicadas.
- **Abrir páginas existentes** — lista e carrega um HTML existente (com busca por título ou endereço).
- **Publicar página** (`Ctrl+S`) — grava o HTML e o marca como publicado. Em documento novo, pede título e nome do arquivo
  e depois a pasta, em um explorador dentro do editor (oculta diretórios iniciados por ponto, protege diretórios do
  sistema e permite criar pastas). Em página aberta, regrava o mesmo arquivo (com proteção contra edição obsoleta).
  Nunca sobrescreve outra página.
- **Excluir página** — remove o arquivo HTML aberto (com confirmação) e volta a um documento em branco.

Não há salvamento automático: o que não foi publicado fica só no editor. O arquivo guarda o título, o status e a data em
`<meta name="aeca-page-title|aeca-page-published|aeca-page-updated-at">`, e o conteúdo editável entre
`<!--aeca-content-start-->` e `<!--aeca-content-end-->`.

- Só páginas com `aeca-page-published` diferente de `false` entram no build.
- A página `inicio`, se publicada, é a home (`/`). Sem ela, a home lista as páginas publicadas
  (ou mostra “Site em reconstrução.” se não houver nenhuma).
- Slugs: minúsculas, números e hífens, até 4 níveis; `api`, `assets`, `editor`, `index`, `media` e `404` são reservados.
- O GitHub Pages serve `/institucional` e `/institucional.html`; os links gerados usam `.html`.

## Arquitetura (fonte única da aparência)

- `src/shared/page-renderer.ts` — renderer do HTML público (com sanitização do conteúdo e escape do título).
  Usado pelo build, pelo servidor de desenvolvimento e pela **Prévia do site** do editor.
- `src/shared/content.css` + `src/site/style.css` — CSS do conteúdo e do site; o editor usa o mesmo
  `content.css` na edição e inlina `site/style.css` na prévia (iframe isolado dos estilos do editor).
- `scripts/vite-pages.ts` — plugin que gera o site a partir dos HTMLs de páginas do projeto (e JSONs antigos), com o mesmo renderer.
- `scripts/editor-server.js` — API local `/api/pages` (listar, criar, ler, regravar, excluir; o cliente envia `documentHtml`, o HTML completo),
  `/api/page-folders` (listar e criar pastas para o explorador do editor) e mídia; mantém leitura compatível com
  páginas antigas em `conteudo/paginas`, recusa slugs inválidos,
  nunca sobrescreve outra página e rejeita salvamento sobre versão alterada. Os caminhos de páginas e mídia são
  ancorados à raiz do projeto, não à pasta de trabalho do terminal.

## Publicação

Publique as páginas no editor, rode `npm run build` e publique o conteúdo de `dist/` no GitHub Pages.
`public/media` é copiado inteiro para `dist/media`.
