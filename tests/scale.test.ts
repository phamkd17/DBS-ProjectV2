/**
 * What each ingredient amount shows for Volume · Grams · Both, and when scaled.
 * Run: npm test. Covers every way a recipe carries its measures (student, Nov 28:
 * "I tend to have both volume and grams in some of my recipes").
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { scaleAmount, showAmount, splitDual, volumeFromNote, type Units } from "../lib/scale";

const show = (amount: string, units: Units, extra: { note?: string; item?: string; grams?: number; factor?: number; aiVolume?: string } = {}) => {
  const r = showAmount({ amount, units, factor: extra.factor ?? 1, grams: extra.grams, note: extra.note, item: extra.item, aiVolume: extra.aiVolume, weighed: true });
  return r.paren ? `${r.main} (${r.paren})` : r.main;
};

test("both in the amount, grams first: the cook's own numbers win over the estimate", () => {
  for (const amount of ["15 g (1 tbsp)", "1 tbsp (15 g)", "15 g / 1 tbsp", "1 tbsp / 15 g", "15 g or 1 tbsp"]) {
    assert.equal(show(amount, "both", { grams: 14 }), "15 g (1 tbsp)", amount);
    assert.equal(show(amount, "grams", { grams: 14 }), "15 g", amount);
    assert.equal(show(amount, "volume", { grams: 14 }), "1 tbsp", amount);
  }
  assert.equal(show("15g (1 tbsp)", "volume"), "1 tbsp"); // "15g" stays as the cook typed it
  assert.equal(show("1/2 cup (100 g)", "both"), "100 g (1/2 cup)");
  assert.equal(show("½ cup (100 g)", "volume"), "1/2 cup");
  assert.equal(show("3 (45 g)", "both"), "45 g (3)"); // a count, e.g. egg yolks
  assert.equal(show("2 1/2 cups (600 g)", "both", { factor: 2 }), "1200 g (5 cups)");
});

test("grams in the amount, the volume in the note", () => {
  assert.equal(show("15 g", "both", { note: "1 tbsp", item: "Bourbon" }), "15 g (1 tbsp)");
  assert.equal(show("15 g", "volume", { note: "1 tbsp", item: "Bourbon" }), "1 tbsp");
  assert.equal(show("15 g", "grams", { note: "1 tbsp", item: "Bourbon" }), "15 g");
  assert.equal(show("45 g", "both", { note: "Equivalent to 3 egg yolks", item: "Egg yolks" }), "45 g (3)");
  assert.equal(show("100 g", "both", { note: "1/2 cup", item: "Sugar", factor: 2 }), "200 g (1 cup)");
  assert.equal(show("2 g", "both", { item: "Vanilla extract" }), "2 g"); // no volume anywhere
  assert.equal(show("50 g", "both", { note: "Let it come to room temperature", item: "Butter" }), "50 g");
});

test("grams only: the AI's measure, marked ≈; the cook's own volume always wins", () => {
  assert.equal(show("2 g", "both", { item: "Vanilla extract", aiVolume: "1/2 tsp" }), "2 g (≈ 1/2 tsp)");
  assert.equal(show("2 g", "volume", { item: "Vanilla extract", aiVolume: "1/2 tsp" }), "≈ 1/2 tsp");
  assert.equal(show("2 g", "grams", { item: "Vanilla extract", aiVolume: "1/2 tsp" }), "2 g");
  assert.equal(show("2 g", "both", { aiVolume: "1/2 tsp", factor: 2 }), "4 g (≈ 1 tsp)");
  assert.equal(show("15 g", "both", { note: "1 tbsp", item: "Bourbon", aiVolume: "3 tsp" }), "15 g (1 tbsp)");
  assert.equal(show("15 g (1 tbsp)", "both", { aiVolume: "3 tsp" }), "15 g (1 tbsp)");
});

test("a volume in the amount, grams from the estimate", () => {
  assert.equal(show("1/2 gallon", "both", { grams: 1816 }), "1,816 g (1/2 gallon)");
  assert.equal(show("1/2 gallon", "grams", { grams: 1816 }), "1,816 g");
  assert.equal(show("1/2 gallon", "volume", { grams: 1816 }), "1/2 gallon");
  assert.equal(show("1/3 cup", "both", { grams: 67, factor: 2 }), "134 g (2/3 cup)");
  assert.equal(show("5.3 to 6 oz", "both", { grams: 170 }), "170 g"); // a weight already: no volume
  assert.equal(show("1 can (14 oz)", "both", { grams: 397 }), "397 g (1 can (14 oz))"); // a can size, not a dual amount
  assert.equal(show("to taste", "both"), "to taste");
});

test("without an estimate, amounts show as written", () => {
  const r = showAmount({ amount: "15 g (1 tbsp)", units: "grams", factor: 1, weighed: false });
  assert.equal(r.main, "15 g (1 tbsp)");
});

test("a note that's only the measure is hidden while the measure shows beside the amount", () => {
  const hide = (units: Units, note: string, item: string) => showAmount({ amount: "15 g", note, item, units, factor: 1, weighed: true }).hideNote ?? false;
  assert.equal(hide("both", "1 tbsp", "Bourbon"), true);
  assert.equal(hide("volume", "1 tbsp", "Bourbon"), true);
  assert.equal(hide("grams", "1 tbsp", "Bourbon"), false);
  assert.equal(hide("both", "1/2 cup, packed", "Brown sugar"), false); // "packed" would be lost
  assert.equal(volumeFromNote("2 large eggs", "Eggs")?.whole, false); // "large" would be lost
});

test("splitDual leaves single measures alone", () => {
  for (const a of ["15 g", "1 tbsp", "1 can (14 oz)", "2 (9-inch) pie crusts", "1 cup (packed)"]) assert.equal(splitDual(a), null, a);
});

test("scaling", () => {
  assert.equal(scaleAmount("1/3 cup", 0.5), "2 2/3 tbsp");
  assert.equal(scaleAmount("1 can (14 oz)", 2), "2 cans (28 oz)");
});
