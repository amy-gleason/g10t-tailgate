"use strict";

const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

const gamesSource = fs.readFileSync("games.js", "utf8");
const appSource = fs.readFileSync("tailgate.js", "utf8");
const context = { window: {} };
vm.createContext(context);
vm.runInContext(gamesSource, context);
const games = context.window.TAILGATE_GAMES;

const alabama = games.alabama;
const kentucky = games.kentucky;
const lsu = games.lsu;
const iowa = games.iowa;
const paths = [alabama.telegraphPath, kentucky.telegraphPath, lsu.telegraphPath, iowa.telegraphPath];

assert.strictEqual(
  JSON.stringify(paths),
  JSON.stringify([
    "G10T-tailgate-data-10-15",
    "G10T-tailgate-Kentucky-10-26",
    "G10T-tailgate-LSU-11-08",
    "G10T-tailgate-Iowa-12-07",
  ]),
);
assert.strictEqual(new Set(paths).size, 4);

assert.strictEqual(lsu.kickoff, "3:30 PM ET");
assert.strictEqual(lsu.schedule, undefined);
assert.strictEqual(
  lsu.foodNote,
  "Menu: Hamburgers, Hotdogs, Lettuce, Tomato, Onion & Condiments, Mac N Cheese, Rolls w/ Honey Cinnamon Butter, Assorted Cookies, 1 dozen frosted chocolate chip cookies, Peanuts. Condiments are included: ketchup, mustard, and relish.",
);
assert.ok(!lsu.foodNote.includes("Ordered for 20"));
assert.ok(!/not confirmed|order placed|cater/i.test(lsu.foodNote));
assert.ok(!/teriyaki|1:15-2:15|feeds 20|High Noon|Nutrl|twelve-pack/i.test(lsu.foodNote));
assert.strictEqual(
  JSON.stringify(lsu.items.map((item) => [item.id, item.target, item.section])),
  JSON.stringify([
    ["cheese-slices", null, "food"],
    ["red-bull", 6, "drink"],
    ["orange-vodka", 1, "drink"],
    ["vodka", 1, "drink"],
    ["champagne", 4, "drink"],
    ["dolly-shots", 1, "drink"],
    ["hard-mountain-dew", 2, "drink"],
    ["diet-soda", 12, "drink"],
    ["regular-soda", 12, "drink"],
    ["water", 2, "drink"],
    ["pineapple-juice", 1, "drink"],
    ["cranberry-juice", 1, "drink"],
    ["mustard-bottles", null, "food"],
    ["golf-balls", 5, "other"],
    ["funny-kiffin-sign", null, "other"],
  ]),
);
assert.ok(!lsu.items.some((item) => item.id === "beer" || item.id === "high-noons" || item.id === "nutrl"));
assert.strictEqual(lsu.items.find((item) => item.id === "dolly-shots").hint, "For Megan");
assert.strictEqual(lsu.items.find((item) => item.id === "cheese-slices").hint, "For burgers");
assert.ok(!lsu.covered.some((item) => /mustard|golf|kiffin/i.test(item.name)));
assert.ok(!kentucky.items.some((item) => item.section === "other"));
assert.ok(!alabama.items.some((item) => item.section === "other"));
assert.strictEqual(
  JSON.stringify(lsu.covered.map((item) => item.name)),
  JSON.stringify(["Beer", "Seltzer", "Jack Fire"]),
);
assert.ok(lsu.covered[0].detail.includes("24 individual drinks"));
assert.ok(lsu.covered[1].detail.includes("24 individual drinks"));
assert.ok(!/high noon|nutrl|twelve-pack|brand/i.test(lsu.covered[1].detail) || /not a specific brand/i.test(lsu.covered[1].detail));
assert.ok(/not set/i.test(lsu.covered[2].detail));
assert.strictEqual(lsu.celebration, "(also Amy\u2019s 55th birthday)");
assert.strictEqual(lsu.weather, undefined);
assert.strictEqual(iowa.weather, undefined);
assert.strictEqual(kentucky.weather, undefined);
assert.strictEqual(alabama.weather, undefined);
assert.ok(!fs.readFileSync("index.html", "utf8").includes("weather.js"));
assert.ok(!fs.readFileSync("lsu/index.html", "utf8").includes("weather.js"));
assert.ok(!fs.readFileSync("kentucky/index.html", "utf8").includes("weather.js"));
assert.ok(!fs.readFileSync("alabama/index.html", "utf8").includes("weather.js"));
assert.ok(!/Daytime temperature \d/.test(fs.readFileSync("weather.js", "utf8")));
assert.strictEqual(lsu.banner, "Tennessee vs LSU");
assert.strictEqual(lsu.location.title, "Smokey Blue Lawn, space SB10");
assert.ok(!lsu.location.status);
assert.strictEqual(kentucky.location.status, "confirm");
assert.ok(!kentucky.celebration && !alabama.celebration);
assert.strictEqual(lsu.seedAttendees, false);
assert.strictEqual(lsu.past, true);
assert.strictEqual(iowa.past, false);
assert.strictEqual(alabama.past && kentucky.past, true);
assert.strictEqual(lsu.media, true);
assert.strictEqual(lsu.mediaApi, "https://g10t-tailgate-media.g10t-tailgate.workers.dev");
assert.strictEqual(kentucky.media, true);
assert.strictEqual(kentucky.mediaApi, lsu.mediaApi);
assert.ok(!alabama.media);
assert.ok(!alabama.mediaApi);

// Iowa: CFP first round, Saturday Dec 19, 2026, 12:00 PM ET.
assert.strictEqual(iowa.pageTitle, "Tennessee vs Iowa");
assert.strictEqual(iowa.banner, "Tennessee vs Iowa");
assert.strictEqual(iowa.telegraphTitle, "G10T tailgate Iowa");
assert.strictEqual(iowa.date, "Saturday, December 19, 2026");
assert.strictEqual(iowa.kickoff, "12:00 PM ET on ABC/ESPN");
assert.ok(!iowa.kickoff.includes("CT"));
assert.ok(/College Football Playoff/.test(iowa.celebration) && /First Round/.test(iowa.celebration));
assert.strictEqual(iowa.heading, "Tennessee vs Iowa, Neyland Stadium");
assert.strictEqual(iowa.seedAttendees, true);
assert.strictEqual(iowa.locationPlacement, "top");
assert.strictEqual(iowa.location.title, "Smokey Blue Lawn, space SB10");
assert.ok(iowa.location.mapsUrl.startsWith("https://www.google.com/maps/"));
assert.strictEqual(iowa.media, true);
assert.strictEqual(iowa.mediaApi, lsu.mediaApi);
assert.strictEqual(
  JSON.stringify(iowa.items.map((item) => [item.id, item.target, item.section, item.singular])),
  JSON.stringify([
    ["red-bull", 6, "drink", "can"],
    ["orange-vodka", 1, "drink", "bottle"],
    ["vodka", 1, "drink", "bottle"],
    ["champagne", 4, "drink", "bottle"],
    ["dolly-shots", 1, "drink", "bottle"],
    ["beer", 3, "drink", "twelve-pack"],
    ["high-noons", 36, "drink", "can"],
    ["nutrl", 36, "drink", "can"],
    ["hard-mountain-dew", 2, "drink", "twelve-pack"],
    ["diet-soda", 12, "drink", "can"],
    ["regular-soda", 12, "drink", "can"],
    ["water", 2, "drink", "twelve-pack"],
    ["pineapple-juice", 1, "drink", "bottle"],
    ["cranberry-juice", 1, "drink", "bottle"],
    ["bloody-mary-mix", 1, "drink", "bottle"],
    ["orange-juice", 1, "drink", "bottle"],
    ["vol-bomb-cups", 24, "drink", "cup"],
  ]),
);
assert.strictEqual(iowa.items.find((item) => item.id === "vol-bomb-cups").hint, "For Vol bombs");
assert.ok(iowa.items.every((item) => item.section === "drink"));
assert.ok(!iowa.items.some((item) => item.id === "cheese-slices" || item.id === "chick-fil-a-biscuits"));
assert.ok(!iowa.items.some((item) => /^ice\b|\bice$/i.test(item.name)));
assert.ok(!iowa.items.some((item) => item.id === "mustard-bottles" || item.id === "golf-balls" || item.id === "funny-kiffin-sign"));
assert.ok(!iowa.covered && !iowa.celebration.includes("birthday"));
assert.strictEqual(iowa.foodNote, "Catering options TBD");
assert.strictEqual(iowa.foodAddLabel, "Add your own food");
assert.strictEqual(iowa.foodAddHint, "Bringing food? Add it in your own words.");
assert.strictEqual(
  iowa.tentNote,
  "3 tables, 2 coolers, 20 chairs, and 20 Gus's chicken biscuits (Amy ordered them). No need to bring these.",
);
assert.deepEqual(iowa.foodCovered, [
  { name: "Chicken biscuits (Gus's)", by: "Amy", qty: 20, unit: "biscuits" },
]);
assert.strictEqual(iowa.drinkAddLabel, "Add your own drink");
assert.strictEqual(iowa.drinkAddHint, "Bringing a drink that isn't listed? Add it in your own words.");
assert.strictEqual(iowa.drinkAddPlaceholder, "Lemonade, iced tea, juice");
assert.strictEqual(iowa.drinkUnitPlaceholder, "cans");
assert.ok(!lsu.drinkAddPlaceholder && !kentucky.drinkAddPlaceholder && !alabama.drinkAddPlaceholder);
assert.ok(!/chick-fil-a/i.test(JSON.stringify({
  note: iowa.foodNote,
  tent: iowa.tentNote,
  covered: iowa.foodCovered,
  label: iowa.drinkAddLabel,
  hint: iowa.drinkAddHint,
  placeholder: iowa.drinkAddPlaceholder,
  items: iowa.items,
})));
assert.ok(iowa.leads.some((line) => line.includes("2 coolers and ice")));
assert.strictEqual(iowa.leads, lsu.leads);
assert.ok(!lsu.tentNote && !kentucky.tentNote && !alabama.tentNote);
assert.ok(!lsu.foodCovered && !kentucky.foodCovered && !alabama.foodCovered);
assert.ok(!lsu.drinkAddLabel && !kentucky.drinkAddLabel && !alabama.drinkAddLabel);
assert.ok(appSource.includes("game.foodAddLabel"));
assert.ok(appSource.includes('game.drinkAddLabel || "Add a drink"'));
assert.ok(appSource.includes("game.tentNote"));
assert.ok(appSource.includes("game.foodCovered"));
assert.ok(fs.readFileSync("jobs.js", "utf8").includes("scrollIntoView"));
assert.ok(fs.readFileSync("jobs.js", "utf8").includes("preventScroll"));
assert.ok(!/Menu: Hamburgers|Ordered for 20/.test(iowa.foodNote));
assert.ok(!/No account and no app/i.test(JSON.stringify(iowa) + appSource));
assert.strictEqual(fs.readFileSync("index.html", "utf8").includes('data-game="iowa"'), true);
assert.ok(fs.readFileSync("lsu/index.html", "utf8").includes('data-game="lsu"'));
assert.ok(fs.readFileSync("lsu/index.html", "utf8").includes('data-asset-root="../"'));

assert.ok(kentucky.foodNote.includes("Grilled Chicken Teriyaki"));
assert.strictEqual(kentucky.telegraphPath, "G10T-tailgate-Kentucky-10-26");
assert.ok(alabama.foodNote.startsWith("Ordered for 20:"));
assert.ok(!alabama.foodNote.includes("ketchup, mustard, and relish"));
assert.ok(!kentucky.foodNote.includes("ketchup, mustard, and relish"));
assert.ok(alabama.items.some((item) => item.id === "cheese-slices"));
assert.ok(!lsu.items.some((item) => item.id === "high-noons" || item.id === "beer"));

for (const game of [iowa, lsu, kentucky, alabama]) {
  assert.strictEqual(
    JSON.stringify(game.gamesMenu.map((link) => link.label)),
    JSON.stringify(["Iowa", "LSU", "Kentucky", "Alabama"]),
  );
  assert.strictEqual(game.gamesMenu.filter((link) => link.current).length, 1);
}
assert.strictEqual(iowa.gamesMenu[0].href, "./");
assert.strictEqual(iowa.gamesMenu[0].current, true);
assert.ok(iowa.gamesMenu.some((link) => link.label === "LSU" && link.href === "lsu/"));
assert.ok(lsu.gamesMenu.some((link) => link.label === "LSU" && link.current && link.href === "../lsu/"));
assert.ok(lsu.gamesMenu.some((link) => link.label === "Iowa" && link.href === "../" && !link.current));
assert.ok(kentucky.gamesMenu.some((link) => link.label === "Iowa" && link.href === "../" && !link.current));
assert.ok(kentucky.gamesMenu.some((link) => link.label === "LSU" && link.href === "../lsu/" && !link.current));
assert.ok(kentucky.gamesMenu.some((link) => link.label === "Kentucky" && link.current));
assert.ok(alabama.gamesMenu.some((link) => link.label === "Alabama" && link.current && link.href === "../alabama/"));
assert.ok(!lsu.pastGames && !kentucky.pastGames && !alabama.pastGames);
assert.ok(!appSource.includes("past-games"));
assert.ok(appSource.includes('aria-label": "Games"'));

assert.ok(appSource.includes("This game is pointed at the Kentucky list."));
assert.ok(appSource.includes("This game is pointed at the Alabama list."));
assert.ok(!appSource.includes("albumUrl"));
assert.ok(!appSource.includes("access_token"));
assert.ok(!appSource.includes("editPage"));
assert.ok(appSource.includes('"/v1/" + game.id + "/"'));
assert.ok(!/shared photos and videos/i.test(gamesSource));
const client = fs.readFileSync("media-client.js", "utf8");
assert.ok(client.includes("Photos and videos aren't available yet"));
assert.ok(client.includes("Messages aren't available yet"));
assert.ok(client.includes("Send message"));
assert.ok(client.includes("localhost"));
assert.ok(!client.includes("local-test-pin"));

console.log("isolation checks passed");
