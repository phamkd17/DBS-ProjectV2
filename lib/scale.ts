/**
 * Scale an ingredient amount for more or fewer servings (student, Nov 28:
 * "adjust servings based on the original recipe"). Display only: the saved
 * recipe never changes.
 *
 *   scaleAmount("1/3 cup", 0.5)        → "2 2/3 tbsp"
 *   scaleAmount("1 can (14 oz)", 2)    → "2 cans (28 oz)"
 *   scaleAmount("1 1/2 cups", 2)       → "3 cups"
 *   scaleAmount("to taste", 2)         → "to taste" (no number: unchanged)
 */

const UNICODE: Record<string, string> = { "½": " 1/2", "⅓": " 1/3", "⅔": " 2/3", "¼": " 1/4", "¾": " 3/4", "⅛": " 1/8", "⅜": " 3/8", "⅝": " 5/8", "⅞": " 7/8" };
const QTY = String.raw`\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?`;
const LEADING = new RegExp(String.raw`^(about\s+|~\s*)?(${QTY})(?:(\s*(?:-|–|to)\s*)(${QTY}))?`, "i");
// A weight or volume in parentheses, e.g. "(14 oz)"; not sizes like "(9-inch)".
const PAREN = new RegExp(String.raw`\((\s*)(${QTY})(\s*)(oz|ounces?|g|grams?|kg|ml|l|lb|lbs|pounds?|fl\.?\s*oz|cups?)\b`, "gi");

function parse(q: string): number {
  const t = q.trim();
  const mixed = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = t.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[2]) ? Number(frac[1]) / Number(frac[2]) : NaN;
  return Number(t);
}

const NICE: [number, string][] = [
  [0, ""], [1 / 8, "1/8"], [1 / 4, "1/4"], [1 / 3, "1/3"], [3 / 8, "3/8"], [1 / 2, "1/2"],
  [5 / 8, "5/8"], [2 / 3, "2/3"], [3 / 4, "3/4"], [7 / 8, "7/8"], [1, ""],
];

/** A kitchen-friendly number: fractions under 10, whole numbers (or .5) above. */
export function formatQty(n: number, metric = false): string {
  if (!isFinite(n) || n <= 0) return "0";
  if (metric || n >= 10) return String(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);
  const whole = Math.floor(n);
  let best = NICE[0];
  for (const c of NICE) if (Math.abs(n - whole - c[0]) < Math.abs(n - whole - best[0])) best = c;
  const w = best[0] === 1 ? whole + 1 : whole;
  const f = best[0] === 1 ? "" : best[1];
  if (w === 0 && !f) return "1/8"; // never round a real amount down to nothing
  return [w || "", f].filter(Boolean).join(" ");
}

const PLURALS: [RegExp, string, string][] = [
  ["cup", "cups"], ["can", "cans"], ["clove", "cloves"], ["pound", "pounds"], ["ounce", "ounces"],
  ["tablespoon", "tablespoons"], ["teaspoon", "teaspoons"], ["gallon", "gallons"], ["quart", "quarts"],
  ["pint", "pints"], ["stick", "sticks"], ["slice", "slices"], ["package", "packages"], ["bunch", "bunches"],
  ["block", "blocks"], ["jar", "jars"], ["head", "heads"], ["sprig", "sprigs"], ["pinch", "pinches"],
].map(([one, many]) => [new RegExp(String.raw`^(\s+)(${one}|${many})\b`, "i"), one, many]);

/** "cup" ↔ "cups" to match the new number. */
function agree(rest: string, n: number): string {
  for (const [re, one, many] of PLURALS) {
    const m = rest.match(re);
    if (m) return rest.replace(re, `$1${n > 1 ? many : one}`);
  }
  return rest;
}

/** Small amounts read better in smaller spoons: 1/6 cup → 2 2/3 tbsp, 1/2 tbsp → 1 1/2 tsp. */
function smallerUnit(n: number, rest: string): [number, string] {
  const cup = rest.match(/^(\s+)(cups?|c\.?)(?=\s|$)/i);
  if (cup && n < 0.25) return smallerUnit(n * 16, rest.replace(cup[0], `${cup[1]}tbsp`));
  const tbsp = rest.match(/^(\s+)(tablespoons?|tbsps?|tbs|T)(?=\s|$|\.)/);
  if (tbsp && n < 1) return [n * 3, rest.replace(tbsp[0], `${tbsp[1]}tsp`)];
  return [n, rest];
}

export function scaleAmount(amount: string, factor: number): string {
  if (!amount || factor === 1 || !(factor > 0)) return amount;
  let a = amount;
  for (const [u, r] of Object.entries(UNICODE)) a = a.replaceAll(u, r);
  a = a.replace(/\s+/g, " ").trim();
  const m = a.match(LEADING);
  if (!m) return amount; // "a pinch", "to taste": nothing to scale
  const lo = parse(m[2]) * factor;
  const hi = m[4] ? parse(m[4]) * factor : null;
  if (!isFinite(lo)) return amount;
  let rest = a.slice(m[0].length);
  const metric = /^\s*(g|grams?|kg|ml|l)\b/i.test(rest);
  let [l, h] = [lo, hi];
  if (!metric && hi === null) [l, rest] = smallerUnit(lo, rest);
  else if (!metric && hi !== null) {
    const [l2, rest2] = smallerUnit(lo, rest);
    if (rest2 !== rest) [l, h, rest] = [l2, hi * (l2 / lo), rest2];
  }
  rest = agree(rest, h ?? l);
  rest = rest.replace(PAREN, (_all, s1: string, q: string, s2: string, unit: string) => {
    const metricUnit = /^(g|grams?|kg|ml|l)$/i.test(unit);
    return `(${s1}${formatQty(parse(q) * factor, metricUnit)}${s2}${unit}`;
  });
  const head = `${m[1] ?? ""}${formatQty(l, metric)}${h !== null ? `${m[3]}${formatQty(h, metric)}` : ""}`;
  return head + rest;
}

// ---------------------------------------------------------------------------
// The volume for an amount written as a weight (student, Nov 28): recipes often say
// "15 g" with the cook's "1 tbsp" in the note. Read that measure back out of the note.
// ---------------------------------------------------------------------------
const HEDGE = /^(?:equivalent to|equals|approximately|approx\.?|about|around|roughly|~|≈)\s*/i;
const VOLUME_UNIT = String.raw`cups?|c\.|tbsps?|tablespoons?|tbs|T|tsps?|teaspoons?|fl\.?\s*oz|ml|milliliters?|l|liters?|litres?|pinch(?:es)?|dash(?:es)?|sticks?|cloves?|cans?|pints?|quarts?|gallons?`;
const NOTE_MEASURE = new RegExp(String.raw`^((?:${QTY})(?:\s*(?:-|–|to)\s*(?:${QTY}))?)(?:\s*(${VOLUME_UNIT})(?=\W|$)\.?)?\s*(.*)$`);

const words = (s: string) => s.toLowerCase().replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim().replace(/s\b/g, "");

/**
 * "1 tbsp" → "1 tbsp"; "Equivalent to 3 egg yolks" (item "Egg yolks") → "3";
 * "1/2 cup, packed" → "1/2 cup". `whole` is true when the note is only the measure,
 * so it can be hidden while the measure is shown beside the amount.
 */
export function volumeFromNote(note: string, item: string): { measure: string; whole: boolean } | null {
  let n = note.trim();
  for (const [u, r] of Object.entries(UNICODE)) n = n.replaceAll(u, r);
  n = n.replace(/\s+/g, " ").trim().replace(HEDGE, "");
  const m = n.match(NOTE_MEASURE);
  if (!m) return null;
  const [, qty, unit, rest] = m;
  const tail = rest.replace(/^[,;.\s]+|[.\s]+$/g, "");
  if (unit) return { measure: `${qty} ${unit}`, whole: tail === "" };
  // A count: "3 egg yolks" for "Egg yolks", "3 whole eggs" for "Whole eggs".
  const t = words(tail);
  const it = words(item);
  // "2 large eggs" for "Eggs" keeps its note: "large" would be lost.
  if (t && it && (t === it || it.endsWith(t))) return { measure: qty.trim(), whole: true };
  if (t && it && t.endsWith(it)) return { measure: qty.trim(), whole: false };
  return null;
}

// ---------------------------------------------------------------------------
// What an ingredient's amount shows for Volume · Grams · Both (student, Nov 28).
// One pure function, so every way a recipe can carry its measures is tested here.
// ---------------------------------------------------------------------------
export type Units = "volume" | "grams" | "both";

const RANGE = String.raw`(?:(?:about|~)\s*)?(?:${QTY})(?:\s*(?:-|–|to)\s*(?:${QTY}))?`;
const METRIC_ONLY = new RegExp(String.raw`^${RANGE}\s*(?:g|grams?|kg|kilograms?)\.?$`, "i");
const VOLUME_ONLY = new RegExp(String.raw`^${RANGE}(?:\s*(?:${VOLUME_UNIT})\.?)?$`, "i");

/** The amount itself is a weight: "500 g", "5.3 to 6 oz" (not "1 can (14 oz)", not "8 fl oz"). */
export function weightIn(amount: string, units: "metric" | "imperial"): boolean {
  const u = units === "metric" ? "g|grams?|kg" : "oz|ounces?|lbs?|pounds?";
  return new RegExp(String.raw`^\D*[\d.\/½⅓⅔¼¾⅛]+(\s*(-|–|to)\s*[\d.\/½⅓⅔¼¾⅛]+)?\s*(${u})\b`, "i").test(amount.trim());
}

export const fmtGrams = (g: number) => `${g >= 10 ? Math.round(g).toLocaleString() : Math.round(g * 10) / 10} g`;

/**
 * An amount that already has both: "15 g (1 tbsp)", "1/2 cup (100 g)", "100 g / 1/2 cup",
 * "3 (45 g)". Not "1 can (14 oz)" (a can size, not grams).
 */
export function splitDual(amount: string): { weight: string; volume: string } | null {
  let a = amount;
  for (const [u, r] of Object.entries(UNICODE)) a = a.replaceAll(u, r);
  a = a.replace(/\s+/g, " ").trim();
  const pairs: [string, string][] = [];
  const paren = a.match(/^(.*?)\s*\(([^()]*)\)$/);
  if (paren) pairs.push([paren[1], paren[2]]);
  for (const sep of [" / ", "/ ", " or ", " = ", ", "]) {
    const i = a.indexOf(sep);
    if (i > 0) pairs.push([a.slice(0, i), a.slice(i + sep.length)]);
  }
  for (const [x, y] of pairs.map(([x, y]) => [x.trim(), y.trim()] as [string, string])) {
    if (METRIC_ONLY.test(x) && VOLUME_ONLY.test(y)) return { weight: x, volume: y };
    if (METRIC_ONLY.test(y) && VOLUME_ONLY.test(x)) return { weight: y, volume: x };
  }
  return null;
}

/**
 * `main` is the amount to show; `paren` goes after it in grey parentheses; `hideNote` hides a
 * note that's only the measure now shown ("1 tbsp"). Without an estimate (`weighed` false),
 * amounts show as written.
 */
export function showAmount(o: {
  amount: string;
  note?: string;
  item?: string;
  units: Units;
  factor: number;
  grams?: number | null;
  /** The AI's kitchen measure for an amount written only as a weight (n7+). */
  aiVolume?: string | null;
  weighed: boolean;
}): { main: string; paren?: string; hideNote?: boolean } {
  const { amount, note = "", item = "", units, factor } = o;
  const written = scaleAmount(amount, factor);
  if (!o.weighed) return { main: written };
  // 1. Both in the amount, as the cook typed it: their grams, their volume.
  const dual = splitDual(amount);
  if (dual) {
    const w = scaleAmount(dual.weight, factor);
    const v = scaleAmount(dual.volume, factor);
    return units === "grams" ? { main: w } : units === "volume" ? { main: v } : { main: w, paren: v };
  }
  // 2. Grams in the amount, the volume in the note ("15 g", note "1 tbsp"); without one,
  //    the AI's measure, marked "≈" (it's a conversion, not the cook's): "2 g (≈ 1/2 tsp)".
  if (weightIn(amount, "metric")) {
    const nv = volumeFromNote(note, item);
    if (units === "grams") return { main: written };
    if (!nv && o.aiVolume) {
      const v = `≈ ${scaleAmount(o.aiVolume, factor)}`;
      return units === "volume" ? { main: v } : { main: written, paren: v };
    }
    if (!nv) return { main: written };
    const v = scaleAmount(nv.measure, factor);
    return units === "volume" ? { main: v, hideNote: nv.whole } : { main: written, paren: v, hideNote: nv.whole };
  }
  // 3. A volume (or count) in the amount, grams from the estimate.
  const g = o.grams;
  if (units === "volume" || !g) return { main: written };
  // Written as a weight in oz or lb: there's no volume to put beside the grams.
  if (units === "grams" || weightIn(amount, "imperial")) return { main: fmtGrams(g * factor) };
  return { main: fmtGrams(g * factor), paren: written };
}
