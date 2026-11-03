import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export const ParagraphClass = Extension.create({
  name: "paragraphClass",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          class: {
            default: null,
            keepOnSplit: false,
            parseHTML: (element: HTMLElement) =>
              ["card-category", "card-institution"].find((name) =>
                element.classList.contains(name)
              ) ?? null,
            renderHTML: (attributes: Record<string, unknown>) =>
              attributes.class ? { class: attributes.class as string } : {}
          }
        }
      }
    ];
  }
});

export const EmptyPlaceholder = Extension.create({
  name: "emptyPlaceholder",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations: ({ doc }) => {
            if (doc.childCount !== 1) return null;
            const first = doc.firstChild;
            if (!first || first.type.name !== "paragraph" || first.content.size > 0) {
              return null;
            }
            return DecorationSet.create(doc, [
              Decoration.node(0, first.nodeSize, {
                class: "is-editor-empty",
                "data-placeholder":
                  "Comece a escrever aqui… use o menu Inserir para adicionar imagens, tabelas, botões e mais."
              })
            ]);
          }
        }
      })
    ];
  }
});
