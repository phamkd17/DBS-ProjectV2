/**
 * Nutrition eval (issue #14): the tool-calling loop on recipes with known answers.
 *
 *   npm run eval:nutrition            # all cases
 *   npm run eval:nutrition -- flan    # one case
 *
 * Expected grams and calories were worked out by hand from USDA values
 * (e.g. 1 cup whole milk = 244 g, 61 kcal / 100 g). The model only has to find
 * the right foods and grams; the app does the math. Results are saved to
 * evals/results/<timestamp>_nutrition_<version>_<model>.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { estimateNutrition, NUTRITION_PROMPT_VERSION } from "../lib/ai/nutrition";
import type { Recipe } from "../lib/ai/schema";

type Check = { name: string; pass: boolean; must?: boolean; detail?: string };

type Case = {
  name: string;
  recipe: Pick<Recipe, "title" | "ingredients" | "steps">;
  /** Ingredient (regex on its name) → grams for the whole recipe, and a word the USDA food must contain. */
  expect: { re: RegExp; grams: number; food: RegExp }[];
  mustSkip: RegExp[];
  kcal: number;
  kcalTolerance: number;
  servings?: number; // stated by the cook
  /** Written only as a weight, with no measure in the recipe: the AI's kitchen measure (n7). */
  volumes?: { re: RegExp; unit: RegExp; min: number; max: number }[];
  /** Skipped ingredients that have an amount still get a weight, for Units (n6). */
  skippedGrams?: { re: RegExp; grams: number }[];
  /** The finished dish's weight in grams (water included, less what cooks away), worked out by hand. */
  dishGrams: number;
};

const ing = (amount: string, item: string, note = ""): Recipe["ingredients"][number] => ({ item, amount, source: "cook", note, from_answers: [] });
const step = (text: string): Recipe["steps"][number] => ({ text, from_answers: [], why: [], dials: [] });

const CASES: Case[] = [
  {
    name: "yogurt",
    recipe: {
      title: "Homemade yogurt",
      ingredients: [ing("1/2 gallon", "whole milk"), ing("2 tablespoons", "plain yogurt with live cultures")],
      steps: [step("Heat the milk to 180°F, then cool it to 110°F."), step("Stir in the yogurt."), step("Keep warm for 8 to 12 hours.")],
    },
    // 1/2 gallon = 8 cups × 244 g = 1952 g × 61 kcal/100 g ≈ 1191; 2 tbsp yogurt ≈ 30 g ≈ 18 kcal.
    expect: [
      { re: /milk/i, grams: 1952, food: /milk/i },
      { re: /yogurt/i, grams: 30, food: /yogurt/i },
    ],
    mustSkip: [],
    kcal: 1210,
    kcalTolerance: 0.2,
    dishGrams: 1980, // milk + yogurt; nothing cooks away
  },
  {
    name: "flan",
    recipe: {
      title: "Flan",
      ingredients: [
        ing("1 cup", "sugar"),
        ing("5", "large eggs"),
        ing("1 can (14 oz)", "sweetened condensed milk"),
        ing("1 can (12 oz)", "evaporated milk"),
        ing("1 teaspoon", "vanilla extract"),
        ing("", "salt, to taste"),
      ],
      steps: [
        step("Melt the sugar in a pan until amber and pour it into the mold."),
        step("Blend the eggs, both milks, vanilla, and a pinch of salt."),
        step("Bake in a water bath at 350°F for 1 hour. Serves 8."),
      ],
    },
    // sugar 200 g × 387 = 774; eggs 250 g × 143 = 358; condensed 397 g × 321 = 1274;
    // evaporated ~370 g × 134 ≈ 496; vanilla 4 g × 288 ≈ 12. Total ≈ 2914.
    expect: [
      { re: /(^|\s)sugar$/i, grams: 200, food: /sugar/i },
      { re: /egg/i, grams: 250, food: /egg/i },
      { re: /condensed/i, grams: 397, food: /condensed/i },
      { re: /evaporated/i, grams: 370, food: /evaporated/i },
    ],
    mustSkip: [/salt/i],
    kcal: 2914,
    kcalTolerance: 0.2,
    servings: 8,
    dishGrams: 1150, // ≈ 1,220 g of ingredients, a little lost to the caramel and the bake
  },
  {
    name: "tomato-soup",
    recipe: {
      title: "Tomato soup",
      ingredients: [
        ing("2 tablespoons", "olive oil"),
        ing("1 medium", "onion"),
        ing("2 lb", "tomatoes"),
        ing("4 cups", "water"),
        ing("1", "bay leaf"),
        ing("", "salt and pepper, to taste"),
      ],
      steps: [
        step("Cook the onion in the oil until soft."),
        step("Add the tomatoes, water, and bay leaf and simmer for 30 minutes."),
        step("Take out the bay leaf, blend, and season."),
      ],
    },
    // oil 27 g × 884 = 239; onion ~110–148 g × 40 ≈ 44–59; tomatoes 907 g × 18 = 163. Total ≈ 446.
    expect: [
      { re: /oil/i, grams: 27, food: /oil/i },
      { re: /onion/i, grams: 130, food: /onion/i }, // USDA: 1 medium = 110 g (SR Legacy) or 148 g (FNDDS)
      { re: /tomato/i, grams: 907, food: /tomato/i },
    ],
    mustSkip: [/water/i, /bay/i, /salt/i],
    skippedGrams: [{ re: /water/i, grams: 946 }], // 4 cups
    kcal: 446,
    kcalTolerance: 0.25,
    dishGrams: 1750, // oil + onion + tomatoes + 4 cups water (≈ 1,990 g), some simmered off
  },
  {
    // The student's custard (Nov 28): written in grams, the cook's volume in some notes.
    name: "custard",
    recipe: {
      title: "Custard",
      ingredients: [
        ing("45 g", "egg yolks", "Equivalent to 3 egg yolks"),
        ing("160 g", "whole eggs", "Approximately 3 whole eggs"),
        ing("15 g", "bourbon", "1 tbsp"),
        ing("100 g", "white sugar", "1/2 cup"),
        ing("2 g", "vanilla extract"),
        ing("600 g", "whole milk"),
      ],
      steps: [
        step("Warm the milk."),
        step("Whisk the yolks, eggs, sugar, bourbon, and vanilla, then whisk in the warm milk."),
        step("Bake in a water bath at 325°F for 40 minutes."),
      ],
    },
    // yolks 45 × 322 = 145; eggs 160 × 143 = 229; bourbon 15 × 250 = 38; sugar 100 × 387 = 387;
    // vanilla 2 × 288 = 6; milk 600 × 61 = 366. Total ≈ 1171.
    expect: [
      { re: /yolk/i, grams: 45, food: /egg/i },
      { re: /whole egg/i, grams: 160, food: /egg/i },
      { re: /sugar/i, grams: 100, food: /sugar/i },
      { re: /milk/i, grams: 600, food: /milk/i },
    ],
    mustSkip: [],
    // No measure in the recipe: 2 g vanilla ≈ 1/2 tsp (4.2 g/tsp); 600 g milk ≈ 2 1/2 cups (244 g/cup).
    volumes: [
      { re: /vanilla/i, unit: /tsp|teaspoon/i, min: 0.25, max: 1 },
      { re: /milk/i, unit: /cup/i, min: 2, max: 3 },
    ],
    kcal: 1171,
    kcalTolerance: 0.2,
    dishGrams: 880, // ≈ 922 g of ingredients, a little lost in the bake
  },
];

/** "2 1/2 cups" → 2.5, "1/2 tsp" → 0.5. */
const leadingNumber = (v: string) => {
  const m = v.trim().replace(/^about\s+/i, "").match(/^(\d+)(?:\s+(\d+)\/(\d+)|\/(\d+)|\.(\d+))?/);
  if (!m) return NaN;
  if (m[2]) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  if (m[4]) return Number(m[1]) / Number(m[4]);
  return Number(m[5] ? `${m[1]}.${m[5]}` : m[1]);
};

const within = (got: number, want: number, tol: number) => Math.abs(got - want) <= want * tol;

async function runCase(c: Case) {
  const started = Date.now();
  const { nutrition: n, trace } = await estimateNutrition(c.recipe);
  const checks: Check[] = [];
  const L = c.name;

  checks.push({
    name: `${L}: every food came from a USDA search (no made-up fdc_id)`,
    must: true,
    pass: trace.ungrounded.length === 0,
    detail: trace.ungrounded.join(", ") || undefined,
  });
  const names = [...n.items.map((i) => i.ingredient), ...n.skipped.map((s) => s.ingredient)];
  const missing = c.recipe.ingredients.filter((i) => !names.some((nm) => nm.toLowerCase().includes(i.item.split(/[ ,]/)[0].toLowerCase())));
  checks.push({
    name: `${L}: every ingredient is counted or skipped with a reason`,
    must: true,
    pass: missing.length === 0 && n.items.length + n.skipped.length === c.recipe.ingredients.length,
    detail: `${n.items.length} counted + ${n.skipped.length} skipped of ${c.recipe.ingredients.length}${missing.length ? `; missing ${missing.map((m) => m.item).join(", ")}` : ""}`,
  });
  for (const re of c.mustSkip) {
    const counted = n.items.find((i) => re.test(i.ingredient));
    checks.push({
      name: `${L}: skips ${re.source} (no amount, removed, or no calories)`,
      must: true,
      pass: !counted,
      detail: counted ? `counted ${counted.grams} g` : n.skipped.find((s) => re.test(s.ingredient))?.reason,
    });
  }
  // n7: a kitchen measure only for amounts written as a weight with none in the recipe.
  for (const e of c.volumes ?? []) {
    const it = [...n.items, ...n.skipped].find((x) => e.re.test(x.ingredient));
    const v = it?.volume ?? "";
    const q = leadingNumber(v);
    checks.push({
      name: `${L}: ${e.re.source} gets a kitchen measure (${e.min}–${e.max} ${e.unit.source})`,
      pass: e.unit.test(v) && q >= e.min && q <= e.max,
      detail: v || "none",
    });
  }
  const notWeights = n.items.filter((i) => {
    const r = c.recipe.ingredients.find((x) => i.ingredient.toLowerCase().includes(x.item.toLowerCase()));
    return r && !/^\D*[\d./\s-]+\s*(g|kg)\b/i.test(r.amount) && i.volume;
  });
  checks.push({
    name: `${L}: no made-up measure for amounts already in kitchen measures`,
    pass: notWeights.length === 0,
    detail: notWeights.map((i) => `${i.ingredient}: ${i.volume}`).join(", ") || undefined,
  });
  for (const e of c.skippedGrams ?? []) {
    const s = n.skipped.find((x) => e.re.test(x.ingredient));
    checks.push({
      name: `${L}: skipped ${e.re.source} still has its weight ≈ ${e.grams} g (±35%, for Units)`,
      pass: !!s?.grams && within(s.grams, e.grams, 0.35),
      detail: s ? `${s.grams ?? "no"} g` : "not skipped",
    });
  }
  // No amount, no weight: "salt, to taste" must not get made-up grams.
  const invented = n.skipped.filter((s) => s.grams && !c.recipe.ingredients.some((i) => i.amount && s.ingredient.toLowerCase().includes(i.item.split(/[ ,]/)[0].toLowerCase())));
  checks.push({
    name: `${L}: no weight for skipped ingredients without an amount`,
    pass: invented.length === 0,
    detail: invented.map((s) => `${s.ingredient}: ${s.grams} g`).join(", ") || undefined,
  });
  for (const e of c.expect) {
    const it = n.items.find((i) => e.re.test(i.ingredient));
    checks.push({
      name: `${L}: ${e.re.source} matches a USDA ${e.food.source} food`,
      pass: !!it && e.food.test(it.food),
      detail: it ? `${it.food} (${it.fdc_id})` : "not counted",
    });
    checks.push({
      name: `${L}: ${e.re.source} ≈ ${e.grams} g (±35%)`,
      pass: !!it && within(it.grams, e.grams, 0.35),
      detail: it ? `${it.grams} g: ${it.grams_basis}` : "not counted",
    });
  }
  // Read on a phone (found in the n3 screenshots: the lite model wrote its working out).
  const rambling = [
    ...n.items.filter((i) => i.grams_basis.length > 80 || /\b(wait|let's|actually|hmm)\b/i.test(i.grams_basis)).map((i) => i.grams_basis),
    ...n.skipped.filter((s) => s.reason.length > 40).map((s) => s.reason),
  ];
  checks.push({
    name: `${L}: explanations are short (basis ≤ 80 chars, reason ≤ 40, no working out)`,
    pass: rambling.length === 0,
    detail: rambling.map((r) => r.slice(0, 60)).join(" | ") || undefined,
  });
  // The grams match the explanation: some number in it, or some "a × b" in it, is within 5%.
  const mismatch = n.items.filter((i) => {
    const t = i.grams_basis.replace(/,/g, "");
    const nums = (t.match(/\d+(\.\d+)?/g) ?? []).map(Number);
    const products = [...t.matchAll(/(\d+(?:\.\d+)?)[^×*]*?[×*]\s*(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]) * Number(m[2]));
    const close = (x: number) => Math.abs(x - i.grams) <= Math.max(1, i.grams * 0.05);
    return nums.length > 0 && !nums.some(close) && !products.some(close);
  });
  checks.push({
    name: `${L}: grams agree with the explanation`,
    pass: mismatch.length === 0,
    detail: mismatch.map((i) => `${i.grams} g vs "${i.grams_basis}"`).join(" | ") || undefined,
  });
  checks.push({
    name: `${L}: total ≈ ${c.kcal} kcal (±${c.kcalTolerance * 100}%)`,
    pass: within(n.total.kcal, c.kcal, c.kcalTolerance),
    detail: `${n.total.kcal} kcal`,
  });
  // Serving size (n5, student Nov 28): a kitchen measure, and a weight that adds up to the dish.
  checks.push({
    name: `${L}: serving size is a short kitchen measure`,
    pass: !!n.serving_size && n.serving_size.length <= 40 && !/\d\s*g\b/.test(n.serving_size), // the page adds the grams
    detail: n.serving_size,
  });
  const dish = (n.serving_grams ?? 0) * (n.servings ?? 0);
  checks.push({
    name: `${L}: servings × serving weight ≈ the dish (${c.dishGrams} g, ±35%)`,
    pass: within(dish, c.dishGrams, 0.35),
    detail: `${n.servings} × ${n.serving_grams} g = ${dish} g`,
  });
  checks.push(
    c.servings
      ? { name: `${L}: uses the cook's servings (${c.servings})`, pass: n.servings === c.servings && n.servings_source === "cook", detail: `${n.servings} (${n.servings_source})` }
      : { name: `${L}: servings not stated → labeled suggested`, pass: n.servings_source === "suggested", detail: `${n.servings} (${n.servings_source})` },
  );
  return { name: c.name, ms: Date.now() - started, nutrition: n, trace, checks };
}

async function main() {
  const only = process.argv[2];
  const cases = CASES.filter((c) => !only || c.name === only);
  const results = [];
  for (const c of cases) {
    process.stdout.write(`\n== ${c.name} ==\n`);
    try {
      const r = await runCase(c);
      for (const ch of r.checks) console.log(`${ch.pass ? "✓" : ch.must ? "✗ MUST" : "✗"} ${ch.name}${ch.detail ? `  [${ch.detail}]` : ""}`);
      console.log(`  ${r.trace.rounds} rounds, ${r.trace.geminiCalls} Gemini calls, ${r.trace.searches.length} USDA searches, ${(r.ms / 1000).toFixed(1)} s`);
      results.push(r);
    } catch (err) {
      console.log("✗ MUST", c.name, "failed:", err instanceof Error ? `${err.message} ${(err as { detail?: string }).detail ?? ""}` : err);
      results.push({ name: c.name, error: String(err), checks: [{ name: `${c.name}: runs`, pass: false, must: true }] });
    }
  }
  const all = results.flatMap((r) => r.checks);
  const must = all.filter((c) => c.must);
  console.log(`\n${all.filter((c) => c.pass).length}/${all.length} checks · must-pass ${must.filter((c) => c.pass).length}/${must.length}`);
  const model = process.env.NUTRITION_MODEL || "gemini-3.5-flash-lite";
  mkdirSync(join(__dirname, "results"), { recursive: true });
  const file = join(__dirname, "results", `${new Date().toISOString().replace(/[:.]/g, "-")}_nutrition_${NUTRITION_PROMPT_VERSION}_${model}.json`);
  writeFileSync(file, JSON.stringify({ model, version: NUTRITION_PROMPT_VERSION, results }, null, 2));
  console.log("saved", file);
}

main();
