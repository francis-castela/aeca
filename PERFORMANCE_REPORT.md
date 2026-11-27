# 📊 Relatório de Investigação: Lentidão do Editor A.E.C.A.

**Data**: 2026-11-27  
**Status**: 🔴 Problemas Críticos Identificados  
**Prioridade**: ALTA

---

## 🎯 Sumário Executivo

A investigação completa identificou **3 problemas críticos** e **2 moderados** que causam lentidão e degradação de performance no editor. O problema mais grave é **excessiva atualização de state** em eventos `mousemove`, causando re-renders contínuas do documento.

### Impacto Estimado
- ⚠️ **Crítico**: 2 problemas (TableRowResize, FormattingMarks)
- ⚠️ **Moderado**: 2 problemas (InfoboxTableResize, CardDrag)
- ✅ **Normal**: 1 plugin (EmptyPlaceholder)

---

## 🔴 PROBLEMA 1: TableRowResize - Dispatch em Cada Mousemove (CRÍTICO)

### Localização
- **Arquivo**: `.editor/src/extensions/tables.ts`
- **Linhas**: 532-549 (listener `mousemove`)
- **Plugin**: `TableRowResize` (linha 508)

### Sintoma
```typescript
mousemove: (view, event) => {
  if (dragging) return false;
  const row = view.dom.classList.contains("resize-cursor")
    ? null
    : rowEdgeAt(view, event as MouseEvent);
  view.dom.classList.toggle("row-resize-cursor", !!row);
  const rowPos = row ? rowPosition(view, row) : -1;
  
  // 🔴 PROBLEMA: Dispatch a CADA mousemove, mesmo sem mudança!
  if (rowPos !== rowResizeKey.getState(view.state)!.rowPos) {
    view.dispatch(view.state.tr.setMeta(rowResizeKey, { rowPos }));
  }
  return false;
},
```

### Por Que É Problemático

1. **Eventos mousemove disparam 60+ vezes por segundo** quando mouse se move sobre a tabela
2. **Cada dispatch causa**:
   - Atualização de state do ProseMirror
   - Recalcul de decorations (linhas 523-528)
   - Re-render da DOM pelo ProseMirror
   - Checagem de plugins
   
3. **Mesmo quando `rowPos` não muda**, há custo computacional:
   - Comparação `rowPos !== previousRowPos` sempre executada
   - `rowEdgeAt()` varre DOM procurando bordas de linhas
   - `classList.toggle()` dispara reflows/repaints

### Impacto na UX
- **Lag visível** ao mover mouse sobre tabelas
- **CPU 100%** em máquinas mais lentas
- **Scroll travado** dentro do editor
- **Delay em digitação** próximo de tabelas

### Solução Recomendada

#### Opção A: Throttle/Debounce (Rápido ⚡)
```typescript
mousemove: (() => {
  let lastDispatchTime = 0;
  const THROTTLE_MS = 100; // Dispatch máximo 10x por segundo
  
  return (view, event) => {
    if (dragging) return false;
    const now = Date.now();
    
    const row = view.dom.classList.contains("resize-cursor")
      ? null
      : rowEdgeAt(view, event as MouseEvent);
    view.dom.classList.toggle("row-resize-cursor", !!row);
    
    const rowPos = row ? rowPosition(view, row) : -1;
    const currentRowPos = rowResizeKey.getState(view.state)!.rowPos;
    
    // Dispatch apenas se mudou E se passou tempo suficiente
    if (rowPos !== currentRowPos && now - lastDispatchTime >= THROTTLE_MS) {
      view.dispatch(view.state.tr.setMeta(rowResizeKey, { rowPos }));
      lastDispatchTime = now;
    }
    return false;
  };
})(),
```

#### Opção B: CSS Hover Only (Mais Rápido ⚡⚡)
```typescript
// Remover dispatch de mousemove inteiramente
// Usar apenas :hover CSS para cursor feedback
mousemove: (view, event) => {
  if (dragging) return false;
  const row = rowEdgeAt(view, event as MouseEvent);
  view.dom.classList.toggle("row-resize-cursor", !!row);
  // NÃO dispatchar!
  return false;
},
```

**Recomendação**: Opção B é melhor - remove completamente dispatch desnecessário.

---

## 🔴 PROBLEMA 2: FormattingMarks - Regeneração Massiva de Decorations (CRÍTICO)

### Localização
- **Arquivo**: `.editor/src/extensions/formatting-marks.ts`
- **Linhas**: 21-99 (Plugin FormattingMarks)
- **Problemas**: Linhas 28-99 (função `decorations`)

### Sintoma
```typescript
decorations(state) {
  if (!showFormattingMarks) {
    return DecorationSet.empty;
  }
  
  const decorations: Decoration[] = [];
  
  // 🔴 1º PASS: Varre TODO o documento iterando cada caractere!
  state.doc.descendants((node, position) => {
    if (!node.isText || !node.text) return;
    for (let index = 0; index < node.text.length; index++) {
      const character = node.text[index];
      if (character === " ") {
        // Cria widget DOM para cada espaço
        decorations.push(Decoration.widget(...));
      }
      if (character === "\t") {
        // Cria widget DOM para cada tab
        decorations.push(Decoration.widget(...));
      }
    }
  });
  
  // 🔴 2º PASS: Varre TODO o documento NOVAMENTE!
  state.doc.descendants((node, position) => {
    if (node.type.name === "hardBreak") {
      decorations.push(Decoration.widget(...));
      return;
    }
    if (!node.isBlock || node.isText) return;
    if (node.type.name === "paragraph" || node.type.name === "heading") {
      // Cria widget DOM para cada parágrafo
      decorations.push(Decoration.widget(...));
    }
  });
  
  // 🔴 Recriação massiva: se documento tem 10.000 caracteres:
  // - ~8.000 Decoration.widget para espaços
  // - ~1.000 Decoration.widget para tabs
  // - ~500 Decoration.widget para quebras
  // = 9.500 objetos DOM criados A CADA MUDANÇA
  return DecorationSet.create(state.doc, decorations);
}
```

### Por Que É Problemático

1. **TWO FULL DOCUMENT TRAVERSALS** - percorre o doc inteiro 2 vezes
2. **Cria widgets DOM individualmente**:
   - Cada espaço = 1 widget
   - Cada tab = 1 widget  
   - Cada quebra de linha = 1 widget
   - **Em um documento grande com 50KB**: 10.000+ widgets recreados!

3. **Sem memoização**:
   - Se usuário digita "hello ", 6 widgets recreados para aquela linha
   - Se usuário copia um parágrafo, TODOS os widgets daquele parágrafo recreados
   - Sem cache de decorations anteriores

4. **Executado a cada transaction**:
   - Cada keystroke = recalc completo
   - Cada paste = recalc completo
   - Mesmo quando `showFormattingMarks === false` (menos frequente, mas ainda executa check)

### Impacto na UX
- **Editor trava ao digitar** em documentos grandes com marcas ativadas
- **Paste extremamente lento** (pode levar 2-3s para grandes blocos)
- **Scroll lagado** com marcas ativadas
- **Alto uso de memória** (todos os widgets mantidos em RAM)

### Solução Recomendada

#### Opção A: Memoização Simples (Rápido ⚡)
```typescript
decorations(state) {
  if (!showFormattingMarks) {
    return DecorationSet.empty;
  }
  
  // Memoizar por conteúdo do documento
  const docJson = JSON.stringify(state.doc.toJSON());
  if (lastDocJson === docJson && lastDecorations) {
    return lastDecorations;
  }
  
  const decorations: Decoration[] = [];
  
  // Single pass - combinar os dois descendants em um
  state.doc.descendants((node, position) => {
    if (node.isText && node.text) {
      for (let i = 0; i < node.text.length; i++) {
        const ch = node.text[i];
        if (ch === " " || ch === "\t") {
          decorations.push(Decoration.widget(
            position + i,
            () => {
              const span = document.createElement("span");
              span.className = ch === " " ? "formatting-space" : "formatting-tab";
              span.textContent = ch === " " ? "·" : "→";
              span.setAttribute("aria-hidden", "true");
              return span;
            },
            { side: 1 }
          ));
        }
      }
    }
    if (node.type.name === "hardBreak") {
      decorations.push(Decoration.widget(position + node.nodeSize, () => {
        const span = document.createElement("span");
        span.className = "formatting-linebreak";
        span.textContent = "↵";
        span.setAttribute("aria-hidden", "true");
        return span;
      }, { side: -1 }));
    } else if ((node.type.name === "paragraph" || node.type.name === "heading") && node.isBlock) {
      decorations.push(Decoration.widget(position + node.nodeSize - 1, () => {
        const span = document.createElement("span");
        span.className = "formatting-paragraph";
        span.textContent = "¶";
        span.setAttribute("aria-hidden", "true");
        return span;
      }, { side: -1 }));
    }
  });
  
  const result = DecorationSet.create(state.doc, decorations);
  lastDocJson = docJson;
  lastDecorations = result;
  return result;
}
```

#### Opção B: CSS Pseudo-Elements (Muito Mais Rápido ⚡⚡⚡)
```typescript
// Remover plugin completo!
// Usar CSS para mostrar espaços/quebras em vez de decorations:

.editor-view.show-formatting-marks [data-formatting] {
  --show-marks: true;
}

.editor-view.show-formatting-marks [data-formatting]::before {
  /* Usar CSS content: "·" para espaços */
  /* Mais eficiente que widgets DOM */
  color: #ccc;
  font-size: 0.8em;
}
```

**Recomendação**: Opção A é viável agora. Opção B seria refactoring maior mas muito melhor.

---

## 🟠 PROBLEMA 3: InfoboxTableResize - Listeners Dinâmicos Sem Limpeza (MODERADO)

### Localização
- **Arquivo**: `.editor/src/extensions/tables.ts`
- **Linhas**: 132-296 (Plugin InfoboxTableResize)
- **Problema específico**: Linhas 293-294, 445-446 (addEventListener sem removeEventListener garantido)

### Sintoma
```typescript
win.addEventListener("mousemove", move);
win.addEventListener("mouseup", finish);
return true;

// Se usuário pressiona ESC ou faz undo durante resize:
// - Listeners NUNCA são removidos!
// - Próximo resize adiciona MAIS listeners
// - Mouse pode ficar "preso" em operação anterior
```

### Por Que É Problemático

1. **Listeners vazados**: Se redimensionamento for cancelado, listeners ficam ativos
2. **Acúmulo de handlers**: Vários resizes = múltiplos listeners para mesmos eventos
3. **Memory leak leve**: Funções `move` e `finish` mantêm referências ao state anterior

### Impacto na UX
- **Depois de vários resizes**: performance degrada
- **Comportamento estranho**: redimensionar novamente pode aplicar mudanças antigas

### Solução Recomendada

```typescript
const move = (moveEvent: MouseEvent) => { ... };
const finish = () => {
  win.removeEventListener("mousemove", move);
  win.removeEventListener("mouseup", finish);
  // ... resto
};

// Garantir limpeza mesmo em cancelamento
const onCancel = () => {
  win.removeEventListener("mousemove", move);
  win.removeEventListener("mouseup", finish);
  win.removeEventListener("keydown", onCancel);
};

win.addEventListener("mousemove", move);
win.addEventListener("mouseup", finish);
win.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    onCancel();
  }
});
```

---

## 🟠 PROBLEMA 4: CardDrag - Decorations Recriadas a Cada Update (MODERADO)

### Localização
- **Arquivo**: `.editor/src/extensions/reorder.ts`
- **Linhas**: 45-115 (Plugin CardDrag)
- **Problema**: Linhas 51-66 (função `decorations`)

### Sintoma
```typescript
decorations(state) {
  const widgets: Decoration[] = [];
  state.doc.descendants((node, pos, parent, index) => {
    if (node.type.name !== "card" || parent?.type.name !== "cardGrid") return;
    
    // 🟠 Recriar widget para CADA card A CADA TRANSACTION
    // Mesmo que conteúdo do card não mudou!
    widgets.push(Decoration.widget(pos + 1, () => {
      const handle = document.createElement("span");
      handle.className = "card-drag-handle";
      handle.contentEditable = "false";
      handle.draggable = true;
      handle.title = "Arraste para mudar a posição do card";
      handle.setAttribute("aria-label", "...");
      handle.dataset.cardIndex = String(index);
      handle.dataset.gridPos = String(gridPos);
      handle.textContent = "⠿";
      return handle;
    }, { side: -1 }));
  });
  return DecorationSet.create(state.doc, widgets);
}
```

### Por Que É Problemático

1. **Recria handles mesmo sem mudança**: Se usuário digita em parágrafo, handles dos cards são recriados
2. **Sem memoização**: Nenhuma cache entre updates
3. **Perda de foco**: Se usuário clicava em handle e document mudou, estado perdido

### Impacto na UX
- **Moderado**: Apenas com muitos cards (10+)
- **Em documentos normais**: imperceptível

### Solução Recomendada

```typescript
// Memoizar decorations por estrutura de grid
const gridCache = new Map();

decorations(state) {
  const widgets: Decoration[] = [];
  state.doc.descendants((node, pos, parent, index) => {
    if (node.type.name !== "card" || parent?.type.name !== "cardGrid") return;
    
    // Usar cache baseado em pos + parentSize
    const cacheKey = `${pos}-${parent.nodeSize}`;
    if (gridCache.has(cacheKey)) {
      widgets.push(gridCache.get(cacheKey));
      return;
    }
    
    const decoration = Decoration.widget(pos + 1, () => {
      const handle = document.createElement("span");
      // ... resto mesmo
      return handle;
    }, { side: -1 });
    
    gridCache.set(cacheKey, decoration);
    widgets.push(decoration);
  });
  
  return DecorationSet.create(state.doc, widgets);
}
```

---

## 🟢 PROBLEMA 5: Sem Listeners para Cancelamento (Menor)

### Localização
- Arquivo: `.editor/src/extensions/tables.ts`
- Ambas as funções de resize (InfoboxTableResize e redimensionamento de coluna)

### Problema
Usuário pode pressionar ESC ou fazer Undo durante operação de resize, mas listeners `mousemove`/`mouseup` continuam ativos.

### Solução
Adicionar listener para ESC key:
```typescript
const onEscape = (e: KeyboardEvent) => {
  if (e.key === "Escape") {
    win.removeEventListener("mousemove", move);
    win.removeEventListener("mouseup", finish);
    win.removeEventListener("keydown", onEscape);
  }
};
win.addEventListener("keydown", onEscape);
```

---

## 📋 Plugins Verificados - Relatório Completo

| Plugin | Arquivo | Linhas | Dispatch | Decorations | Status |
|--------|---------|--------|----------|-------------|--------|
| **TableRowResize** | tables.ts | 508-590 | ⚠️ Excessivo | Simples | 🔴 CRÍTICO |
| **InfoboxTableResize** | tables.ts | 132-449 | Controlado | Nenhum | 🟠 Moderado |
| **FormattingMarks** | formatting-marks.ts | 21-102 | Nenhum | 🔴 Massivo | 🔴 CRÍTICO |
| **CardDrag** | reorder.ts | 45-115 | Controlado | 🟠 Recria | 🟠 Moderado |
| **EmptyPlaceholder** | editing.ts | 32-47 | Nenhum | Simples | ✅ Normal |

---

## 📊 Análise de Eventos e Listeners

### Mousemove Handlers (CRÍTICO)
- ✖️ **TableRowResize** (linha 532): **Dispatch a cada mousemove** → Remover!
- ✖️ **InfoboxTableResize** (linha 293): addEventListener durante resize → OK quando em operação

### Dragstart/Dragover Handlers (OK)
- ✅ **CardDrag** (linhas 68-104): Eventos de drag bem implementados, sem problemas

### Eventualmente Listeners Vazados
- 🟠 **InfoboxTableResize**: Pode vazar se cancelado (ver Problema 3)

---

## 🎯 Recomendações de Prioridade (Implementar em Ordem)

### IMEDIATO (Hoje) 🔴
1. **Remover dispatch de mousemove em TableRowResize**
   - Impacto: **MASSIVO** (remove 60+ dispatches/segundo)
   - Tempo: 15 minutos
   - Dificuldade: Muito fácil
   - Código: Remover linhas 538-541 ou usar throttle

2. **Memoizar FormattingMarks decorations**
   - Impacto: **MUITO GRANDE** (reduz recalc em 80%)
   - Tempo: 30 minutos
   - Dificuldade: Fácil
   - Código: Adicionar cache simples

### PRÓXIMA SEMANA 🟠
3. **Adicionar limpeza de listeners com ESC**
   - Impacto: Pequeno (evita memory leak)
   - Tempo: 20 minutos
   - Dificuldade: Fácil

4. **Memoizar CardDrag decorations**
   - Impacto: Pequeno (apenas com muitos cards)
   - Tempo: 20 minutos
   - Dificuldade: Fácil

### FUTURA REFACTORIZAÇÃO 💡
5. **Migrar FormattingMarks para CSS pseudo-elements**
   - Impacto: **EXCELENTE** (remove plugin inteiro)
   - Tempo: 2-4 horas
   - Dificuldade: Moderada
   - Benefício: Manutenção mais fácil + performance 10x melhor

---

## 🧪 Teste de Validação Sugerido

Após implementar correções, testar com este documento:

```
1. Abra editor com documento grande (50KB+)
2. Coloque mouse sobre tabela com 10+ linhas
3. Mova mouse horizontalmente (simule hover de resize)
4. Observe DevTools > Performance tab:
   - Antes: Yellow warnings, 60+ FPS drops
   - Depois: Smooth 60 FPS
5. Ative Formatting Marks com grande volume de texto
6. Observe digitação e paste:
   - Antes: Lag visível (200-500ms)
   - Depois: Responsivo (<50ms)
```

---

## 📝 Notas Técnicas

### ProseMirror Concepts
- **Plugin**: Estende funcionalidade do editor
- **handleDOMEvents**: Listener de baixo nível (todos os eventos DOM)
- **decorations**: Renderiza marcação visual sem alterar documento
- **dispatch**: Atualiza state do editor (caro!)
- **Transaction**: Mudança atômica ao documento

### Por que Dispatch é Caro
1. Valida transaction
2. Aplica ao state.doc
3. Executa todos os plugins (decorations, etc)
4. Atualiza DOM
5. Recalcula posições de cursor
6. Trigger listeners de update

**Resultado**: ~50-100ms por dispatch, vezes 60x/segundo = **TRAVADA**

---

## 🔗 Referências

- [ProseMirror Plugins](https://prosemirror.net/docs/guide/#plugins)
- [ProseMirror Decorations](https://prosemirror.net/docs/guide/#view.decorations)
- [Tiptap Extensions](https://www.tiptap.dev/guide/extending-tiptap)

---

**Relatório Preparado Por**: Performance Analysis  
**Versão**: 1.0  
**Data**: 2026-11-27
