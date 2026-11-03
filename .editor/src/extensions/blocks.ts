import { Node } from "@tiptap/core";

export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  parseHTML() {
    return [{ tag: 'aside[data-callout="true"]' }];
  },
  renderHTML() {
    return [
      "aside",
      { "data-callout": "true", class: "editor-callout" },
      0
    ];
  }
});

export const Card = Node.create({
  name: "card",
  group: "block",
  content: "block+",
  defining: true,
  parseHTML() {
    return [{ tag: 'div[data-card="true"]' }];
  },
  renderHTML() {
    return [
      "div",
      { "data-card": "true", class: "editor-card" },
      0
    ];
  }
});

export const CardGrid = Node.create({
  name: "cardGrid",
  group: "block",
  content: "card+",
  defining: true,
  parseHTML() {
    return [{ tag: 'div[data-card-grid="true"]' }];
  },
  renderHTML() {
    return [
      "div",
      { "data-card-grid": "true", class: "editor-card-grid" },
      0
    ];
  }
});

export const PhotoGallery = Node.create({
  name: "photoGallery",
  group: "block",
  content: "image*",
  defining: true,
  isolating: true,
  parseHTML() {
    return [
      {
        tag: 'div[data-photo-gallery="true"]'
      }
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      {
        ...HTMLAttributes,
        "data-photo-gallery": "true",
        class: "editor-photo-gallery"
      },
      0
    ];
  }
});

export const Infobox = Node.create({
  name: "infobox",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      alignment: {
        default: "right",
        parseHTML: (element) =>
          element.getAttribute("data-alignment") || "right",
        renderHTML: (attributes) => ({
          "data-alignment": attributes.alignment
        })
      }
    };
  },
  parseHTML() {
    return [{ tag: 'aside[data-infobox="true"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "aside",
      {
        ...HTMLAttributes,
        class: "editor-infobox",
        "data-infobox": "true",
        "data-alignment": HTMLAttributes["data-alignment"] || "right"
      },
      0
    ];
  }
});
