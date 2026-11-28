"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { formatQty, scaleAmount } from "@/lib/scale";
import { focusRing } from "./ui";

/**
 * Adjust servings from the original recipe (student, Nov 28: scale the whole
 * recipe). Display only: amounts and nutrition follow, nothing is saved, and
 * Reset goes back. The starting servings come from the nutrition estimate;
 * without one, it's a batch size (½×, 1×, 2×…).
 */
const BATCH = [0.25, 0.5, 1, 1.5, 2, 3, 4];

type Scale = { factor: number; base: number | null; suggested: boolean; n: number; step: (d: 1 | -1) => void; reset: () => void };
const ScaleContext = createContext<Scale | null>(null);

export function ScaleProvider({
  base,
  suggested = false,
  children,
}: {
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
  const step = (d: 1 | -1) =>
    setN((v) => {
      if (base) return Math.min(Math.max(1, v + d), Math.max(base * 10, 12));
      const i = BATCH.indexOf(v) + d;
      return BATCH[Math.min(Math.max(0, i), BATCH.length - 1)];
    });
  return (
    <ScaleContext.Provider value={{ factor, base, suggested, n, step, reset: () => setN(base ?? 1) }}>{children}</ScaleContext.Provider>
  );
}

/** 1 when there's no scale control on the page (e.g. while editing elsewhere). */
export function useScaleFactor() {
  return useContext(ScaleContext)?.factor ?? 1;
}

export function ScaledAmount({ amount }: { amount: string }) {
  return <>{scaleAmount(amount, useScaleFactor())}</>;
}

// Small and quiet (student, Nov 28: "less intrusive"): a 28px hairline square that still
// has a ~44px tap area (the ::before reaches past it).
const stepButton = `relative inline-flex size-7 shrink-0 cursor-pointer items-center justify-center border border-ls-ink/30 text-base leading-none text-ls-ink transition-colors before:absolute before:-inset-2 before:content-[''] hover:border-ls-ink hover:bg-white active:bg-ls-ink/[0.08] disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`;

export function ScaleControl() {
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
 * Under the Ingredients heading while scaled, with the way back to the original
 * (student, Nov 28: keep the control on the heading line; Reset lives here so it fits
 * on a phone). Draft wording: for the student to review.
 */
export function ScaleNote() {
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
