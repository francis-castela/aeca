import assert from "node:assert/strict";
import { test } from "node:test";
import { clearDraft, describeDraftAge, loadDraft, saveDraft, type DraftStorage } from "../src/drafts.ts";

function memoryStorage(): DraftStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key)
  };
}

test("salva, recupera e limpa o rascunho de um documento novo", () => {
  const storage = memoryStorage();
  assert.equal(loadDraft(storage, null), null);
  assert.ok(saveDraft(storage, { slug: null, title: "Olá", html: "<p>x</p>", baseUpdatedAt: null }));
  const draft = loadDraft(storage, null);
  assert.equal(draft?.title, "Olá");
  assert.equal(draft?.html, "<p>x</p>");
  clearDraft(storage, null);
  assert.equal(loadDraft(storage, null), null);
});

test("rascunhos de páginas diferentes não se misturam", () => {
  const storage = memoryStorage();
  saveDraft(storage, { slug: "a", title: "A", html: "", baseUpdatedAt: "2026-01-01" });
  saveDraft(storage, { slug: "b", title: "B", html: "", baseUpdatedAt: null });
  assert.equal(loadDraft(storage, "a")?.baseUpdatedAt, "2026-01-01");
  assert.equal(loadDraft(storage, "b")?.title, "B");
});

test("ignora dados corrompidos e falhas de armazenamento", () => {
  const storage = memoryStorage();
  storage.setItem("aeca-editor-draft:v1:__novo__", "{nao e json");
  assert.equal(loadDraft(storage, null), null);
  const full: DraftStorage = {
    getItem: () => null,
    setItem: () => {
      throw new Error("cheio");
    },
    removeItem: () => {}
  };
  assert.equal(saveDraft(full, { slug: null, title: "", html: "", baseUpdatedAt: null }), false);
});

test("descreve a idade do rascunho", () => {
  const now = new Date("2026-05-01T12:00:00Z");
  assert.equal(describeDraftAge("2026-05-01T11:58:00Z", now), "há 2 min");
  assert.equal(describeDraftAge("2026-05-01T09:00:00Z", now), "há 3 h");
  assert.equal(describeDraftAge("2026-04-29T12:00:00Z", now), "há 2 dias");
});
