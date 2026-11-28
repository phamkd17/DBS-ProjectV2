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

/** One entry per recipe ingredient (same order): grams for the whole recipe, or null. */
export function ingredientGrams(recipe: Pick<Recipe, "ingredients">, nutrition: Nutrition | null | undefined): (number | null)[] | null {
  if (!nutrition || nutrition.for_ingredients !== ingredientsKey(recipe)) return null; // none, or out of date
  const out: (number | null)[] = recipe.ingredients.map(() => null);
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
      nutrition.items.forEach((item, j) => {
        if (used.has(j) || !test(norm(item.ingredient), line, name)) return;
        if (best < 0 || Math.abs(item.ingredient.length - line.length) < Math.abs(nutrition.items[best].ingredient.length - line.length)) best = j;
      });
      if (best >= 0) {
        used.add(best);
        out[i] = nutrition.items[best].grams;
      }
    });
  }
  return out.some((g) => g !== null) ? out : null;
}
