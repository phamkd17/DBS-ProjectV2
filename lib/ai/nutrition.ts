/**
 * Nutrition estimate with tool calling (issue #14; AI focus: "the app calls
 * models itself, with tools, and evals").
 *
 * Gemini gets the recipe's ingredients and two tools:
 *  - search_food(query): we call USDA FoodData Central and return real foods
 *    with nutrients per 100 g and USDA's portion weights;
 *  - report_nutrition(...): its final answer, which USDA food each ingredient
 *    is and how many grams the recipe uses.
 * The model never does the math and never invents numbers: the server checks
 * that every food it names came back from a search, then computes the totals
 * from USDA's values. Only the ingredients and steps are sent (no idea notes).
 *
 * Every Gemini round is one AI request toward the per-user limit.
 */
import { ApiError, FunctionCallingConfigMode, ThinkingLevel, type Content, type FunctionDeclaration, type Part } from "@google/genai";
import { z } from "zod";
import { aiCacheGet, aiCacheKey, aiCacheSet } from "./cache";
import { getConfig, ModelError, RateLimitError } from "./pipeline";
import { jsonSchemaFor, type Recipe } from "./schema";
import { NUTRIENTS, searchFood, type Per100g, type UsdaFood } from "./usda";

export const NUTRITION_PROMPT_VERSION = "n7";
const MAX_ROUNDS = 5; // the last round may only report
const MAX_SEARCHES = 40; // per estimate, to protect the USDA limit
const MAX_GRAMS = 10_000; // one ingredient in a home recipe

export type NutritionItem = {
  ingredient: string;
  fdc_id: number;
  food: string;
  grams: number;
  grams_basis: string;
  /** n7+: for an amount written only as a weight, the AI's kitchen measure ("1/2 tsp"). Shown with "≈". */
  volume?: string;
} & Per100g;

export type Nutrition = {
  version: string;
  model: string;
  made_at: string;
  servings: number | null;
  servings_source: "cook" | "suggested";
  /** One serving as a kitchen measure, e.g. "1 cup" (n5+; older estimates don't have it). */
  serving_size?: string;
  /** About what one serving weighs as served, after cooking (n5+). */
  serving_grams?: number | null;
  items: NutritionItem[];
  /** grams (n6+): its weight when it has an amount, only for showing amounts in grams (Units); never counted. */
  skipped: { ingredient: string; reason: string; grams?: number; volume?: string }[];
  total: Per100g;
  /** The ingredients this was made from, to tell when it's out of date. */
  for_ingredients: string;
};

/** Ingredients as text: the same string means the same ingredients. */
export function ingredientsKey(r: Pick<Recipe, "ingredients">) {
  return r.ingredients.map((i) => `${i.amount.trim()}|${i.item.trim()}`.toLowerCase()).join("\n");
}

const SearchArgs = z.object({
  query: z.string().describe('Plain food words, the way USDA names foods, e.g. "milk whole", "sugar granulated", "egg whole raw".'),
});

// n7 (student, Nov 28): "2 g vanilla" had no volume to show beside the grams.
const VOLUME_DESCRIPTION =
  'Only when the recipe gives this amount as a weight (g or kg) and gives no kitchen measure for it: the same amount as a kitchen measure, e.g. "1/2 tsp", "1 1/4 cups", "3" for eggs. Otherwise "".';

const ReportArgs = z.object({
  items: z
    .array(
      z.object({
        ingredient: z.string().describe("The ingredient as written in the recipe."),
        fdc_id: z.number().int().describe("The fdc_id of the USDA food it matches. Must come from a search_food result."),
        grams: z.number().describe("How many grams of it the whole recipe uses."),
        grams_basis: z
          .string()
          .describe('One short line (under 60 characters), just the conversion, e.g. "2 eggs × 50 g (USDA)" or "1 cup ≈ 200 g". No working out.'),
        volume: z.string().describe(VOLUME_DESCRIPTION),
      }),
    )
    .describe("Every ingredient you counted."),
  skipped: z
    .array(
      z.object({
        ingredient: z.string(),
        reason: z.string().describe('2 to 4 words, e.g. "no amount", "removed before serving", "no calories".'),
        grams: z.number().describe("Its weight in grams if it has an amount (only to show the amount in grams; not counted). 0 if it has no amount."),
        volume: z.string().describe(VOLUME_DESCRIPTION),
      }),
    )
    .describe("Every ingredient you didn't count, and why."),
  servings: z.number().int().describe("How many servings the recipe makes."),
  servings_source: z.enum(["cook", "suggested"]).describe('"cook" if the recipe says it; otherwise "suggested".'),
  serving_size: z.string().describe('One serving as a kitchen measure, without grams, under 30 characters, e.g. "1 cup", "1 slice (1/8 of the flan)", "3/4 cup".'),
  dish_grams: z
    .number()
    .describe("About what the whole finished dish would weigh on a kitchen scale, in grams (a soup includes its broth). The app divides it by servings."),
});
type ReportArgs = z.infer<typeof ReportArgs>;

const TOOLS: FunctionDeclaration[] = [
  {
    name: "search_food",
    description:
      "Search the USDA FoodData Central database. Returns up to 5 generic foods, each with an fdc_id, nutrients per 100 g, and USDA portion weights.",
    parametersJsonSchema: jsonSchemaFor(SearchArgs),
  },
  {
    name: "report_nutrition",
    description: "Give your final answer: the USDA food and grams for each ingredient. The app computes the totals.",
    parametersJsonSchema: jsonSchemaFor(ReportArgs),
  },
];

// Draft prompt: for the student to review.
export const NUTRITION_SYSTEM = `You estimate the nutrition of a home recipe with the USDA FoodData Central database.

Tools:
- search_food(query): returns USDA foods with an fdc_id, nutrients per 100 g, and portion weights.
- report_nutrition(...): your final answer. The app does all the math; never compute totals.

Rules:
1. In your first turn, search for every ingredient that has an amount, all at once (one search_food call per ingredient). Use plain USDA-style words ("milk whole", "sugar granulated", "egg whole raw", "milk sweetened condensed").
   Search again only for an ingredient whose results don't fit, with simpler words. A result fits if it's the same kind of food; it doesn't need to be exact.
   As soon as every ingredient has a fitting result, call report_nutrition.
2. Pick the closest generic match. Only report an fdc_id that a search returned. Never make one up.
3. Convert each amount to grams for the whole recipe. Use a USDA portion weight when one fits ("1 egg = 50 g"); otherwise use a standard kitchen conversion. Say how in grams_basis.
4. Don't invent amounts. Skip an ingredient, with a short reason, when it has no amount ("salt to taste"), is removed before eating (bay leaf, bones, a marinade you throw away), or has no calories (water, ice).
   Each skipped entry also has grams: the weight of its amount, only so the page can show it in grams (it is still not counted). No amount: grams 0.
5. servings: use the recipe's own number if it gives one (servings_source "cook"). Otherwise suggest a reasonable number (servings_source "suggested").
   serving_size: one serving as a kitchen measure, without grams ("1 cup", "1 slice").
   dish_grams: what the WHOLE finished dish would weigh on a kitchen scale (a soup includes its broth). The app divides it by servings. This doesn't change items or skipped.
   volume: for EVERY amount written as a weight (g or kg) that has no kitchen measure in the recipe, the same amount in cups, tbsp, or tsp, large or small ("2 g vanilla extract" → "1/2 tsp", "250 g flour" → "2 cups"). If the recipe already gives a measure, or the amount isn't a weight, "".
6. Every ingredient goes in items or skipped, exactly once.
7. Work things out before you report. In the report, grams is your final number, grams_basis is one short line that gives that same number, and a skip reason is 2 to 4 words. People read these on a phone.`;

export function nutritionUser(r: Pick<Recipe, "ingredients" | "steps">) {
  const ings = r.ingredients
    .map((i) => `- ${[i.amount, i.item].filter(Boolean).join(" ")}${i.note ? ` (${i.note})` : ""}`)
    .join("\n");
  const steps = r.steps.map((s, n) => `${n + 1}. ${s.text}`).join("\n");
  // No title: the ingredients and steps are enough, and it keeps the dev cache stable.
  return `Ingredients:\n${ings}\n\nInstructions (for servings and what's removed):\n${steps}`.slice(0, 20_000);
}

/** What happened during one estimate, for the eval and the logs. */
export type NutritionTrace = {
  rounds: number;
  geminiCalls: number;
  searches: string[];
  /** fdc_ids the model reported that no search returned (dropped). */
  ungrounded: number[];
  /** Items dropped for impossible grams. */
  badGrams: string[];
  report: ReportArgs | null;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const round1 = (n: number) => Math.round(n * 10) / 10;

async function callModel(contents: Content[], onlyReport: boolean, beforeCall?: () => Promise<void>) {
  const { ai } = getConfig();
  // A "lite" model for this job (Nov 28): on the eval it scored the same as
  // gemini-3.5-flash (34/34) in ~3 s instead of 2–5 minutes, and it was
  // answering while 3.5-flash returned 503 "high demand". NUTRITION_MODEL overrides.
  const model = process.env.NUTRITION_MODEL || "gemini-3.5-flash-lite";
  // Matching foods and converting amounts doesn't need deep thinking, and the
  // default level made one estimate take 2–4 minutes. NUTRITION_THINKING overrides.
  const level = (process.env.NUTRITION_THINKING ?? "LOW").toUpperCase();
  const thinkingLevel = level in ThinkingLevel ? (level as ThinkingLevel) : ThinkingLevel.LOW;
  const config = {
    systemInstruction: NUTRITION_SYSTEM,
    temperature: 0.2,
    maxOutputTokens: 8192,
    tools: [{ functionDeclarations: TOOLS }],
    // ANY: every turn is a tool call. The last round may only report.
    toolConfig: {
      functionCallingConfig: {
        mode: FunctionCallingConfigMode.ANY,
        ...(onlyReport ? { allowedFunctionNames: ["report_nutrition"] } : {}),
      },
    },
    ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
  };
  // Dev-only cache, keyed by the whole conversation so far (USDA answers included).
  const key = aiCacheKey(["nutrition", model, thinkingLevel ?? null, NUTRITION_SYSTEM, TOOLS, onlyReport, contents]);
  const cached = (await aiCacheGet(key)) as Content | undefined;
  if (cached?.parts) {
    console.log(`[ai] cache hit (${key.slice(0, 8)}): no Gemini call`);
    return { content: cached, real: false, model };
  }
  console.log(`[ai] calling Gemini with tools (${model})`);
  const delays = [2000, 8000];
  for (let attempt = 0; ; attempt++) {
    await beforeCall?.(); // each real call counts toward the per-user limit
    try {
      const res = await ai.models.generateContent({ model, contents, config });
      const content = res.candidates?.[0]?.content;
      if (!content?.parts?.length) throw new ModelError("The model returned an empty response.");
      await aiCacheSet(key, content);
      return { content, real: true, model };
    } catch (err) {
      const status = err instanceof ApiError ? err.status : undefined;
      if ((status === 429 || (status !== undefined && status >= 500)) && attempt < delays.length) {
        await sleep(delays[attempt]);
        continue;
      }
      if (status === 429) throw new RateLimitError();
      if (err instanceof ModelError) throw err;
      throw new ModelError(
        `The nutrition helper is unavailable${status ? ` (${status})` : ""}.`,
        err instanceof Error ? err.message.slice(0, 500) : String(err),
      );
    }
  }
}

/** Run the tool loop. Throws ModelError / RateLimitError / UsdaError / AiLimitError. */
export async function estimateNutrition(
  recipe: Pick<Recipe, "title" | "ingredients" | "steps">,
  beforeCall?: () => Promise<void>,
): Promise<{ nutrition: Nutrition; trace: NutritionTrace }> {
  if (recipe.ingredients.length === 0) throw new ModelError("There are no ingredients to count yet.");
  if (recipe.ingredients.length > 60) throw new ModelError("That's too many ingredients to count at once.");

  const seen = new Map<number, UsdaFood>();
  const trace: NutritionTrace = { rounds: 0, geminiCalls: 0, searches: [], ungrounded: [], badGrams: [], report: null };
  const contents: Content[] = [{ role: "user", parts: [{ text: nutritionUser(recipe) }] }];
  let model = "";

  for (let round = 0; round < MAX_ROUNDS && !trace.report; round++) {
    trace.rounds++;
    const res = await callModel(contents, round === MAX_ROUNDS - 1, beforeCall);
    model = res.model;
    if (res.real) trace.geminiCalls++;
    // Send back the model's turn as is (it carries Gemini's thought signatures).
    contents.push({ role: "model", parts: res.content.parts });

    const calls = (res.content.parts ?? []).flatMap((p) => (p.functionCall ? [p.functionCall] : []));
    if (calls.length === 0) throw new ModelError("The model didn't use its tools.");
    const replies: Part[] = [];
    for (const call of calls) {
      if (call.name === "report_nutrition") {
        const parsed = ReportArgs.safeParse(call.args);
        if (parsed.success) {
          trace.report = parsed.data;
          break;
        }
        replies.push({
          functionResponse: { id: call.id, name: call.name, response: { error: "Invalid report: " + parsed.error.issues[0]?.message } },
        });
      } else if (call.name === "search_food") {
        const q = SearchArgs.safeParse(call.args);
        if (!q.success || trace.searches.length >= MAX_SEARCHES) {
          replies.push({
            functionResponse: { id: call.id, name: call.name, response: { error: q.success ? "No more searches. Report now." : "Missing query." } },
          });
          continue;
        }
        trace.searches.push(q.data.query);
        const foods = await searchFood(q.data.query); // UsdaError ends the estimate
        for (const f of foods) seen.set(f.fdc_id, f);
        replies.push({
          functionResponse: {
            id: call.id,
            name: call.name,
            response: foods.length ? { foods } : { foods: [], note: "No match. Try simpler words." },
          },
        });
      } else {
        replies.push({ functionResponse: { id: call.id, name: call.name, response: { error: "Unknown tool." } } });
      }
    }
    if (!trace.report) contents.push({ role: "user", parts: replies });
  }
  const report = trace.report;
  if (!report) throw new ModelError("The nutrition helper didn't finish.");

  // Check the model's answer against what USDA actually returned, then do the math here.
  const items: NutritionItem[] = [];
  // A skipped ingredient's weight is only for showing amounts in grams (Units, n6); never counted.
  const weight = (g: number) => (g > 0 && g <= MAX_GRAMS ? { grams: Math.round(g) } : {});
  // A kitchen measure: a number first, a unit word or two, short. Anything else is dropped.
  // Only for an amount written in grams ("2 g vanilla extract"): the model also offers
  // measures for "1/2 gallon" or "1 can (14 oz)", which already are one. The app decides.
  const measure = (v: string | undefined, ingredient = "") => {
    if (!/^\D*[\d.\/\s-]+\s*(g|grams?|kg)\b/i.test(ingredient.trim())) return {};
    const t = (v ?? "").trim();
    return t && t.length <= 24 && /^(about\s+)?[\d½¼¾⅓⅔⅛][\d½¼¾⅓⅔⅛/.\s-]*([a-z]+\.?)?(\s[a-z]+\.?)?$/i.test(t) ? { volume: t } : {};
  };
  const skipped: Nutrition["skipped"] = report.skipped.map((s) => ({ ingredient: s.ingredient, reason: s.reason, ...weight(s.grams), ...measure(s.volume, s.ingredient) }));
  for (const it of report.items) {
    const food = seen.get(it.fdc_id);
    if (!food) {
      trace.ungrounded.push(it.fdc_id);
      skipped.push({ ingredient: it.ingredient, reason: "couldn't match it in USDA", ...weight(it.grams), ...measure(it.volume, it.ingredient) });
      continue;
    }
    if (!(it.grams > 0 && it.grams <= MAX_GRAMS)) {
      trace.badGrams.push(`${it.ingredient}: ${it.grams} g`);
      skipped.push({ ingredient: it.ingredient, reason: "couldn't work out the amount" });
      continue;
    }
    // Water, ice: nothing to count (the model sometimes counts it). Keep its weight for Units.
    const p = food.per_100g;
    if (p.kcal < 1 && p.protein_g < 0.5 && p.fat_g < 0.5 && p.carbs_g < 0.5 && p.sodium_mg < 10) {
      skipped.push({ ingredient: it.ingredient, reason: "no calories", ...weight(it.grams), ...measure(it.volume, it.ingredient) });
      continue;
    }
    const scaled = Object.fromEntries(NUTRIENTS.map((k) => [k, (food.per_100g[k] * it.grams) / 100])) as Per100g;
    items.push({ ingredient: it.ingredient, fdc_id: food.fdc_id, food: food.description, grams: Math.round(it.grams), grams_basis: it.grams_basis, ...measure(it.volume, it.ingredient), ...scaled });
  }
  const total = Object.fromEntries(NUTRIENTS.map((k) => [k, round1(items.reduce((s, i) => s + i[k], 0))])) as Per100g;
  for (const i of items) for (const k of NUTRIENTS) i[k] = round1(i[k]);

  return {
    nutrition: {
      version: NUTRITION_PROMPT_VERSION,
      model,
      made_at: new Date().toISOString(),
      servings: report.servings >= 1 && report.servings <= 200 ? report.servings : null,
      servings_source: report.servings_source,
      serving_size: report.serving_size.trim().slice(0, 40),
      // The app does the math: the dish's weight ÷ servings.
      serving_grams:
        report.dish_grams > 0 && report.dish_grams <= 50_000 && report.servings >= 1
          ? Math.round(report.dish_grams / report.servings)
          : null,
      items,
      skipped,
      total,
      for_ingredients: ingredientsKey(recipe),
    },
    trace,
  };
}
