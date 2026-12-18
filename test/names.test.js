"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
  createContext,
  loadScene,
  plain,
} = require("../scripts/lib/scene-loader.js");

const PLAYER_LIST = "div.div_player_name.truncate";
const SPECTATOR_PANEL = "td.div_name_header.div_spectator_player_info span";
const PLAYER_NAME =
  "text: name, css: { color_disconnected: disconnected, color_negative: defeated }";
const WARNING = "Show AI Personality Names: no name binding to rewrite in ";

// The data-bind of each element the two selectors match in stock
// live_game_players.html (lines 182 and 318, and 477-497).
function stockMarkup() {
  return {
    [PLAYER_LIST]: [PLAYER_NAME, PLAYER_NAME],
    [SPECTATOR_PANEL]: [
      "visible: ai",
      "text: name",
      "text: name",
      undefined,
      "text: $data",
    ],
  };
}

// attr(name, fn) as jQuery runs it: fn gets each element's value, and a return
// of undefined leaves the attribute as it was.
function fakeJquery(markup) {
  return (selector) => ({
    attr: (name, fn) => {
      assert.equal(name, "data-bind");
      const bindings = markup[selector] || [];
      bindings.forEach((binding, index) => {
        const next = fn(index, binding);
        if (next !== undefined) {
          bindings[index] = String(next);
        }
      });
    },
  });
}

function load(markup) {
  const tooltips = [];
  const ctx = createContext({
    $: fakeJquery(markup || stockMarkup()),
    loc: (text) => "<" + text + ">",
    model: {
      playerToolTip: (army) => {
        tooltips.push(army);
        return "stock tooltip";
      },
    },
  });
  loadScene(ctx, "live_game_players");
  return { ctx, tooltips };
}

const personality = { display_name: "!LOC:Absurd" };

describe("aiPersonalityLabel", () => {
  const label = (army) => load().ctx.model.aiPersonalityLabel(army);

  it("leaves a human player's name alone", () => {
    assert.equal(label({ name: "Ada", slots: ["Ada"] }), "Ada");
  });

  it("falls back to the army name when the personality has no name", () => {
    assert.equal(label({ name: "AI", personality: {} }), "AI");
    assert.equal(
      label({ name: "AI", personality: { display_name: "" } }),
      "AI"
    );
  });

  it("names the army's players, then the translated personality", () => {
    assert.equal(
      label({ name: "Army", slots: ["Ada", "Bo"], personality }),
      "Ada Bo (<!LOC:Absurd>)"
    );
  });

  it("drops empty and repeated slot names", () => {
    assert.equal(
      label({
        name: "Army",
        slots: ["Ada", "", null, "Ada", undefined, "Bo"],
        personality,
      }),
      "Ada Bo (<!LOC:Absurd>)"
    );
  });

  it("uses the army name when the slots name nobody", () => {
    assert.equal(
      label({ name: "Army", slots: [], personality }),
      "Army (<!LOC:Absurd>)"
    );
    assert.equal(
      label({ name: "Army", slots: ["", null], personality }),
      "Army (<!LOC:Absurd>)"
    );
    assert.equal(label({ name: "Army", personality }), "Army (<!LOC:Absurd>)");
  });
});

describe("playerToolTip", () => {
  it("gives the stock tooltip a copy of the army with the label, escaped", () => {
    const { ctx, tooltips } = load();
    const army = {
      name: "Army",
      slots: ["<b>Ada</b>"],
      personality: personality,
      defeated: true,
    };

    assert.equal(ctx.model.playerToolTip(army), "stock tooltip");

    assert.deepEqual(plain(tooltips), [
      {
        name: "&lt;b&gt;Ada&lt;/b&gt; (&lt;!LOC:Absurd&gt;)",
        slots: ["<b>Ada</b>"],
        personality: personality,
        defeated: true,
      },
    ]);
    assert.equal(army.name, "Army");
  });
});

describe("name bindings", () => {
  it("rewrites the player list's name bindings and keeps the rest", () => {
    const markup = stockMarkup();
    const { ctx } = load(markup);

    assert.deepEqual(markup[PLAYER_LIST], [
      "text: model.aiPersonalityLabel($data), css: { color_disconnected: disconnected, color_negative: defeated }",
      "text: model.aiPersonalityLabel($data), css: { color_disconnected: disconnected, color_negative: defeated }",
    ]);
    assert.deepEqual(ctx.console.lines.warn, []);
  });

  it("rewrites only the spectator panel's name spans", () => {
    const markup = stockMarkup();
    load(markup);

    assert.deepEqual(markup[SPECTATOR_PANEL], [
      "visible: ai",
      "text: model.aiPersonalityLabel($data)",
      "text: model.aiPersonalityLabel($data)",
      undefined,
      "text: $data",
    ]);
  });

  it("warns for each selector with no name binding to rewrite", () => {
    const { ctx } = load({
      [PLAYER_LIST]: ["text: names"],
      [SPECTATOR_PANEL]: [],
    });

    assert.deepEqual(ctx.console.lines.warn, [
      WARNING + PLAYER_LIST,
      WARNING + SPECTATOR_PANEL,
    ]);
  });
});

describe("loading", () => {
  it("does not load twice into one scope", () => {
    const { ctx } = load();
    const label = ctx.model.aiPersonalityLabel;
    const tooltip = ctx.model.playerToolTip;

    loadScene(ctx, "live_game_players");

    assert.equal(ctx.model.aiPersonalityLabel, label);
    assert.equal(ctx.model.playerToolTip, tooltip);
    assert.deepEqual(ctx.console.lines.warn, []);
  });

  it("logs the error when the scene has no model", () => {
    const ctx = createContext({ $: fakeJquery(stockMarkup()) });

    loadScene(ctx, "live_game_players");

    assert.equal(ctx.console.lines.error.length, 2);
    assert.equal(
      ctx.console.lines.error[0],
      "ReferenceError: model is not defined"
    );
    assert.match(
      ctx.console.lines.error[1],
      /^Show AI Personality Names: ReferenceError: model is not defined\n/
    );
  });
});
