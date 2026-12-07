# A.E.C.A. — memória e teatro

O [site do A.E.C.A](http://aeca.com.br/) reúne e compartilha a história, os espetáculos e as atividades dos
Alunos do Exercício Cênico Anchieta. Além das páginas dos espetáculos, o site apresenta informações sobre o grupo,
o Curso Básico de Teatro e a história do Anchieta Arte Cênica.

## Por que o site foi criado

O site foi criado em 2023 por Francis Castela para catalogar o que a A.E.C.A já fez e evitar que essas informações
se percam com o tempo. Ao reunir registros de espetáculos, pessoas e atividades em um só lugar, o projeto preserva a
memória do grupo e a torna acessível para quem quiser conhecê-la.

O acervo continua sendo construído: cada página publicada contribui para registrar essa trajetória.

## Sobre o projeto

Este repositório contém o site estático, publicado no GitHub Pages, e um editor editorial local para criar e
atualizar suas páginas. O site usa Vite e TypeScript; o editor usa Tiptap. O site publicado não depende do
servidor local do editor.

As próximas seções trazem orientações para a manutenção do projeto. Para instruções de uso do editor, consulte
o [README do editor](./.editor/README.md).

## Princípio de usabilidade do editor

O editor deve ser utilizável por qualquer pessoa: se a pessoa sabe usar o Word, deve conseguir usar o editor sem
conhecimentos técnicos ou treinamento especializado. Priorize ações e controles familiares, linguagem clara e uma
interface que permita criar e publicar páginas de forma intuitiva.

## Comandos

- `editor` — inicia o editor (API local + servidor de desenvolvimento) e abre o navegador. Veja [.editor/README.md](./.editor/README.md)
  (inclui a preparação única `npm ci` + `npm link`). Equivalentes: `npm run editor` e `npm start`.
- `npm run build` — typecheck e geração do site: reescreve as páginas da raiz como HTML completo, no lugar
  (não existe pasta `dist/`). O editor faz isso sozinho ao publicar.
- `npm run dev` — só o site em desenvolvimento, sem o editor.
- `npm test` — testes automáticos (`.editor/tests`).

## Páginas

Cada página é um **arquivo HTML** dentro do projeto, com o slug como caminho. `espetaculos/2026/nome-do-espetaculo`
é gravado em `espetaculos/2026/nome-do-espetaculo.html` e publicado em `/espetaculos/2026/nome-do-espetaculo`
(o endereço com `.html` também continua válido, então URLs de QR codes seguem funcionando se o slug não mudar). Páginas novas nunca são gravadas como JSON; um eventual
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

- Só páginas com `aeca-page-published` diferente de `false` entram no sitemap e na listagem; rascunhos ficam na raiz com `noindex`.
- A página `index` (arquivo `index.html` na raiz), se publicada, é a home (`/`). Sem ela, não há home publicada.
- Slugs: minúsculas, números e hífens, até 4 níveis; `api`, `assets`, `editor`, `media` e `404` são reservados.
- O GitHub Pages serve `/institucional` e `/institucional.html`; os links gerados, o sitemap e o `canonical` usam o endereço sem `.html`.
- **Listagem automática de espetáculos:** a página `espetaculos/index` (arquivo `espetaculos/index.html`) é editável
  normalmente (título, subtítulo, texto de abertura). Ao gerar o site, depois do texto, o renderer acrescenta a busca e a
  lista por ano (mais recente primeiro), montada com as páginas publicadas em `espetaculos/AAAA/nome`: o **ano** é a
  pasta, o **título** é o da página, o **resumo** é o primeiro parágrafo e o **cartaz** é a primeira imagem da infobox.
  A busca ignora acentos e maiúsculas e também procura nas tabelas (elenco e ficha técnica). Código em
  `src/shared/shows-listing.ts`; um espetáculo novo aparece depois de publicado.
- **Ano acima do título:** páginas dentro de `espetaculos/AAAA/` exibem automaticamente o ano da pasta acima do
  título, inclusive na prévia. O ano não altera o conteúdo editável e é atualizado se a página mudar de pasta.
- **Metatags de compartilhamento:** toda página recebe `og:title`, `og:description` (primeiro parágrafo),
  `og:url`, `og:image` e `twitter:card`. `og:image` é sempre `http://aeca.com.br/...jpg` (veja o README do editor).
- **Galerias e interações:** fotos podem ser navegadas por toque, arraste, setas, indicadores ou teclado e ampliadas;
  efeitos de hover aparecem em dispositivos que os suportam e as animações respeitam a preferência de movimento reduzido.

## Arquitetura (fonte única da aparência)

- `src/shared/page-renderer.ts` — renderer do HTML público (com sanitização do conteúdo e escape do título).
  O cabeçalho e o rodapé fixos do site vêm de `src/site/chrome.ts` e aparecem em todas as páginas.
  Usado pelo gerador do site, pelo servidor de desenvolvimento e pela **Prévia do site** do editor.
- `src/shared/content.css` + `src/site/style.css` — CSS do conteúdo e do site; o editor usa o mesmo
  `content.css` na edição e inlina `site/style.css` na prévia (iframe isolado dos estilos do editor).
- `scripts/generate-site.ts` — gera o site dentro do projeto a partir dos HTMLs de páginas (e JSONs antigos), com o mesmo renderer;
  `scripts/site.js` o executa (`npm run build` e editor); `scripts/vite-pages.ts` lê as páginas e as serve no `npm run dev`.
- `.editor/` — tudo do editor (interface, API local, comando `editor`); documentação completa em
  [.editor/README.md](./.editor/README.md). A API (`.editor/server/editor-server.js`, 127.0.0.1:4179) nunca é usada pelo site publicado
  e mantém leitura compatível com JSONs antigos, recusa slugs inválidos,
  nunca sobrescreve outra página e rejeita salvamento sobre versão alterada. Os caminhos de páginas e mídia são
  ancorados à raiz do projeto, não à pasta de trabalho do terminal.

## Publicação

O GitHub Pages publica a **raiz do repositório** diretamente: não há workflow nem pasta de build. Configuração única no
GitHub: **Settings → Pages → Source: Deploy from a branch → `main` / `(root)`**.

Cada página da raiz é um arquivo completo (cabeçalho, rodapé, metatags, `<link>` para `assets/site.css`), gerado por
`scripts/generate-site.ts` a partir do título, status e conteúdo guardados entre os marcadores. O editor roda a geração
sozinho ao publicar, excluir, mover página, mudar a lista de pessoas ou renomear imagem; `npm run build` a executa à mão
(por exemplo depois de editar `src/site/chrome.ts`, `src/site/style.css` ou o renderer) e é seguro repetir. Também geram-se
`assets/site.css`, `404.html`, `sitemap.xml` e `robots.txt`. Imagens ficam em `media/`, imagens de compartilhamento em `og/`
e logos em `logos/`. O arquivo `.nojekyll` desliga o Jekyll do GitHub Pages. Faça commit dos arquivos gerados.
