/**
 * Grams for each ingredient, for the Volume · Grams · Both switch (student, Nov 28).
 * They come from the nutrition estimate (the AI's USDA-based weight for each
 * ingredient), so there are grams only when there's an estimate made from these
 * same ingredients. Server only (it uses ingredientsKey from the AI module).
 */
import { ingredientsKey, type Nutrition } from "./ai/nutrition";
import type { Recipe } from "./ai/schema";

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9/½⅓⅔¼¾⅛]+/g, " ")
    .trim();

const lineKey = (i: { amount: string; item: string }) => `${i.amount.trim()}|${i.item.trim()}`.toLowerCase();

/**
 * One entry per recipe ingredient (same order): grams for the whole recipe, or null.
 * After an edit the estimate is out of date, but the ingredients you didn't change keep
 * their grams (student, Nov 28: the switch disappeared while editing). Changed ones show
 * as written until the next estimate.
 */
export type Weight = { grams: number; volume?: string };

export function ingredientGrams(recipe: Pick<Recipe, "ingredients">, nutrition: Nutrition | null | undefined): (Weight | null)[] | null {
  if (!nutrition) return null;
  if (nutrition.for_ingredients === ingredientsKey(recipe)) return matchGrams(recipe.ingredients, nutrition);
  // Out of date: work out the grams for the ingredients the estimate was made from…
  const old = nutrition.for_ingredients
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      const [amount, ...rest] = l.split("|");
      return { amount, item: rest.join("|") };
    });
  const oldGrams = matchGrams(old, nutrition);
  if (!oldGrams) return null;
  // …then carry them over to the ingredients that are exactly the same now.
  const taken = new Set<number>();
  const out = recipe.ingredients.map((ing) => {
    const j = old.findIndex((o, k) => !taken.has(k) && lineKey(o) === lineKey(ing));
    if (j < 0) return null;
    taken.add(j);
    return oldGrams[j];
  });
  return out.some((g) => g !== null) ? out : null;
}

function matchGrams(ingredients: { amount: string; item: string }[], nutrition: Nutrition): (Weight | null)[] | null {
  const recipe = { ingredients };
  const out: (Weight | null)[] = recipe.ingredients.map(() => null);
  // Counted ingredients, then skipped ones that have a weight (vanilla, water: n6+).
  const weighed = [...nutrition.items, ...nutrition.skipped.filter((s): s is typeof s & { grams: number } => !!s.grams)];
  const used = new Set<number>();
  // The estimate names each ingredient "as written" ("1/2 gallon whole milk"). Exact
  // matches first, then the closest one containing the ingredient's name.
  const passes: ((it: string, line: string, name: string) => boolean)[] = [
    (it, line) => it === line,
    (it, _line, name) => !!name && it.includes(name),
    (it, _line, name) => !!it && name.includes(it),
  ];
  for (const test of passes) {
    recipe.ingredients.forEach((ing, i) => {
      if (out[i] !== null || !ing.amount.trim()) return;
      const line = norm(`${ing.amount} ${ing.item}`);
      const name = norm(ing.item);
      let best = -1;
      weighed.forEach((item, j) => {
        if (used.has(j) || !test(norm(item.ingredient), line, name)) return;
        if (best < 0 || Math.abs(item.ingredient.length - line.length) < Math.abs(weighed[best].ingredient.length - line.length)) best = j;
      });
      if (best >= 0) {
        used.add(best);
        const { grams, volume } = weighed[best];
        out[i] = volume ? { grams, volume } : { grams };
      }
    });
  }
  return out.some((g) => g !== null) ? out : null;
}
