# A.E.C.A. — site e editor

Site estático (Vite + TypeScript) publicado no GitHub Pages e editor editorial local (Tiptap).

## Princípio de usabilidade do editor

O editor deve ser utilizável por qualquer pessoa: se a pessoa sabe usar o Word, deve conseguir usar o editor sem
conhecimentos técnicos ou treinamento especializado. Priorize ações e controles familiares, linguagem clara e uma
interface que permita criar e publicar páginas de forma intuitiva.

## Comandos

- `editor` — inicia o editor (API local + servidor de desenvolvimento) e abre o navegador. Veja [.editor/README.md](./.editor/README.md)
  (inclui a preparação única `npm ci` + `npm link`). Equivalentes: `npm run editor` e `npm start`.
- `npm run build` — typecheck e geração do site estático em `dist/` (não versionado).
- `npm run dev` — só o site em desenvolvimento, sem o editor.
- `npm test` — testes automáticos (`.editor/tests`).

## Páginas

Cada página é um **arquivo HTML** dentro do projeto, com o slug como caminho. `espetaculos/2026/nome-do-espetaculo`
é gravado em `espetaculos/2026/nome-do-espetaculo.html` e publicado em `/espetaculos/2026/nome-do-espetaculo.html`
(URLs de QR codes continuam válidas se o slug não mudar). Páginas novas nunca são gravadas como JSON; um eventual
JSON antigo dentro das pastas do projeto ainda é lido e, ao publicar de novo a página, o HTML o substitui.
**Não existe pasta `conteudo/`**: ela não deve ser criada, para não conflitar com URLs antigas.

O menu **Arquivo** do editor tem somente:

- **Novo documento** — começa um documento HTML em branco (ainda sem arquivo). Pede confirmação se houver alterações não publicadas.
- **Abrir páginas existentes** — lista e carrega um HTML existente (com busca por título ou endereço).
- **Publicar página** (`Ctrl+S`) — grava o HTML e o marca como publicado. Em documento novo, pede título e nome do arquivo
  e depois a pasta, em um explorador dentro do editor (oculta diretórios iniciados por ponto, protege diretórios do
  sistema e permite criar pastas). Em página aberta, regrava o mesmo arquivo (com proteção contra edição obsoleta).
  Nunca sobrescreve outra página.
- **Excluir página** — remove o arquivo HTML aberto (com confirmação) e volta a um documento em branco.

Não há salvamento automático no projeto: o que não foi publicado fica só no editor (com uma cópia de segurança no
navegador, para recuperar após fechar por engano). O arquivo guarda o título, o status e a data em
`<meta name="aeca-page-title|aeca-page-published|aeca-page-updated-at">`, e o conteúdo editável entre
`<!--aeca-content-start-->` e `<!--aeca-content-end-->`.

- Só páginas com `aeca-page-published` diferente de `false` entram no build.
- A página `index` (arquivo `index.html` na raiz), se publicada, é a home (`/`). Sem ela, a home lista as páginas publicadas
  (ou mostra “Site em reconstrução.” se não houver nenhuma).
- Slugs: minúsculas, números e hífens, até 4 níveis; `api`, `assets`, `editor`, `media` e `404` são reservados.
- O GitHub Pages serve `/institucional` e `/institucional.html`; os links gerados usam `.html`.
- **Listagem automática de espetáculos:** a página `espetaculos/index` (arquivo `espetaculos/index.html`) é editável
  normalmente (título, subtítulo, texto de abertura). No build, depois do texto, o renderer acrescenta a busca e a
  lista por ano (mais recente primeiro), montada com as páginas publicadas em `espetaculos/AAAA/nome`: o **ano** é a
  pasta, o **título** é o da página, o **resumo** é o primeiro parágrafo e o **cartaz** é a primeira imagem da infobox.
  A busca ignora acentos e maiúsculas e também procura nas tabelas (elenco e ficha técnica). Código em
  `src/shared/shows-listing.ts`; um espetáculo novo aparece depois de publicado e do build.
- **Metatags de compartilhamento:** toda página recebe `og:title`, `og:description` (primeiro parágrafo),
  `og:url`, `og:image` e `twitter:card`. `og:image` é sempre `http://aeca.com.br/...jpg` (veja o README do editor).

## Arquitetura (fonte única da aparência)

- `src/shared/page-renderer.ts` — renderer do HTML público (com sanitização do conteúdo e escape do título).
  O cabeçalho e o rodapé fixos do site vêm de `src/site/chrome.ts` e aparecem em todas as páginas.
  Usado pelo build, pelo servidor de desenvolvimento e pela **Prévia do site** do editor.
- `src/shared/content.css` + `src/site/style.css` — CSS do conteúdo e do site; o editor usa o mesmo
  `content.css` na edição e inlina `site/style.css` na prévia (iframe isolado dos estilos do editor).
- `scripts/vite-pages.ts` — plugin que gera o site a partir dos HTMLs de páginas do projeto (e JSONs antigos), com o mesmo renderer.
- `.editor/` — tudo do editor (interface, API local, comando `editor`); documentação completa em
  [.editor/README.md](./.editor/README.md). A API (`.editor/server/editor-server.js`, 127.0.0.1:4179) nunca é usada pelo site publicado
  e mantém leitura compatível com JSONs antigos, recusa slugs inválidos,
  nunca sobrescreve outra página e rejeita salvamento sobre versão alterada. Os caminhos de páginas e mídia são
  ancorados à raiz do projeto, não à pasta de trabalho do terminal.

## Publicação

O workflow `.github/workflows/deploy.yml` roda `npm ci` e `npm run build` a cada push na `main` e publica `dist/` no
GitHub Pages. Configuração única no GitHub: **Settings → Pages → Source: GitHub Actions**.
`public/media` é copiado inteiro para `dist/media`. A pasta `dist/` não é versionada.
