import assert from "node:assert/strict";
import { test } from "node:test";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { history, undo } from "@tiptap/pm/history";
import { movedOrder, reorderChildren } from "../src/extensions/reorder.ts";

const schema = new Schema({
  nodes: {
    doc: { content: "container+" },
    container: { content: "item+" },
    item: { attrs: { id: { default: "" } }, content: "text*" },
    text: {}
  }
});

function setup() {
  const items = ["A", "B", "C"].map((id) => schema.node("item", { id }, schema.text(id)));
  const parent = schema.node("container", null, items);
  const state = EditorState.create({ doc: schema.node("doc", null, [parent]), plugins: [history()] });
  return { parent, state };
}

test("reordena irmãos preservando conteúdo e permite desfazer", () => {
  const { parent, state } = setup();
  const tr = reorderChildren(state, 0, parent, movedOrder(3, 0, 2));
  assert.ok(tr);
  const moved = state.apply(tr);
  assert.equal(moved.doc.textContent, "BCA");
  assert.deepEqual(Array.from({ length: 3 }, (_, i) => moved.doc.firstChild!.child(i).attrs.id), ["B", "C", "A"]);
  let restored = moved;
  assert.ok(undo(moved, (transaction) => { restored = moved.apply(transaction); }));
  assert.equal(restored.doc.textContent, "ABC");
});

test("reordenação rejeita lista inválida e documento modificado", () => {
  const { parent, state } = setup();
  assert.equal(reorderChildren(state, 0, parent, [0, 0, 2]), null);
  assert.equal(reorderChildren(state, 0, parent, [0, 1, 3]), null);
  assert.equal(reorderChildren(state, 0, parent, [0, 1, 2]), null);
  const changed = state.apply(state.tr.insertText("!", 2));
  assert.equal(reorderChildren(changed, 0, parent, [2, 1, 0]), null);
});
