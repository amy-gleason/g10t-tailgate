// Shared family to-do list (/todo/). Stored on its own Telegraph page, separate
// from every tailgate game. The Telegraph token is read from env.TELEGRAPH_TOKEN
// at request time and is never logged or returned. Anyone with the link can
// check, uncheck, and add items, matching the open tailgate sign-ups.

export const TODO_PAGE = { path: "Gleason-Family-To-Do-12-15", title: "Gleason Family To-Do" };

const BODY_LIMIT = 4096;
const WRITE_LIMIT = 30;
const WRITE_WINDOW_MS = 60 * 1000;
const MAX_ITEMS = 300;
const MAX_TEXT = 120;
const MAX_NAME = 40;

const OPS = {
  check: ["op", "id", "name"],
  uncheck: ["op", "id"],
  add: ["op", "text", "parentId", "name"],
};

const hits = new Map();

export function resetTodoWriteWindow() {
  hits.clear();
}

function allowWrite(ip, now) {
  const key = ip || "unknown";
  const fresh = (hits.get(key) || []).filter((stamp) => now - stamp < WRITE_WINDOW_MS);
  if (fresh.length >= WRITE_LIMIT) {
    hits.set(key, fresh);
    return false;
  }
  fresh.push(now);
  hits.set(key, fresh);
  if (hits.size > 500) hits.delete(hits.keys().next().value);
  return true;
}

function clean(value, max, allowEmpty) {
  if (allowEmpty && (value == null || value === "")) return "";
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  if (text.length > max) return null;
  if (!text && !allowEmpty) return null;
  return text;
}

function entryId(value) {
  return typeof value === "string" && /^[A-Za-z0-9-]{1,80}$/.test(value) ? value : null;
}

function exactKeys(body, keys) {
  const present = Object.keys(body);
  if (present.length !== keys.length) return false;
  return keys.every((key) => Object.prototype.hasOwnProperty.call(body, key));
}

function keepItem(row) {
  if (!row || typeof row !== "object" || typeof row.id !== "string" || typeof row.text !== "string") return null;
  return {
    id: row.id,
    text: row.text,
    parentId: typeof row.parentId === "string" && row.parentId ? row.parentId : null,
    done: row.done === true,
    doneAt: typeof row.doneAt === "string" ? row.doneAt : null,
    doneBy: typeof row.doneBy === "string" && row.doneBy ? row.doneBy : null,
    addedBy: typeof row.addedBy === "string" ? row.addedBy : "",
    createdAt: typeof row.createdAt === "string" ? row.createdAt : "",
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : "",
  };
}

export function normalizeTodo(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  return {
    kind: "family-todo",
    revision: typeof source.revision === "number" && source.revision >= 0 ? source.revision : 0,
    items: Array.isArray(source.items) ? source.items.map(keepItem).filter(Boolean) : [],
  };
}

export function applyTodo(board, body) {
  const op = typeof body.op === "string" ? body.op : "";
  if (!OPS[op] || !exactKeys(body, OPS[op])) return { ok: false, error: "That action is not supported." };
  const next = { ...board, items: board.items.map((row) => ({ ...row })) };
  const when = new Date().toISOString();
  let added = null;

  if (op === "check" || op === "uncheck") {
    const id = entryId(body.id);
    const row = id ? next.items.find((item) => item.id === id) : null;
    if (!row) return { ok: false, error: "That item is no longer on the list. Refresh and try again." };
    if (op === "check") {
      const name = clean(body.name, MAX_NAME, true);
      if (name == null) return { ok: false, error: "Keep the name under 40 characters." };
      if (!row.done) {
        row.done = true;
        row.doneAt = when;
        row.doneBy = name || null;
        row.updatedAt = when;
      }
    } else if (row.done) {
      row.done = false;
      row.doneAt = null;
      row.doneBy = null;
      row.updatedAt = when;
    }
  } else if (op === "add") {
    const text = clean(body.text, MAX_TEXT, false);
    if (!text) return { ok: false, error: "Type an item to add. Keep it under 120 characters." };
    const name = clean(body.name, MAX_NAME, true);
    if (name == null) return { ok: false, error: "Keep the name under 40 characters." };
    let parentId = null;
    if (body.parentId != null && body.parentId !== "") {
      parentId = entryId(body.parentId);
      const parent = parentId ? next.items.find((item) => item.id === parentId) : null;
      if (!parent || parent.parentId) return { ok: false, error: "That item is no longer on the list. Refresh and try again." };
    }
    if (next.items.length >= MAX_ITEMS) return { ok: false, error: "The list is full. Text Amy and she'll make room." };
    const same = (item) => item.text.toLowerCase() === text.toLowerCase() && item.parentId === parentId;
    const existing = next.items.find(same);
    if (existing) return { ok: true, board: next, added: existing.id, unchanged: true };
    added = crypto.randomUUID();
    const row = { id: added, text, parentId, done: false, doneAt: null, doneBy: null, addedBy: name, createdAt: when, updatedAt: when };
    if (parentId) {
      let last = next.items.findIndex((item) => item.id === parentId);
      next.items.forEach((item, index) => {
        if (item.parentId === parentId) last = index;
      });
      next.items.splice(last + 1, 0, row);
    } else {
      next.items.push(row);
    }
  }
  return { ok: true, board: next, added };
}

function pageText(payload) {
  const node = payload && payload.result && payload.result.content && payload.result.content[0];
  const child = node && node.children && node.children[0];
  return typeof child === "string" ? child : "";
}

async function readTodo() {
  const fail = { error: "Couldn't reach the to-do list. Check your signal and try again.", status: 502 };
  const response = await fetch("https://api.telegra.ph/getPage/" + TODO_PAGE.path + "?return_content=true");
  if (!response.ok) return fail;
  const payload = await response.json();
  if (!payload || !payload.ok) return fail;
  const text = pageText(payload);
  if (!text) return fail;
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return fail;
  }
  // Only ever write back a page that is the to-do list, never a tailgate board.
  if (!parsed || typeof parsed !== "object" || parsed.kind !== "family-todo" || !Array.isArray(parsed.items)) return fail;
  return { board: normalizeTodo(parsed) };
}

async function writeTodo(board, token) {
  const body = new URLSearchParams();
  body.set("access_token", token);
  body.set("title", TODO_PAGE.title);
  body.set("content", JSON.stringify([{ tag: "pre", children: [JSON.stringify(board)] }]));
  body.set("return_content", "true");
  const response = await fetch("https://api.telegra.ph/editPage/" + TODO_PAGE.path, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!response.ok) return false;
  const payload = await response.json();
  return Boolean(payload && payload.ok);
}

async function readBody(request) {
  if (!request.body) return { error: "That action is not supported.", status: 400 };
  const reader = request.body.getReader();
  const chunks = [];
  let received = 0;
  while (true) {
    const step = await reader.read();
    if (step.done) break;
    received += step.value.byteLength;
    if (received > BODY_LIMIT) return { error: "That save is too large.", status: 413 };
    chunks.push(step.value);
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  chunks.forEach((chunk) => {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  });
  const type = request.headers.get("content-type") || "";
  if (!type.toLowerCase().includes("application/json")) return { error: "That action is not supported.", status: 400 };
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { error: "That action is not supported.", status: 400 };
    return { body: parsed };
  } catch {
    return { error: "That action is not supported.", status: 400 };
  }
}

export async function handleTodoWrite(request, env, origin, json) {
  if (request.method !== "POST") return json({ error: "That action is not supported." }, 405, origin);
  const loaded = await readBody(request);
  if (loaded.error) return json({ error: loaded.error }, loaded.status, origin);
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (!allowWrite(ip, Date.now())) return json({ error: "Too many saves. Wait a minute and try again." }, 429, origin);
  const token = env.TELEGRAPH_TOKEN || "";
  if (!token) return json({ error: "The list can't be saved right now." }, 503, origin);
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await readTodo();
    if (current.error) return json({ error: current.error }, current.status, origin);
    const applied = applyTodo(current.board, loaded.body);
    if (!applied.ok) return json({ error: applied.error }, 400, origin);
    if (applied.unchanged) return json({ ok: true, board: current.board, added: applied.added }, 200, origin);
    const saved = { ...applied.board, revision: current.board.revision + 1 };
    const wrote = await writeTodo(saved, token);
    if (wrote) return json({ ok: true, board: saved, added: applied.added }, 200, origin);
  }
  return json({ error: "Could not save. Try again." }, 502, origin);
}
