import { Mark, mergeAttributes } from "@tiptap/core";

// Tamanhos no padrão dos editores de texto (pontos), convertidos para px.
export const FONT_SIZES = [
  { points: 8, px: 11 },
  { points: 10, px: 13 },
  { points: 12, px: 16 },
  { points: 14, px: 19 },
  { points: 16, px: 21 },
  { points: 18, px: 24 }
] as const;
export const DEFAULT_FONT_POINTS = 12;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    fontSize: {
      setFontSize: (px: number) => ReturnType;
      unsetFontSize: () => ReturnType;
    };
  }
}

export const FontSize = Mark.create({
  name: "fontSize",
  addAttributes() {
    return {
      size: {
        default: null,
        parseHTML: (element) => {
          const value = parseFloat(element.style.fontSize);
          return element.style.fontSize.endsWith("px") && value > 0
            ? Math.round(value)
            : null;
        },
        renderHTML: (attributes) =>
          attributes.size ? { style: `font-size: ${attributes.size}px` } : {}
      }
    };
  },
  parseHTML() {
    return [
      {
        tag: "span",
        getAttrs: (element) =>
          (element as HTMLElement).style.fontSize.endsWith("px") ? {} : false
      }
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  },
  addCommands() {
    return {
      setFontSize:
        (px) =>
        ({ commands }) =>
          commands.setMark(this.name, { size: px }),
      unsetFontSize:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name)
    };
  }
});
