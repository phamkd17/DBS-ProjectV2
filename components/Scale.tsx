"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { formatQty, scaleAmount, volumeFromNote } from "@/lib/scale";
import { IngredientNote } from "./RecipeExtras";
import { focusRing } from "./ui";

/**
 * Adjust servings from the original recipe (student, Nov 28: scale the whole
 * recipe). Display only: amounts and nutrition follow, nothing is saved, and
 * Reset goes back. The starting servings come from the nutrition estimate;
 * without one, it's a batch size (½×, 1×, 2×…).
 */
const BATCH = [0.25, 0.5, 1, 1.5, 2, 3, 4];

export type Units = "volume" | "grams" | "both";
const UNITS: { value: Units; label: string }[] = [
  { value: "volume", label: "Volume" },
  { value: "grams", label: "Grams" },
  { value: "both", label: "Both" },
];
const UNITS_KEY = "clb-units"; // remembered on this device

type Scale = {
  factor: number;
  base: number | null;
  suggested: boolean;
  n: number;
  step: (d: 1 | -1) => void;
  reset: () => void;
  /** Whole-recipe grams per ingredient (from the nutrition estimate), or null if there are none. */
  grams: (number | null)[] | null;
  units: Units;
  setUnits: (u: Units) => void;
  /** One serving from the estimate: "1 cup", about 238 g. It stays the same size when you scale. */
  serving: { size?: string; grams?: number | null; kcal?: number | null } | null;
};
const ScaleContext = createContext<Scale | null>(null);

export function ScaleProvider({
  base,
  suggested = false,
  grams = null,
  serving = null,
  children,
}: {
  serving?: { size?: string; grams?: number | null; kcal?: number | null } | null;
  grams?: (number | null)[] | null;
  base: number | null;
  /** The starting servings are the AI's suggestion. Labeled Suggested in the Nutrition panel;
   *  the student took the label off the servings control (Nov 28) to keep it on one line. */
  suggested?: boolean;
  children: ReactNode;
}) {
  const [n, setN] = useState(base ?? 1); // servings, or the batch multiplier
  // A new estimate can change the starting servings: start over from it, in place
  // (remounting would close the panel you just used).
  const [seenBase, setSeenBase] = useState(base);
  if (seenBase !== base) {
    setSeenBase(base);
    setN(base ?? 1);
  }
  const factor = base ? n / base : n;
  // Weight and volume (Both) by default (student, Nov 28); a different choice is remembered on the device.
  const [units, setUnitsState] = useState<Units>("both");
  useEffect(() => {
    const saved = localStorage.getItem(UNITS_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after hydration
    if (saved === "volume" || saved === "grams") setUnitsState(saved);
  }, []);
  const setUnits = (u: Units) => {
    setUnitsState(u);
    localStorage.setItem(UNITS_KEY, u);
  };
  const step = (d: 1 | -1) =>
    setN((v) => {
      if (base) return Math.min(Math.max(1, v + d), Math.max(base * 10, 12));
      const i = BATCH.indexOf(v) + d;
      return BATCH[Math.min(Math.max(0, i), BATCH.length - 1)];
    });
  return (
    <ScaleContext.Provider value={{ factor, base, suggested, n, step, reset: () => setN(base ?? 1), grams, units: grams ? units : "volume", setUnits, serving }}>{children}</ScaleContext.Provider>
  );
}

/** 1 when there's no scale control on the page (e.g. while editing elsewhere). */
export function useScaleFactor() {
  return useContext(ScaleContext)?.factor ?? 1;
}

// The amount itself is a weight: "500 g", "5.3 to 6 oz", "about 2 lb" (not "1 can (14 oz)", not "8 fl oz").
const METRIC = "g|grams?|kg";
const IMPERIAL = "oz|ounces?|lbs?|pounds?";
const weightIn = (amount: string, units: string) =>
  new RegExp(String.raw`^\D*[\d.\/½⅓⅔¼¾⅛]+(\s*(-|–|to)\s*[\d.\/½⅓⅔¼¾⅛]+)?\s*(${units})\b`, "i").test(amount.trim());

const fmtGrams = (g: number) => `${g >= 10 ? Math.round(g).toLocaleString() : Math.round(g * 10) / 10} g`;

/**
 * An amount, scaled, as volume (as written), grams, or both. Amounts already in grams,
 * and ingredients the estimate didn't weigh (vanilla bean, salt to taste), stay as written.
 */
export function ScaledAmount({ amount, index, note = "", item = "" }: { amount: string; index?: number; note?: string; item?: string }) {
  const s = useContext(ScaleContext);
  const factor = s?.factor ?? 1;
  const written = scaleAmount(amount, factor);
  // Written in grams, with the cook's volume in the note ("15 g", note "1 tbsp"): Both shows
  // "15 g (1 tbsp)", Volume shows "1 tbsp" (student, Nov 28).
  if (weightIn(amount, METRIC)) {
    const v = s?.grams ? volumeFromNote(note, item) : null;
    if (!s || !v || s.units === "grams") return <>{written}</>;
    const vol = scaleAmount(v.measure, factor);
    if (s.units === "volume") return <>{vol}</>;
    return (
      <>
        {written} <span className="font-normal text-ls-muted">({vol})</span>
      </>
    );
  }
  const g = index !== undefined ? s?.grams?.[index] : null;
  if (!s || s.units === "volume" || !g) return <>{written}</>;
  // Written as a weight ("5.3 to 6 oz"): there's no volume to show beside the grams (student, Nov 28).
  if (s.units === "grams" || weightIn(amount, IMPERIAL)) return <>{fmtGrams(g * factor)}</>;
  return (
    <>
      {/* Grams first, the volume in parentheses (student, Nov 28). */}
      {fmtGrams(g * factor)} <span className="font-normal text-ls-muted">({written})</span>
    </>
  );
}

/**
 * An ingredient's note, unless it's only the measure that's now shown beside the amount
 * (note "1 tbsp" while Both shows "15 g (1 tbsp)"). In Grams it shows, as it did before.
 */
export function MeasureNote({ amount, note, item, children }: { amount: string; note: string; item: string; children: ReactNode }) {
  const s = useContext(ScaleContext);
  const shown = !!s?.grams && s.units !== "grams" && weightIn(amount, METRIC) && volumeFromNote(note, item)?.whole;
  if (!note || shown) return <>{children}</>;
  return (
    <IngredientNote note={note} item={item}>
      {children}
    </IngredientNote>
  );
}

/**
 * Units: Volume · Grams · Both, under the Ingredients heading (Both by default). Only when there are grams
 * (an up-to-date nutrition estimate). Draft wording: for the student to review.
 */
export function UnitsToggle() {
  const s = useContext(ScaleContext);
  if (!s?.grams) return null;
  return (
    <div role="group" aria-labelledby="units-label" className="flex items-center gap-x-1 text-[15px] text-ls-muted">
      <span id="units-label" className="mr-0.5">Units:</span>
      {UNITS.map((u) => (
        <button
          key={u.value}
          type="button"
          aria-pressed={s.units === u.value}
          onClick={() => s.setUnits(u.value)}
          className={`-my-3 inline-flex min-h-11 cursor-pointer items-center px-1.5 underline-offset-4 hover:text-ls-ink active:text-ls-muted aria-pressed:font-medium aria-pressed:text-ls-ink aria-pressed:underline aria-pressed:decoration-ls-ink ${focusRing}`}
        >
          {u.label}
        </button>
      ))}
    </div>
  );
}

/**
 * "Per serving: 269 g (1 cup) · ≈ 172 kcal", following Units (student, Nov 28: "per serving",
 * not "each"). A serving stays the same size when you scale. Draft wording: for the student to review.
 */
const fact = "relative whitespace-nowrap pl-4 before:absolute before:left-1.5 before:font-normal before:text-ls-muted before:content-['·']";

function PerServing() {
  const s = useContext(ScaleContext);
  const size = s?.serving?.size?.trim();
  const g = s?.serving?.grams;
  const kcal = s?.serving?.kcal;
  if (!s || (!g && !size && !kcal)) return null;
  const units = s.grams ? s.units : "both";
  const weight = !g ? (
    size
  ) : units === "volume" && size ? (
    size
  ) : units === "grams" || !size ? (
    fmtGrams(g)
  ) : (
    <>
      {fmtGrams(g)} <span className="font-normal text-ls-muted">({size})</span>
    </>
  );
  return (
    // Each fact stays whole on a phone, and the line breaks between them. The "·" goes before
    // each fact, and the row is shifted left past a clipped edge, so a fact that starts a line
    // loses its dot: no dot left dangling at a line's end (student, Nov 28).
    <p className="overflow-hidden text-[15px] text-ls-muted">
      <span className="-ml-4 flex flex-wrap">
        <span className={fact}>
          Per serving: <span className="font-medium text-ls-ink tabular-nums">{weight}</span>
        </span>
        {kcal ? <span className={`${fact} font-medium text-ls-ink tabular-nums`}>≈ {Math.round(kcal).toLocaleString()} kcal</span> : null}
      </span>
    </p>
  );
}

/**
 * The recipe's facts, under its title like a cookbook (student, Nov 28): servings with
 * − and +, then a serving's weight and calories; the scaled note with Reset under them.
 */
export function RecipeFacts() {
  const s = useContext(ScaleContext);
  if (!s) return null;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <ScaleControl />
        {s.base && <PerServing />}
      </div>
      <ScaleNote />
    </div>
  );
}

// Small and quiet (student, Nov 28: "less intrusive"): a 28px hairline square that still
// has a ~44px tap area (the ::before reaches past it).
const stepButton = `relative inline-flex size-7 shrink-0 cursor-pointer items-center justify-center border border-ls-ink/30 text-base leading-none text-ls-ink transition-colors before:absolute before:-inset-2 before:content-[''] hover:border-ls-ink hover:bg-white active:bg-ls-ink/[0.08] disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`;

function ScaleControl() {
  const s = useContext(ScaleContext);
  if (!s) return null;
  const { base, n, step } = s;
  const label = base ? "Serves" : "Batch";
  const min = base ? n <= 1 : n <= BATCH[0];
  const max = base ? n >= Math.max(base * 10, 12) : n >= BATCH[BATCH.length - 1];
  return (
      <div role="group" aria-label={base ? "Servings" : "Batch size"} className="flex items-center gap-x-2 text-[15px] text-ls-muted">
        <span>{label}</span>
        <button type="button" className={stepButton} onClick={() => step(-1)} disabled={min} aria-label={base ? "Fewer servings" : "Smaller batch"}>
          −
        </button>
        <output aria-live="polite" className="min-w-6 text-center font-medium text-ls-ink tabular-nums">
          {base ? n : `${formatQty(n)}×`}
        </output>
        <button type="button" className={stepButton} onClick={() => step(1)} disabled={max} aria-label={base ? "More servings" : "Bigger batch"}>
          +
        </button>
      </div>
  );
}

/**
 * Under the servings while scaled, with the way back to the original. Draft wording:
 * for the student to review.
 */
function ScaleNote() {
  const s = useContext(ScaleContext);
  if (!s || s.factor === 1) return null;
  return (
    <p className="text-[13px] leading-snug text-ls-muted">
      Amounts are scaled; the instructions aren&apos;t, so check times and pan size.{" "}
      <button
        type="button"
        onClick={s.reset}
        className={`-my-3 inline-flex min-h-11 items-center px-1 align-middle font-ls-sans text-[13px] text-ls-ink underline decoration-ls-rule underline-offset-4 hover:decoration-ls-ink active:text-ls-muted ${focusRing}`}
      >
        {s.base ? `Reset to ${s.base} servings` : "Reset to 1×"}
      </button>
    </p>
  );
}
