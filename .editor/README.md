# Editor A.E.C.A.

Editor de páginas local do site da A.E.C.A. (Anchieta Arte Cênica). Roda no computador da pessoa, grava
páginas HTML na pasta do projeto e usa o mesmo renderer do site, então o que aparece na **Prévia do site** é o
que será publicado.

> **Princípio central:** o editor é para qualquer pessoa. Quem sabe usar Word, Google Docs ou LibreOffice Writer
> deve conseguir usá-lo sem treinamento e sem saber código. Toda mudança deve preservar controles familiares,
> rótulos em português claro, indicações visuais e nenhuma terminologia técnica na interface.

Este README é pensado para pessoas e para agentes de IA. Os caminhos citados partem da raiz do repositório.

---

## 1. Para quem edita (uso)

### Iniciar

```
editor
```

Esse comando inicia tudo e abre o navegador em <http://127.0.0.1:5173/editor.html>. Para encerrar, `Ctrl+C`.

Alternativas dentro da pasta do projeto: `npm run editor` ou `npm start`.
Use `editor --no-open` para não abrir o navegador.

### Preparação única em cada computador (Windows, Linux, macOS)

1. Instale o [Node.js](https://nodejs.org) (versão 22 ou mais nova).
2. Na pasta do projeto: `npm ci` (instala as dependências do computador atual).
3. Ainda na pasta do projeto: `npm link` — isso cria o comando `editor` no terminal, em qualquer pasta.

Se o comando `editor` não funcionar (em algumas distribuições Linux já existe um programa chamado `editor`,
que abre um editor de texto do terminal), use o nome equivalente `aeca-editor` ou `npm start`.

### Como usar

- **Título:** campo grande no topo da folha. Vira o título da página e a base do endereço.
- **Texto:** barra de ferramentas como a do Word: desfazer/refazer, estilo (texto normal, título 1/2/3 = `h2/h3/h4`;
  o `h1` é sempre o título da página, e páginas antigas com `h1` no corpo são rebaixadas ao abrir/publicar),
  tamanho da letra (8 a 18, como no Word; 12 é o normal), negrito, itálico, sublinhado, tachado, link, limpar formatação (Tx), caracteres não imprimíveis (¶),
  listas, citação e alinhamento. Os atalhos (`Ctrl+B`, `Ctrl+I`, `Ctrl+U`, `Ctrl+Z`, `Ctrl+Y`) aparecem nas dicas.
- **Inserir:** imagens (do computador, por URL ou da biblioteca), tabela e os blocos especiais (abaixo).
- **Arquivo:** Novo documento, Abrir páginas existentes, Publicar página (`Ctrl+S`), Excluir página.
  O botão **Publicar** também fica sempre visível na barra do menu.
- **Editar / Prévia do site:** alterna entre a edição e uma prévia fiel à página pública.
- **Selo acima do título:** PÁGINA NOVA, RASCUNHO ou PÁGINA PUBLICADA.
- Não existe salvamento automático no projeto: o trabalho só vai para o site quando for **publicado**. Mas o editor
  guarda uma **cópia de segurança neste navegador** a cada pausa na digitação; ao reabrir, oferece “Recuperar
  alterações?”. Ao fechar a aba com alterações não publicadas, o navegador avisa.
- **Revisar antes de publicar:** ao publicar, o editor confere título, links vazios ou para
  páginas inexistentes e fotos pesadas. Quando disponível, cada problema vem com uma ação (“Otimizar fotos”);
  é possível voltar e corrigir ou “Publicar mesmo assim”.
- As imagens das páginas são publicadas sem atributo `alt`; leitores de tela não recebem uma descrição textual
  da imagem e o navegador pode mostrar o endereço do arquivo se ela não carregar.
- **Fotos enviadas** acima de 1 MB são reduzidas automaticamente (lado maior de 2000 px, WebP/JPEG).
- O editor identifica JPG, PNG, WebP e GIF pelo conteúdo, inclusive quando a extensão do arquivo não corresponde
  ao formato. Se uma imagem não puder ser enviada, o motivo aparece em um aviso na tela.
- **Imagem de compartilhamento (OG):** ao publicar, depois da revisão, aparece “Imagem de compartilhamento”: é a
  imagem exibida quando o link da página é enviado por WhatsApp, redes sociais etc. Escolha do computador, da
  biblioteca ou por URL (sites que bloqueiam o download pedem que se salve a imagem antes). O editor converte para
  **JPG**, cabendo em **1200 px de largura × 627 px de altura** (proporção mantida, sem ampliar) e com no máximo
  **300 KB**. Sem escolha, vale a logo padrão `logos/logo-aeca-header-og.jpg`.
  O arquivo vai para `og/<endereço-da-página>-og.jpg` e a página recebe
  `<meta property="og:image" content="http://aeca.com.br/og/...jpg">` (sempre URL `http://` absoluta, pois vários
  sites não leem a imagem por caminho relativo ou https). O caminho escolhido fica em `aeca-page-og-image`.
  Constantes: `OG_MAX_WIDTH`, `OG_MAX_HEIGHT`, `OG_MAX_BYTES` em `src/og-image.ts` e `SITE_ORIGIN`,
  `DEFAULT_OG_IMAGE` em `src/shared/page-renderer.ts`.

### Blocos especiais (menu Inserir → Elementos)

Cada bloco mostra uma barra própria, com o nome do bloco e botões com texto, quando o cursor está dentro dele.

| Bloco | O que é | Ações da barra |
|---|---|---|
| **Infobox** | Quadro lateral como o das biografias da Wikipédia | Esquerda/direita, imagem, remover |
| **Galeria de fotos** | Carrossel estilo Instagram; a imagem aparece inteira dentro do quadro | Adicionar (computador, biblioteca, URL), **Organizar fotos** para ver e arrastar miniaturas ou usar as setas, remover foto, excluir galeria |
| **Grade de cards** | Cards de apoiadores (categoria, nome, instituição, logo) | Arraste a alça no canto do card para mudar sua posição; também é possível usar os botões Mover. Adicionar, logo, remover |
| **Botão** | Botão chamativo: ingresso, WhatsApp, e-mail, telefone ou link; texto e cor livres | Editar botão, remover (também: duplo clique no botão) |
| **Vídeo** (Inserir → Vídeo) | Vídeo do YouTube ou Vimeo por link, com descrição para leitores de tela; só esses dois sites são aceitos | Selecionar o bloco e apagar |
| **Tabela** | Tabela com cor de fundo por célula ou linha (inclusive transparente); ajusta-se ao lado da infobox | Linhas e colunas, mover linha ↑/↓, linha de título, mesclar, dividir, cor da célula/linha, excluir |

### Automações ao publicar

- **Modelo de espetáculo:** Arquivo → “Novo espetáculo (modelo)” cria a página com infobox, ingressos,
  classificação, elenco e ficha técnica. Textos `[entre colchetes]` são campos; a revisão avisa se sobrar algum.
- **Lista de pessoas:** Arquivo → “Lista de pessoas…” edita nome/link. Na revisão, nomes do elenco que não estão
  na lista aparecem com o botão “Adicionar à lista”.
- **Revisão:** além dos avisos anteriores, confere níveis de título, links genéricos (“clique aqui”),
  contraste de cores (mínimo 4,5:1) e se há parágrafo de resumo.
- **Ao gerar o site:** `sitemap.xml`, `robots.txt`, `<link rel="canonical">` e JSON-LD `Event` (datas, local, menor preço
  e link de ingresso, lidos da infobox/tabela/botão) para páginas `espetaculos/AAAA/nome`.

### No site publicado

- Galerias com 2+ fotos viram carrossel: setas, arrastar com o mouse, deslizar no celular, setas do teclado,
  contador (1/N) e pontos.
- Qualquer imagem da página, ao ser clicada, abre ampliada com animação (fecha com Esc, clique ou ×).

---

## 2. Para quem desenvolve (arquitetura)

### Estrutura de pastas

```
.editor/                    tudo que é do editor
  bin/editor.js             comando `editor`: sobe API + Vite, abre o navegador
  server/editor-server.js   API local (Node, sem dependências) em 127.0.0.1:4179
  vite.config.ts            configuração do Vite só do editor (dev)
  editor.html               página do editor, servida como /editor.html
  src/main.ts               ponto de entrada: liga o editor Tiptap, barras, páginas e publicação
  src/template.ts           HTML da interface do editor
  src/dialogs.ts, dom.ts, util.ts, types.ts   diálogos (openModal, confirmDialog, askText, notify) e helpers
  src/location-dialogs.ts   diálogos de abrir página, nome e pasta
  src/media.ts              biblioteca de mídia e envio de imagens (com compressão)
  src/compress.ts           redução de fotos no navegador (canvas)
  src/drafts.ts             cópia de segurança no localStorage (funções puras, testadas)
  src/review.ts             regras da revisão antes de publicar (função pura, testada)
  src/review-dialog.ts      diálogo da revisão
  src/extensions/           nós/extensões Tiptap: blocks (Callout, Card, CardGrid, PhotoGallery, Infobox),
                            tables, editing (ParagraphClass, EmptyPlaceholder), formatting-marks
  src/blocks/action-button.ts  nó Tiptap do botão especial
  src/style.css             importa content.css e os arquivos de src/styles/
  src/styles/*.css          base, interface (barras), document (folha), pages (diálogos),
                            media-library, tables, infobox, typography, responsive
  tests/*.test.ts           testes automáticos (`npm test`, runner nativo do Node)
src/shared/                 usado pelo site E pelo editor
  page-renderer.ts          renderer, sanitizador e script do site (PAGE_SCRIPT)
  content.css               aparência do conteúdo (fonte única, editor e site)
src/site/                   cabeçalho, rodapé e CSS do site
  chrome.ts                 cabeçalho e rodapé FIXOS do site (único lugar para editá-los)
  style.css                 CSS do site (inclui cabeçalho e rodapé)
logos/                      logos e favicon do cabeçalho
assets/site.css             CSS do site (gerado; não editar)
og/                         imagens de compartilhamento
scripts/generate-site.ts    gera o site: reescreve os HTMLs da raiz como páginas completas
scripts/site.js             executa o gerador (`npm run build` e editor)
scripts/vite-pages.ts       leitura das páginas e servidor do `npm run dev`
espetaculos/, <pasta>/      páginas publicadas (pertencem ao site, ficam fora de .editor)
media/                      biblioteca de imagens
vite.config.ts              servidor `npm run dev` do site (não inclui o editor)
```

Fora de `.editor` ficam apenas arquivos que as ferramentas exigem na raiz (`package.json`, `tsconfig.json`,
`vite.config.ts`, `.gitignore`, `.github/workflows/`, `index.html`) e o que pertence ao site. A pasta `conteudo/`
**não deve existir**: ela conflitaria com URLs antigas de QR codes.

### Cabeçalho e rodapé

São gerados por `src/site/chrome.ts` e inseridos pelo renderer em **todas** as páginas (publicadas, `404.html`,
home alternativa e prévia do editor). Não são editáveis por página. Os textos, links, CNPJ e logos vêm do site
antigo; para alterar, edite `chrome.ts` (e `src/site/style.css` para a aparência). O menu vira botão ☰ abaixo de 640 px.

### Fluxo de execução

1. `editor` (`bin/editor.js`) importa `server/editor-server.js` (API na porta 4179) e cria um servidor Vite
   (porta 5173, `strictPort`) com `vite.config.ts` do editor, tendo a **raiz do projeto** como `root`.
2. O Vite serve `/editor.html` (reescrito para `.editor/editor.html`), proxy `/api` → `127.0.0.1:4179`,
   e as páginas do site via plugin `aecaPages` (útil para conferir o site em desenvolvimento).
3. O navegador carrega `src/main.ts`, que monta a interface e o editor Tiptap.

O site publicado **não depende** do editor: as páginas geradas não carregam nenhum código do editor.

### Modelo de dados e fonte de verdade

- Durante a edição, o **documento Tiptap** é a fonte de verdade. A **Prévia** e a publicação são geradas a
  partir dele pelo renderer compartilhado.
- Cada página é um arquivo `<slug>.html` na raiz do projeto (por exemplo
  `espetaculos/2026/nome.html`). Slugs: minúsculas, números e hífens, até 4 níveis; reservados: `api`,
  `assets`, `editor`, `index`, `logos`, `media`, `og`, `404`. **Não mude o slug de páginas existentes**: QR codes dependem
  de `/espetaculos/AAAA/nome-do-espetaculo.html`.
- Metadados em `<meta name="aeca-page-title|aeca-page-published|aeca-page-updated-at">`; conteúdo editável entre
  `<!--aeca-content-start-->` e `<!--aeca-content-end-->`.
- Só páginas com `aeca-page-published` diferente de `false` entram no sitemap e na listagem (rascunhos recebem `noindex`). A página `index` (`index.html` na raiz) vira a home.
- O conteúdo passa por `sanitizeContent` (lista de permissões) ao ser lido e renderizado: permite `class`,
  `data-*`, um `style` limitado (alinhamento, cores, larguras), links seguros (http, https, mailto, tel) e atributos
  de imagem; bloqueia scripts, botões, inputs e `id`. O script do carrossel/ampliação (`PAGE_SCRIPT`) é injetado
  pelo renderer **depois** da sanitização, somente em páginas com imagens.

### Nós e extensões Tiptap (em `src/extensions/` e `src/blocks/`)

`Callout`, `Card`, `CardGrid`, `PhotoGallery` (conteúdo `image*`), `Infobox` (`extensions/blocks.ts`), `ColoredTable*`,
`InfoboxTableResize` (`extensions/tables.ts`), `FormattingMarks`, `ParagraphClass` (preserva `card-category` e
`card-institution`), `EmptyPlaceholder` (dica no documento vazio) e `ActionButton` (`blocks/action-button.ts`).
Cada bloco tem classe CSS em `content.css` (aparência pública e do editor) e, se preciso, ajustes em `src/styles/`.
Regra: elementos que precisam existir no HTML publicado devem existir no documento; elementos auxiliares do editor
(barras, marcadores) nunca podem vazar para a publicação.

### API local (`server/editor-server.js`)

Aceita só conexões de `127.0.0.1`/`localhost` (verifica `Host` e `Origin`). Corpo máximo: 12 MB.

| Rota | Função |
|---|---|
| `GET /api/pages` · `POST /api/pages` | Listar páginas · criar (nunca sobrescreve) |
| `GET/PUT/DELETE /api/pages/<slug>` | Ler · regravar (rejeita versão obsoleta com 409 via `expectedUpdatedAt`) · excluir |
| `GET/POST /api/page-folders` | Listar/criar pastas para o explorador de “Publicar” |
| `GET/POST /api/media` | Listar/enviar imagens (jpg, png, webp, gif) para `media`; JPG/PNG são convertidos para WebP (qualidade 82) quando fica menor |
| `GET/PUT /api/people` | Ler/gravar a lista de pessoas (`espetaculos/pessoas-links.csv`): https obrigatório, sem nomes repetidos, ordenada |
| `GET /api/media-info` | Dimensões e versões reduzidas (480/800/1200 px em `media/w/`, criadas com `sharp` se faltarem) usadas no `srcset` |
| `DELETE /api/media/<arquivo>` · rename | Excluir/renomear imagem (recusa se estiver em uso) |
| `POST /api/og-images` | Grava o JPG (≤ 300 KB) da imagem de compartilhamento em `og/<slug>-og.jpg` |

Escritas são atômicas (arquivo temporário + rename). Pastas do sistema (`.editor`, `.git`, `assets`, `logos`, `media`,
`node_modules`, `og`, `scripts`, `src`) e pastas iniciadas por ponto nunca são destino de páginas.

### Regras de desenvolvimento

- Comandos: `npm run build` (typecheck de `src` e `.editor/src` + geração do site) e `npm test` (16 testes de
  rascunhos, revisão, sanitizador, renderer, cabeçalho/rodapé e URLs de QR code). O GitHub Pages publica a raiz do
  repositório; as páginas geradas são versionadas e o editor as regenera ao publicar (sem `dist/`).
- Código e comentários em português; mudanças pequenas, localizadas e reversíveis.
- Identidade visual aprovada: fundo `#fdf8f4`, blocos `#FFFDF9`, links/botões `#7D2630`, WhatsApp `#567C60`,
  títulos em Bebas Neue, texto em Nunito. Não alterar sem necessidade.
- Não use `alert`/`confirm`/`prompt`: há helpers de diálogo (`openModal`, `askText`, `notify`).
- A prévia usa `<iframe srcdoc sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox">`.
- Teste como uma pessoa leiga: crie uma página real, publique, abra a página pública (também em 390 px de largura).

### Problemas conhecidos / dívidas

- `src/main.ts` ainda tem cerca de 2.300 linhas (barras de blocos, galeria, páginas e publicação); extrair mais módulos
  exige uma camada de estado compartilhado.
- `src/styles/interface.css` acumula sobreposições de regras; consolidar.
- Os testes automáticos cobrem funções puras e o renderer; os fluxos do navegador ainda são testados manualmente (Playwright).
- A dependência `concurrently` não é mais usada.

### Solução de problemas

- **“A porta já está em uso”:** o editor já está aberto (use <http://127.0.0.1:5173/editor.html>) ou há um processo
  antigo; encerre-o (portas 4179 e 5173).
- **Erro ao iniciar depois de trocar de sistema (Windows ↔ Linux):** rode `npm ci` de novo; os binários
  das dependências são específicos de cada sistema.
- **Fontes não aparecem:** Bebas Neue e Nunito vêm do Google Fonts; é preciso internet.

## Arquivos salvos e cabeçalho/rodapé

Cada página `.html` é um arquivo completo, gerado a partir de metadados (`aeca-page-*`), título e conteúdo
(entre os marcadores). O cabeçalho, o rodapé, o menu e os scripts vêm de `src/site/chrome.ts` e o CSS de
`assets/site.css`; tudo é reaplicado em todas as páginas pelo gerador (`npm run build`, ou automaticamente ao
publicar). O `srcset` e as dimensões das imagens são calculados na geração e ficam gravados no conteúdo; nomes
da lista de pessoas viram links reais nas tabelas dos espetáculos.
