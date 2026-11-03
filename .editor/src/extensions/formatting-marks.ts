import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

let showFormattingMarks = false;

export function areFormattingMarksVisible(): boolean {
  return showFormattingMarks;
}

export function toggleFormattingMarks(): boolean {
  showFormattingMarks = !showFormattingMarks;
  return showFormattingMarks;
}

export const FormattingMarks = Extension.create({
  name: "formattingMarks",
  addProseMirrorPlugins() {
    const key = new PluginKey("formattingMarks");
    return [
      new Plugin({
        key,
        props: {
          decorations(state) {
            if (!showFormattingMarks) {
              return DecorationSet.empty;
            }
            const decorations: Decoration[] = [];
            state.doc.descendants((node, position) => {
              if (!node.isText || !node.text) return;
              for (let index = 0; index < node.text.length; index++) {
                const character = node.text[index];
                if (character === " ") {
                  decorations.push(
                    Decoration.widget(
                      position + index,
                      () => {
                        const marker = document.createElement("span");
                        marker.className = "formatting-space";
                        marker.textContent = "·";
                        marker.setAttribute("aria-hidden", "true");
                        return marker;
                      },
                      { side: 1 }
                    )
                  );
                }
                if (character === "\t") {
                  decorations.push(
                    Decoration.widget(
                      position + index,
                      () => {
                        const marker = document.createElement("span");
                        marker.className = "formatting-tab";
                        marker.textContent = "→";
                        marker.setAttribute("aria-hidden", "true");
                        return marker;
                      },
                      { side: 1 }
                    )
                  );
                }
              }
            });
            state.doc.descendants((node, position) => {
              if (node.type.name === "hardBreak") {
                decorations.push(
                  Decoration.widget(
                    position + node.nodeSize,
                    () => {
                      const marker = document.createElement("span");
                      marker.className = "formatting-linebreak";
                      marker.textContent = "↵";
                      marker.setAttribute("aria-hidden", "true");
                      return marker;
                    },
                    { side: -1 }
                  )
                );
                return;
              }
              if (!node.isBlock || node.isText) return;
              if (node.type.name === "paragraph" || node.type.name === "heading") {
                decorations.push(
                  Decoration.widget(
                    position + node.nodeSize - 1,
                    () => {
                      const marker = document.createElement("span");
                      marker.className = "formatting-paragraph";
                      marker.textContent = "¶";
                      marker.setAttribute("aria-hidden", "true");
                      return marker;
                    },
                    { side: -1 }
                  )
                );
              }
            });
            return DecorationSet.create(state.doc, decorations);
          }
        }
      })
    ];
  }
});
