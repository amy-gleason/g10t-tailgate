import assert from "node:assert/strict";
import test from "node:test";
import { applyTodo, normalizeTodo, TODO_PAGE } from "../src/todo.js";
import worker from "../src/index.js";

function seed() {
  const row = (id, text, parentId = null, done = false) => ({ id, text, parentId, done, doneAt: done ? "2026-12-15T18:00:00.000Z" : null, doneBy: done ? "Amy" : null, addedBy: "", createdAt: "", updatedAt: "" });
  return normalizeTodo({ kind: "family-todo", revision: 1, items: [row("a", "Golf cart shopping"), row("t", "Tech support"), row("t-ipad", "iPad", "t"), row("f", "Credit freezes", null, true)] });
}

test("to-do page path is its own Telegraph page", () => {
  assert.equal(TODO_PAGE.path, "Gleason-Family-To-Do-12-15");
});

test("check and uncheck", () => {
  const checked = applyTodo(seed(), { op: "check", id: "a", name: "Morgan" });
  assert.equal(checked.ok, true);
  const a = checked.board.items.find((i) => i.id === "a");
  assert.equal(a.done, true);
  assert.equal(a.doneBy, "Morgan");
  const unchecked = applyTodo(checked.board, { op: "uncheck", id: "a" });
  const b = unchecked.board.items.find((i) => i.id === "a");
  assert.equal(b.done, false);
  assert.equal(b.doneBy, null);
});

test("add appends a top-level item and ignores exact duplicates", () => {
  const added = applyTodo(seed(), { op: "add", text: "  Buy   stamps ", parentId: null, name: "Mike" });
  assert.equal(added.ok, true);
  const last = added.board.items.at(-1);
  assert.equal(last.text, "Buy stamps");
  assert.equal(last.addedBy, "Mike");
  const dup = applyTodo(added.board, { op: "add", text: "buy stamps", parentId: null, name: "" });
  assert.equal(dup.unchanged, true);
});

test("sub-items go right after their parent; no nesting under a sub-item", () => {
  const added = applyTodo(seed(), { op: "add", text: "Phone", parentId: "t", name: "" });
  assert.deepEqual(added.board.items.map((i) => i.id).slice(0, 4), ["a", "t", "t-ipad", added.added]);
  assert.equal(applyTodo(seed(), { op: "add", text: "Nope", parentId: "t-ipad", name: "" }).ok, false);
});

test("bad requests are rejected", () => {
  assert.equal(applyTodo(seed(), { op: "delete", id: "a" }).ok, false);
  assert.equal(applyTodo(seed(), { op: "check", id: "missing", name: "" }).ok, false);
  assert.equal(applyTodo(seed(), { op: "add", text: "", parentId: null, name: "" }).ok, false);
  assert.equal(applyTodo(seed(), { op: "add", text: "x".repeat(121), parentId: null, name: "" }).ok, false);
});

test("todo route exists and tailgate list routes still answer", async () => {
  const env = {};
  const get = await worker.fetch(new Request("https://w.example/v1/todo/list"), env);
  assert.equal(get.status, 405);
  const unknown = await worker.fetch(new Request("https://w.example/v1/todo/bring", { method: "POST" }), env);
  assert.equal(unknown.status, 404);
  const iowa = await worker.fetch(new Request("https://w.example/v1/iowa/bring", { method: "GET" }), env);
  assert.equal(iowa.status, 405);
});
