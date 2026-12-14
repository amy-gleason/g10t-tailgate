import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const puppeteer = require("/tmp/pw/node_modules/puppeteer-core");
const root = new URL("..", import.meta.url).pathname;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".png": "image/png", ".webm": "video/webm" };
const gamesSource = readFileSync(join(root, "games.js"), "utf8");
const prodApi = gamesSource.match(/mediaApi: "(https:[^"]+)"/)[1];
const prodHost = new URL(prodApi).host;

function emptyBoard() {
  return { revision: 1, signups: [], donations: [], customItems: [] };
}

function serve(state) {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (request.method === "POST" && url.pathname === "/v1/iowa/bring") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = Buffer.concat(chunks).toString("utf8");
      state.writes.push(body);
      const sent = JSON.parse(body);
      const saved = {
        ok: true,
        added: ["signup-1"],
        board: {
          revision: 2,
          donations: [],
          customItems: [{
            id: "custom-1",
            name: sent.name,
            unit: sent.unit,
            category: sent.category,
            createdAt: "2026-12-14T18:00:00.000Z",
          }],
          signups: [{
            id: "signup-1",
            itemId: "custom-1",
            name: sent.signerName,
            qty: sent.qty,
            note: sent.note || "",
            createdAt: "2026-12-14T18:00:00.000Z",
            updatedAt: "2026-12-14T18:00:00.000Z",
          }],
        },
      };
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify(saved));
      return;
    }
    if (url.pathname.startsWith("/v1/")) {
      const body = url.pathname.includes("/posts") ? { posts: [] } : { files: [] };
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify(body));
      return;
    }
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    const file = join(root, rel);
    if (!file.startsWith(root)) {
      response.writeHead(403);
      response.end();
      return;
    }
    try {
      let body = await readFile(file);
      if (file.endsWith("games.js")) {
        const text = body.toString("utf8").split(prodApi).join(state.localApi);
        if (text.includes(prodHost)) throw new Error("media host was not rewritten");
        body = Buffer.from(text);
      }
      response.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

function boardResponse() {
  return {
    status: 200,
    contentType: "application/json",
    headers: { "access-control-allow-origin": "*" },
    body: JSON.stringify({
      ok: true,
      result: { content: [{ children: [JSON.stringify(emptyBoard())] }] },
    }),
  };
}

async function openPage(browser, state, path) {
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    const url = request.url();
    const host = new URL(url).hostname;
    if (host === prodHost || url.includes("workers.dev")) {
      state.leaks.push(url);
      request.abort();
      return;
    }
    if (url.includes("editPage") || url.includes("access_token")) state.edits += 1;
    if (url.includes("telegra.ph")) {
      if (!state.ready) {
        state.queued.push(request);
        return;
      }
      request.respond(boardResponse());
      return;
    }
    request.continue();
  });
  await page.goto(state.localApi + path, { waitUntil: "domcontentloaded" });
  return page;
}

function release(state) {
  state.ready = true;
  const queued = state.queued.splice(0);
  queued.forEach((request) => request.respond(boardResponse()));
}

async function place(page) {
  return page.evaluate(() => {
    function box(selector) {
      const node = document.querySelector(selector);
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return { top: rect.top, bottom: rect.bottom, display: style.display, text: node.innerText };
    }
    return {
      food: box("#acc-food"),
      drinks: box("#acc-drinks"),
      coming: box("#acc-coming"),
      location: box("#location"),
      heading: box("h1"),
      note: box("#tent-note"),
    };
  });
}

test("iowa write-in, covered biscuits, tent note, and bring scroll", { timeout: 120000 }, async () => {
  const state = { localApi: "", writes: [], leaks: [], edits: 0, ready: false, queued: [] };
  const server = await serve(state);
  state.localApi = "http://127.0.0.1:" + server.address().port;
  const browser = await puppeteer.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: "new",
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--host-resolver-rules=MAP " + prodHost + " 127.0.0.1"],
  });
  try {
    const page = await openPage(browser, state, "/index.html");
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    await page.waitForSelector("#tent-note");
    await page.click('[data-job-card="bring"]');
    await page.waitForFunction(() => {
      const food = document.getElementById("acc-food");
      return food && food.getBoundingClientRect().top < 24 && food.getBoundingClientRect().top > -5;
    });
    const early = await place(page);
    assert.ok(early.food.top < 24 && early.food.top > -5, JSON.stringify(early));
    assert.ok(early.location.bottom <= early.food.top + 1, JSON.stringify(early));
    assert.ok(early.heading.top < 0, JSON.stringify(early));
    assert.match(early.note.text, /Already at the tent/);
    assert.match(early.note.text, /3 tables, 2 coolers, 20 chairs, and 20 Gus's chicken biscuits \(Amy ordered them\)/);
    assert.equal(early.drinks.display, "block");

    release(state);
    await page.waitForFunction(() => document.body.innerText.includes("Chicken biscuits (Gus's)"));
    await page.waitForFunction(() => [...document.images].every((img) => img.complete));
    await page.waitForFunction(() => {
      const food = document.getElementById("acc-food");
      return food && Math.abs(food.getBoundingClientRect().top) < 24;
    });
    const loaded = await place(page);
    assert.ok(loaded.food.top < 24, JSON.stringify(loaded));
    assert.ok(loaded.location.top < 0, JSON.stringify(loaded));
    assert.match(loaded.food.text, /Catering options TBD/);
    assert.match(loaded.food.text, /Add your own food/);
    assert.match(loaded.food.text, /20 of 20 biscuits claimed/);
    assert.match(loaded.food.text, /Amy · 20 biscuits/);
    assert.doesNotMatch(loaded.food.text, /Chick-fil-A/i);
    assert.match(await page.$eval("[data-covered-by='Amy']", (node) => node.innerText), /Amy/);
    assert.equal(await page.$eval("[data-covered-by='Amy']", (node) => node.querySelectorAll("button").length), 0);
    assert.match(loaded.drinks.text, /Beer/);
    assert.match(loaded.drinks.text, /High Noons/);
    assert.match(loaded.drinks.text, /Nutrl/);
    assert.match(loaded.drinks.text, /Add your own drink/);
    assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /Chick-fil-A/i);
    assert.match(await page.$eval("#donations-body", (node) => node.innerText), /Venmo/);
    assert.match(await page.$eval("#coming", (node) => node.innerText), /Total coming: 7/);

    await page.click('[data-job-tab="game"]');
    await page.waitForFunction(() => window.scrollY < 40);
    await page.click('[data-job-tab="bring"]');
    await page.waitForFunction(() => {
      const food = document.getElementById("acc-food");
      return food && food.getBoundingClientRect().top < 24 && food.getBoundingClientRect().top > -5;
    });
    const fromTab = await place(page);
    assert.ok(fromTab.location.top < 0, JSON.stringify(fromTab));
    assert.match(fromTab.note.text, /Already at the tent/);

    await page.click('[data-job-tab="rsvp"]');
    await page.waitForFunction(() => {
      const coming = document.getElementById("acc-coming");
      return coming && coming.getBoundingClientRect().top < 24 && coming.getBoundingClientRect().top > -5;
    });
    const rsvp = await place(page);
    assert.ok(rsvp.coming.top < 24, JSON.stringify(rsvp));
    assert.ok(rsvp.location.top < 0, JSON.stringify(rsvp));

    await page.click('[data-job-tab="bring"]');
    await page.waitForSelector("#drinks-body h3");
    await page.evaluate(() => {
      const heading = [...document.querySelectorAll("#drinks-body h3")].find((node) => node.textContent === "Add your own drink");
      heading.parentElement.querySelector("button").click();
    });
    await page.waitForSelector("#drinks-body form");
    await page.evaluate(() => {
      const form = document.querySelector("#drinks-body form");
      const values = ["Lemonade", "bottles", "Riley", "2", ""];
      [...form.querySelectorAll("input")].forEach((input, index) => {
        input.value = values[index];
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    });
    await page.click("#drinks-body form button[type=submit]");
    await page.waitForFunction(() => document.querySelector("#drinks-body") && document.querySelector("#drinks-body").innerText.includes("Lemonade"));
    assert.equal(state.writes.length, 1);
    assert.deepEqual(JSON.parse(state.writes[0]), {
      op: "add-item",
      name: "Lemonade",
      unit: "bottles",
      category: "drink",
      signerName: "Riley",
      qty: 2,
      note: "",
    });
    const placed = await page.evaluate(() => ({
      drinks: document.querySelector("#drinks-body").innerText.includes("Lemonade"),
      food: document.querySelector("#food-body").innerText.includes("Lemonade"),
    }));
    assert.equal(placed.drinks, true);
    assert.equal(placed.food, false);
    assert.equal(state.edits, 0);
    assert.deepEqual(state.leaks, []);

    await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
    await page.evaluate(() => document.querySelector('[data-job-card="bring"]').click());
    await page.waitForFunction(() => {
      const food = document.getElementById("acc-food");
      const toggle = document.querySelector("#acc-food .acc-toggle");
      return food && toggle && getComputedStyle(toggle).display !== "none" && food.getBoundingClientRect().top < 24;
    });
    const desktop = await place(page);
    assert.ok(desktop.food.top < 24, JSON.stringify(desktop));
    assert.match(desktop.food.text, /Already at the tent/);
    assert.match(desktop.food.text, /Chicken biscuits/);
    assert.equal(desktop.drinks.display, "block");
    assert.match(desktop.drinks.text, /Add your own drink/);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("past games keep their lists and the bring tab still reaches food", { timeout: 120000 }, async () => {
  const state = { localApi: "", writes: [], leaks: [], edits: 0, ready: true, queued: [] };
  const server = await serve(state);
  state.localApi = "http://127.0.0.1:" + server.address().port;
  const browser = await puppeteer.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: "new",
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--host-resolver-rules=MAP " + prodHost + " 127.0.0.1"],
  });
  try {
    const checks = [
      ["/lsu/index.html", /Menu: Hamburgers/, /Add a drink/, null],
      ["/kentucky/index.html", /Grilled Chicken Teriyaki/, /Add a drink/, /Chick-fil-A biscuits/],
      ["/alabama/index.html", /Ordered for 20/, /Add a drink/, null],
    ];
    for (const [path, food, drink, extra] of checks) {
      const page = await openPage(browser, state, path);
      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
      await page.waitForSelector("#food-body .lead, #food-body .card, #food-body p");
      assert.equal(await page.$("#tent-note"), null, path);
      assert.equal(await page.$("[data-covered-by]"), null, path);
      await page.click('[data-job-tab="bring"]');
      await page.waitForFunction(() => {
        const node = document.getElementById("acc-food");
        return node && node.getBoundingClientRect().top < 24 && node.getBoundingClientRect().top > -5;
      });
      const text = await page.$eval("#acc-food", (node) => node.innerText);
      assert.match(text, food, path);
      assert.doesNotMatch(text, /Already at the tent/, path);
      assert.doesNotMatch(text, /Gus's/, path);
      const drinkText = await page.$eval("#drinks-body", (node) => node.innerText);
      assert.match(drinkText, drink, path);
      assert.doesNotMatch(drinkText, /Add your own drink/, path);
      if (extra) assert.match(await page.evaluate(() => document.body.innerText), extra, path);
      else assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /Chick-fil-A/i, path);
      await page.click('[data-job-tab="rsvp"]');
      await page.waitForFunction(() => {
        const node = document.getElementById("acc-coming");
        return node && node.getBoundingClientRect().top < 24;
      });
      await page.close();
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
