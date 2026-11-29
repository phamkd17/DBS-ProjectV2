"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { estimateRecipeNutrition, updateIngredients } from "@/app/actions";
import type { Recipe } from "@/lib/ai/schema";
import type { ActionState } from "@/lib/types";
import { IngredientList } from "./IngredientList";
import { ScaleControl, ScaleNote, UnitsRow } from "./Scale";
import { PencilButton } from "./InlineEdit";
import { BulkMoveBar, PartSelect, PartsBar, RowCheck } from "./Parts";
import { Button, ErrorNote, eyebrow, fieldClass, focusRing, Spinner, textLink } from "./ui";

type Row = { key: string; orig: number | null; amount: string; item: string; section: string };

/** The whole ingredient list, edited at once from one pencil next to the heading. */
export function EditableIngredients({
  recipeId,
  ingredients,
  cookName,
  allParts = [],
  iterationId = null,
  autoEstimate = null,
}: {
  /** The ingredients to estimate nutrition (and weights) for, when the page needs a new
   *  estimate: none yet, out of date after an edit, or from before weights (student, Nov 28). */
  autoEstimate?: string | null;
  recipeId: string;
  /** Editing an iteration of the recipe instead of the original (student, Nov 28). */
  iterationId?: string | null;
  ingredients: Recipe["ingredients"];
  cookName?: string | null;
  /** The recipe's parts, from both ingredients and instructions (student, Nov 28). */
  allParts?: string[];
}) {
  const [editing, setEditing] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [parts, setParts] = useState<string[]>([]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const tick = (key: string, on: boolean) => setSel((s) => { const n = new Set(s); if (on) n.add(key); else n.delete(key); return n; });
  const pencil = useRef<HTMLButtonElement>(null);
  const was = useRef(false);
  useEffect(() => {
    if (!editing && was.current) pencil.current?.focus();
    was.current = editing;
  }, [editing]);

  // The nutrition estimate (and its weights) runs by itself: when a recipe is new, after
  // an ingredient edit, or when it's from before weights (student, Nov 28). Once per
  // ingredient list, so a failure doesn't retry in a loop. Draft wording: for the student to review.
  const [updating, startUpdate] = useTransition();
  const [updateError, setUpdateError] = useState<string | null>(null);
  const reestimate = () =>
    startUpdate(async () => {
      setUpdateError(null);
      const r = await estimateRecipeNutrition(recipeId, iterationId, {});
      if (r.error) setUpdateError(r.error);
    });
  const tried = useRef<string | null>(null);
  useEffect(() => {
    if (!autoEstimate || tried.current === autoEstimate) return;
    tried.current = autoEstimate;
    reestimate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per ingredient list
  }, [autoEstimate]);

  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const result = await updateIngredients(recipeId, cookName ?? "", iterationId, prev, fd);
    if (result.saved) setEditing(false);
    return result;
  }, {});

  const start = () => {
    setRows(ingredients.map((x, i) => ({ key: `o${i}`, orig: i, amount: x.amount, item: x.item, section: (x as { section?: string }).section ?? "" })));
    setParts(allParts);
    setSel(new Set());
    setEditing(true);
  };
  const update = (key: string, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  return (
    <section aria-labelledby="ingredients" className="space-y-2">
      {/* Serves − 8 + sits on the heading's line, at the right (student, Nov 28). Hidden
          while editing: the form edits the original amounts. */}
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
        <h2 id="ingredients" className="font-ls-serif text-2xl leading-tight">
          Ingredients
        </h2>
        {!editing && <PencilButton ref={pencil} label="Edit ingredients" onClick={start} />}
        {!editing && (
          <div className="ml-auto">
            <ScaleControl />
          </div>
        )}
      </div>
      {!editing && <UnitsRow />}
      {!editing && <ScaleNote />}
      <p role="status" className="flex items-center gap-2 text-[13px] text-ls-muted empty:hidden">
        {!editing && updating && (
          <>
            <Spinner /> Updating weights and nutrition…
          </>
        )}
        {!editing && !updating && updateError && (
          <span className="text-ls-error">Couldn&apos;t update the weights and nutrition: {updateError}</span>
        )}
      </p>

      {!editing ? (
        <IngredientList ingredients={ingredients} cookName={cookName} />
      ) : (
        <form
          action={action}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(false);
          }}
          // Starts below the dish photo (it floats right), so the box never runs under it (student, Nov 28).
          className="clear-both space-y-4 border border-ls-ink bg-ls-surface p-4"
        >
          <p className="text-[15px] text-ls-muted">Change amounts and names, add or remove ingredients.</p>
          <input type="hidden" name="rows" value={JSON.stringify(rows.map(({ orig, amount, item, section }) => ({ orig, amount, item, section })))} />
          <PartsBar
            idPrefix="ing"
            parts={parts}
            onAdd={(name) => setParts((p) => [...p, name])}
            onRemove={(name) => {
              setParts((p) => p.filter((x) => x !== name));
              setRows((rs) => rs.map((x) => (x.section === name ? { ...x, section: "" } : x)));
            }}
          />
          <BulkMoveBar
            count={sel.size}
            parts={parts}
            noun="ingredients"
            onMove={(p) => {
              setRows((rs) => rs.map((x) => (sel.has(x.key) ? { ...x, section: p } : x)));
              setSel(new Set());
            }}
            onClear={() => setSel(new Set())}
          />
          <ul className="space-y-3">
            {rows.map((r, n) => (
              // Phones: name full width with the amount under it. Wider: amount | name | remove.
              <li key={r.key} className="flex gap-1 border-b border-ls-border pb-3 last:border-b-0 sm:border-b-0 sm:pb-0">
                <RowCheck show={parts.length > 0} label={r.item || `ingredient ${n + 1}`} checked={sel.has(r.key)} onChange={(on) => tick(r.key, on)} />
                <div className="grid min-w-0 flex-1 grid-cols-[1fr_auto] gap-x-2 gap-y-1.5 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
                <div className="col-start-1 row-start-2 max-w-48 space-y-1 sm:row-start-1 sm:max-w-none">
                  <label htmlFor={`amt-${r.key}`} className={`${eyebrow} ${n === 0 ? "" : "sm:sr-only"}`}>
                    Amount<span className="sr-only"> of {r.item || "new ingredient"}</span>
                  </label>
                  <input
                    id={`amt-${r.key}`}
                    value={r.amount}
                    maxLength={60}
                    onChange={(e) => update(r.key, { amount: e.target.value })}
                    placeholder="e.g. 1/4 cup"
                    className={`${fieldClass} py-2`}
                  />
                </div>
                <div className="col-start-1 row-start-1 space-y-1 sm:col-start-2">
                  <label htmlFor={`item-${r.key}`} className={`${eyebrow} ${n === 0 ? "" : "sm:sr-only"}`}>
                    Ingredient<span className="sr-only"> {n + 1}</span>
                  </label>
                  <input
                    id={`item-${r.key}`}
                    value={r.item}
                    maxLength={120}
                    autoFocus={n === 0}
                    onChange={(e) => update(r.key, { item: e.target.value })}
                    placeholder="e.g. sugar"
                    className={`${fieldClass} py-2`}
                  />
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${r.item || "this ingredient"}`}
                  title="Remove"
                  onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                  className={`col-start-2 row-start-1 grid size-11 cursor-pointer place-items-center self-end text-xl sm:col-start-3 text-ls-muted hover:bg-ls-ink/[0.06] hover:text-ls-error active:bg-ls-ink/[0.12] ${focusRing}`}
                >
                  <span aria-hidden>×</span>
                </button>
                <div className="col-span-full">
                  <PartSelect id={`ipart-${r.key}`} label={r.item || `ingredient ${n + 1}`} parts={parts} value={r.section} onChange={(v) => update(r.key, { section: v })} />
                </div>
                </div>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setRows((rs) => [...rs, { key: `n${Date.now()}`, orig: null, amount: "", item: "", section: rs[rs.length - 1]?.section ?? "" }])}
            className={`min-h-11 cursor-pointer px-1 font-ls-sans text-xs font-medium uppercase tracking-[0.18em] ${textLink}`}
          >
            + Add ingredient
          </button>
          {state.error && <ErrorNote>{state.error}</ErrorNote>}
          <div className="flex flex-wrap items-center gap-2 border-t border-ls-border pt-4">
            {/* The one red action while editing (student, Nov 28). */}
            <Button type="submit" disabled={pending}>
              {pending && <Spinner />}
              {pending ? "Saving…" : "Save ingredients"}
            </Button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className={`min-h-11 cursor-pointer px-3 font-ls-sans text-xs font-medium uppercase tracking-[0.18em] ${textLink}`}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
