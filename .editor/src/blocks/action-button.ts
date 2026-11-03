import { Node } from "@tiptap/core";

export type ButtonKind = "ticket" | "whatsapp" | "email" | "phone" | "link";
export type ButtonAlign = "left" | "center" | "right" | "full";

export type ButtonAttrs = {
  label: string;
  href: string;
  kind: ButtonKind;
  color: string;
  align: ButtonAlign;
};

export const BUTTON_KINDS: {
  kind: ButtonKind;
  name: string;
  label: string;
  color: string;
  hint: string;
}[] = [
  { kind: "ticket", name: "Comprar ingresso", label: "Comprar ingresso", color: "#7D2630", hint: "Endereço da página de venda de ingressos" },
  { kind: "whatsapp", name: "Chamar no WhatsApp", label: "Chamar no WhatsApp", color: "#567C60", hint: "Número do WhatsApp com DDD" },
  { kind: "email", name: "Enviar e-mail", label: "Enviar e-mail", color: "#7D2630", hint: "Endereço de e-mail" },
  { kind: "phone", name: "Ligar por telefone", label: "Ligar agora", color: "#7D2630", hint: "Número de telefone com DDD" },
  { kind: "link", name: "Outro link", label: "Saiba mais", color: "#7D2630", hint: "Endereço do link" }
];

export const BUTTON_COLORS: { name: string; value: string }[] = [
  { name: "Vinho", value: "#7D2630" },
  { name: "Verde", value: "#567C60" },
  { name: "Marrom", value: "#5C4033" },
  { name: "Preto", value: "#2B2623" },
  { name: "Azul", value: "#2F5D8A" },
  { name: "Dourado", value: "#B8860B" }
];

const DEFAULT_COLOR = "#7D2630";

function isButtonKind(value: unknown): value is ButtonKind {
  return BUTTON_KINDS.some((item) => item.kind === value);
}

function isAlign(value: unknown): value is ButtonAlign {
  return value === "left" || value === "center" || value === "right" || value === "full";
}

export function normalizeColor(value: unknown): string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toUpperCase()
    : DEFAULT_COLOR;
}

// Cor do texto com contraste suficiente sobre o fundo escolhido.
export function readableTextColor(background: string): string {
  const hex = normalizeColor(background).slice(1);
  const [red, green, blue] = [0, 2, 4].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return luminance > 0.4 ? "#1F1A17" : "#FFFFFF";
}

function rgbToHex(value: string): string | null {
  const match = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(value);
  if (match) {
    return `#${[match[1], match[2], match[3]]
      .map((part) => Number(part).toString(16).padStart(2, "0"))
      .join("")}`.toUpperCase();
  }
  return /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : null;
}

function brPhoneDigits(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
}

export function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 13;
}

export function buildButtonHref(kind: ButtonKind, value: string, message = ""): string {
  const clean = value.trim();
  if (kind === "whatsapp") {
    const text = message.trim();
    return `https://wa.me/${brPhoneDigits(clean)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
  }
  if (kind === "email") return `mailto:${clean}`;
  if (kind === "phone") return `tel:+${brPhoneDigits(clean)}`;
  return /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
}

export function readButtonValue(
  kind: ButtonKind,
  href: string
): { value: string; message: string } {
  if (kind === "whatsapp") {
    const match = /^https:\/\/wa\.me\/(\d+)(?:\?text=(.*))?$/.exec(href);
    if (!match) return { value: "", message: "" };
    let message = "";
    try {
      message = decodeURIComponent(match[2] ?? "");
    } catch {
      message = "";
    }
    return { value: match[1].replace(/^55(?=\d{10,11}$)/, ""), message };
  }
  if (kind === "email") return { value: href.replace(/^mailto:/i, ""), message: "" };
  if (kind === "phone") {
    return { value: href.replace(/^tel:\+?(?:55)?/i, ""), message: "" };
  }
  return { value: href, message: "" };
}

function paintButton(link: HTMLElement, attrs: ButtonAttrs): void {
  const color = normalizeColor(attrs.color);
  link.className = "editor-button";
  link.textContent = attrs.label;
  link.setAttribute(
    "style",
    `background-color: ${color}; color: ${readableTextColor(color)}`
  );
}

// Bloco de botão de ação. No HTML publicado é um <a> comum dentro de um <div>.
export const ActionButton = Node.create({
  name: "actionButton",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      label: {
        default: "Saiba mais",
        rendered: false,
        parseHTML: (element: HTMLElement) =>
          element.querySelector("a")?.textContent?.trim() || "Saiba mais"
      },
      href: {
        default: "",
        rendered: false,
        parseHTML: (element: HTMLElement) =>
          element.querySelector("a")?.getAttribute("href") ?? ""
      },
      kind: {
        default: "link",
        rendered: false,
        parseHTML: (element: HTMLElement) => {
          const kind = element.querySelector("a")?.getAttribute("data-kind");
          return isButtonKind(kind) ? kind : "link";
        }
      },
      color: {
        default: DEFAULT_COLOR,
        rendered: false,
        parseHTML: (element: HTMLElement) => {
          const style = element.querySelector("a")?.style.backgroundColor ?? "";
          return rgbToHex(style) ?? DEFAULT_COLOR;
        }
      },
      align: {
        default: "center",
        rendered: false,
        parseHTML: (element: HTMLElement) => {
          const align = element.getAttribute("data-align");
          return isAlign(align) ? align : "center";
        }
      }
    };
  },
  parseHTML() {
    return [{ tag: "div[data-action-button]" }];
  },
  renderHTML({ node }) {
    const attrs = node.attrs as ButtonAttrs;
    const color = normalizeColor(attrs.color);
    const link: Record<string, string> = {
      class: "editor-button",
      href: attrs.href,
      "data-kind": attrs.kind,
      style: `background-color: ${color}; color: ${readableTextColor(color)}`
    };
    if (/^https?:\/\//i.test(attrs.href)) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    return [
      "div",
      {
        class: "editor-button-block",
        "data-action-button": "true",
        "data-align": attrs.align
      },
      ["a", link, attrs.label]
    ];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("div");
      dom.className = "editor-button-block";
      dom.contentEditable = "false";
      const link = document.createElement("a");
      link.setAttribute("role", "button");
      link.title = "Clique duas vezes para editar o botão";
      link.addEventListener("click", (event) => event.preventDefault());
      dom.append(link);
      const render = (attrs: ButtonAttrs): void => {
        dom.dataset.align = attrs.align;
        paintButton(link, attrs);
      };
      render(node.attrs as ButtonAttrs);
      return {
        dom,
        update(updated) {
          if (updated.type !== node.type) return false;
          render(updated.attrs as ButtonAttrs);
          return true;
        }
      };
    };
  }
});
