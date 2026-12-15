/* Gleason Family To-Do. Reads its own Telegraph page directly, and saves
   check, uncheck, and add through the shared list Worker. */
(function () {
  "use strict";

  var DATA_PATH = "Gleason-Family-To-Do-12-15";
  var API = "https://g10t-tailgate-media.g10t-tailgate.workers.dev/v1/todo/list";
  var NAME_KEY = "family-todo-name";
  var REFRESH_MS = 20000;

  var state = { board: null, saving: false, error: "", notice: "", updated: null, loaded: false };

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        if (key === "class") node.className = attrs[key];
        else node.setAttribute(key, attrs[key]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child == null || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(child));
    }
    return node;
  }

  function readName() {
    try { return localStorage.getItem(NAME_KEY) || ""; } catch (e) { return ""; }
  }
  function saveName(value) {
    try { localStorage.setItem(NAME_KEY, value); } catch (e) {}
  }

  function normalize(raw) {
    if (!raw || typeof raw !== "object" || raw.kind !== "family-todo" || !Array.isArray(raw.items)) return null;
    var items = raw.items.filter(function (row) {
      return row && typeof row === "object" && typeof row.id === "string" && typeof row.text === "string";
    }).map(function (row) {
      return {
        id: row.id,
        text: row.text,
        parentId: typeof row.parentId === "string" && row.parentId ? row.parentId : null,
        done: row.done === true,
        doneAt: typeof row.doneAt === "string" ? row.doneAt : null,
        doneBy: typeof row.doneBy === "string" && row.doneBy ? row.doneBy : null,
        addedBy: typeof row.addedBy === "string" ? row.addedBy : "",
      };
    });
    return { revision: typeof raw.revision === "number" ? raw.revision : 0, items: items };
  }

  function loadBoard() {
    return fetch("https://api.telegra.ph/getPage/" + DATA_PATH + "?return_content=true&t=" + Date.now(), { cache: "no-store" })
      .then(function (response) {
        if (!response.ok) throw new Error("load");
        return response.json();
      })
      .then(function (payload) {
        var node = payload && payload.result && payload.result.content && payload.result.content[0];
        var text = node && node.children && node.children[0];
        var board = typeof text === "string" ? normalize(JSON.parse(text)) : null;
        if (!payload.ok || !board) throw new Error("load");
        return board;
      });
  }

  function save(body) {
    return fetch(API, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).then(function (response) {
      return response.json().catch(function () { return null; }).then(function (payload) {
        var board = payload && normalize(payload.board);
        if (!response.ok || !payload || !payload.ok || !board) {
          var message = (payload && payload.error) || "Could not save. Try again.";
          if (response.status === 404 || message === "Unknown game.") message = "Saving isn't switched on yet. Try again later.";
          throw new Error(message);
        }
        return board;
      });
    }, function () {
      throw new Error("Could not save. Check your signal and try again.");
    });
  }

  function shortDate(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });
  }

  // ----- DOM skeleton (built once so typing is never interrupted by refresh) -----
  var header = el("header", { class: "hh-header" });
  var scene =
    '<svg class="hh-scene" viewBox="0 0 390 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">' +
    '<defs><linearGradient id="hh-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9eef2"/><stop offset="1" stop-color="#f8efdc"/></linearGradient>' +
    '<clipPath id="hh-tower"><path d="M296 40h18l5 70h-28z"/></clipPath></defs>' +
    '<rect width="390" height="150" fill="url(#hh-sky)"/>' +
    '<circle cx="72" cy="40" r="17" fill="#f6d38b"/>' +
    '<g fill="#ffffff" opacity=".85"><ellipse cx="150" cy="32" rx="26" ry="7"/><ellipse cx="166" cy="27" rx="16" ry="7"/><ellipse cx="250" cy="22" rx="22" ry="6"/></g>' +
    '<rect x="0" y="92" width="390" height="30" fill="#4f9fb5"/>' +
    '<path d="M0 92q12-4 24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0" fill="none" stroke="#bfe3e6" stroke-width="2"/>' +
    '<path d="M0 104q15-3 30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0" fill="none" stroke="#7fbccc" stroke-width="2" opacity=".8"/>' +
    '<path d="M0 118q40-8 100-4t120 2t170-4v34H0z" fill="#f1e2c2"/>' +
    '<path d="M0 118q40-8 100-4t120 2t170-4" fill="none" stroke="#e2cda3" stroke-width="2"/>' +
    '<g clip-path="url(#hh-tower)"><rect x="290" y="38" width="36" height="74" fill="#fbfaf6"/>' +
    '<g fill="#b8403a" transform="rotate(-28 305 75)"><rect x="270" y="40" width="70" height="9"/><rect x="270" y="58" width="70" height="9"/><rect x="270" y="76" width="70" height="9"/><rect x="270" y="94" width="70" height="9"/></g></g>' +
    '<rect x="293" y="33" width="24" height="8" rx="1" fill="#2b2f33"/><path d="M296 33v-7h18v7z" fill="#f3c969"/><path d="M294 26l11-8 11 8z" fill="#2b2f33"/>' +
    '<rect x="292" y="104" width="26" height="8" fill="#fbfaf6"/><rect x="303" y="80" width="4" height="7" fill="#2b2f33"/>' +
    '<g><path d="M50 128c-2-14-1-26 4-38" fill="none" stroke="#7a5a3a" stroke-width="5" stroke-linecap="round"/>' +
    '<g fill="#4f8f78"><ellipse cx="34" cy="86" rx="20" ry="5" transform="rotate(-18 34 86)"/><ellipse cx="38" cy="74" rx="19" ry="5" transform="rotate(-55 38 74)"/>' +
    '<ellipse cx="55" cy="68" rx="18" ry="5" transform="rotate(-90 55 68)"/><ellipse cx="71" cy="74" rx="19" ry="5" transform="rotate(-125 71 74)"/><ellipse cx="75" cy="86" rx="20" ry="5" transform="rotate(-162 75 86)"/></g>' +
    '<circle cx="52" cy="90" r="2.5" fill="#6b4a2e"/><circle cx="57" cy="91" r="2.5" fill="#6b4a2e"/></g>' +
    "</svg>";
  header.insertAdjacentHTML("beforeend", scene);
  var brand = el("div", { class: "hh-brand" });
  brand.append(el("p", { class: "hh-kicker" }, "Hilton Head Island"));
  brand.append(el("h1", { class: "hh-title" }, "Gleason Family To-Do"));
  brand.append(el("p", { class: "hh-sub" }, "Shared family list"));
  header.append(brand);

  var main = el("main");
  main.append(el("p", { class: "lead" }, "Tap an item to check it off. Tap it again to uncheck it. Everyone with this link sees the same list."));

  var status = el("p", { class: "todo-status", id: "todo-status", role: "status", "aria-live": "polite" }, "Loading the list…");
  var errorBox = el("p", { class: "todo-error", id: "todo-error", role: "alert", hidden: "" });
  var openList = el("ul", { class: "todo-list", id: "todo-open" });
  var doneHead = el("h2", { class: "todo-done-head", id: "todo-done-head" }, "Done");
  var doneList = el("ul", { class: "todo-list", id: "todo-done" });

  var addForm = el("form", { class: "card todo-add", id: "todo-add-form" });
  var textInput = el("input", { class: "input", id: "todo-new-text", name: "text", maxlength: "120", autocomplete: "off", placeholder: "Something to add", enterkeyhint: "done" });
  var nameInput = el("input", { class: "input", id: "todo-name", name: "name", maxlength: "40", autocomplete: "given-name", placeholder: "Optional" });
  nameInput.value = readName();
  nameInput.addEventListener("input", function () { saveName(nameInput.value.trim().slice(0, 40)); });
  var addError = el("p", { class: "field-error", id: "todo-add-error", role: "alert", hidden: "" });
  var addButton = el("button", { class: "btn", type: "submit", id: "todo-add-button" }, "Add to list");
  addForm.append(
    el("h2", null, "Add an item"),
    el("label", { class: "field" }, el("span", { class: "label" }, "What needs doing?"), textInput),
    el("label", { class: "field", style: "margin-top:12px" }, el("span", { class: "label" }, "Your name"), nameInput),
    addError,
    addButton,
  );

  var updated = el("span", { id: "todo-updated" });
  var refreshButton = el("button", { class: "btn ghost small", type: "button", id: "todo-refresh" }, "Refresh");
  var foot = el("div", { class: "todo-foot" }, updated, refreshButton);

  main.append(status, errorBox, openList, addForm, doneHead, doneList, foot);
  document.body.append(header, main);

  function row(item, isSub) {
    var li = el("li", { class: "todo-item" + (item.done ? " done" : "") + (isSub ? " sub" : ""), "data-id": item.id });
    var meta = "";
    if (item.done) {
      var when = shortDate(item.doneAt);
      meta = "Done" + (when ? " " + when : "") + (item.doneBy ? " · " + item.doneBy : "");
    } else if (item.addedBy) {
      meta = "Added by " + item.addedBy;
    }
    var text = el("span", { class: "todo-text" }, el("span", { class: "todo-label" }, item.text));
    if (meta) text.append(el("span", { class: "todo-meta" }, meta));
    var button = el("button", {
      type: "button",
      class: "todo-row",
      role: "checkbox",
      "aria-checked": item.done ? "true" : "false",
      "data-id": item.id,
    }, el("span", { class: "todo-box", "aria-hidden": "true" }, item.done ? "✓" : ""), text);
    if (state.saving) button.setAttribute("aria-disabled", "true");
    button.addEventListener("click", function () { toggle(item); });
    li.append(button);
    return li;
  }

  function render() {
    errorBox.hidden = !state.error;
    errorBox.textContent = state.error;
    if (!state.board) {
      status.textContent = state.loaded ? "" : "Loading the list…";
      return;
    }
    var items = state.board.items;
    var byId = {};
    items.forEach(function (item) { byId[item.id] = item; });
    var tops = items.filter(function (item) { return !item.parentId || !byId[item.parentId]; });
    function kids(id) { return items.filter(function (item) { return item.parentId === id && byId[id]; }); }

    var openNodes = [];
    var doneNodes = [];
    tops.forEach(function (top) {
      var subs = kids(top.id);
      var groupDone = top.done && subs.every(function (s) { return s.done; });
      var li = row(top, false);
      if (subs.length) {
        var ul = el("ul", { class: "todo-subs" });
        subs.forEach(function (s) { ul.append(row(s, true)); });
        li.append(ul);
      }
      (groupDone ? doneNodes : openNodes).push(li);
    });
    openList.replaceChildren.apply(openList, openNodes);
    doneList.replaceChildren.apply(doneList, doneNodes);
    doneHead.hidden = doneNodes.length === 0;
    doneList.hidden = doneNodes.length === 0;
    if (!openNodes.length) openList.replaceChildren(el("li", { class: "todo-item" }, el("p", { class: "hint" }, "All done! Add something new below.")));

    var total = items.length;
    var done = items.filter(function (item) { return item.done; }).length;
    status.textContent = (state.saving ? "Saving… · " : "") + (total - done) + " to do · " + done + " done";
    addButton.disabled = state.saving;
    if (state.updated) {
      updated.textContent = "Updated " + state.updated.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    }
  }

  function refresh(silent) {
    if (state.saving) return Promise.resolve();
    return loadBoard().then(function (board) {
      state.board = board;
      state.loaded = true;
      state.updated = new Date();
      if (!silent) state.error = "";
      render();
    }, function () {
      state.loaded = true;
      if (!state.board || !silent) state.error = "Couldn't reach the to-do list. Check your signal and try again.";
      render();
    });
  }

  function commit(body) {
    if (state.saving) return Promise.resolve(false);
    state.saving = true;
    state.error = "";
    render();
    return save(body).then(function (board) {
      state.board = board;
      state.updated = new Date();
      return true;
    }, function (err) {
      state.error = err && err.message ? err.message : "Could not save. Try again.";
      return loadBoard().then(function (board) { state.board = board; }, function () {});
    }).then(function (ok) {
      state.saving = false;
      render();
      return ok;
    });
  }

  function toggle(item) {
    if (state.saving) return;
    var name = nameInput.value.trim().slice(0, 40);
    commit(item.done ? { op: "uncheck", id: item.id } : { op: "check", id: item.id, name: name });
  }

  addForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = textInput.value.replace(/\s+/g, " ").trim();
    if (!text) {
      addError.hidden = false;
      addError.textContent = "Type an item to add.";
      textInput.focus();
      return;
    }
    addError.hidden = true;
    commit({ op: "add", text: text.slice(0, 120), parentId: null, name: nameInput.value.trim().slice(0, 40) }).then(function (ok) {
      if (ok) {
        textInput.value = "";
        var added = document.getElementById("todo-open");
        if (added) added.scrollIntoView({ block: "nearest" });
      }
    });
  });
  textInput.addEventListener("input", function () { addError.hidden = true; });
  refreshButton.addEventListener("click", function () { refresh(false); });

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") refresh(true);
  });
  window.setInterval(function () {
    if (document.visibilityState === "visible") refresh(true);
  }, REFRESH_MS);

  refresh(false);
})();
