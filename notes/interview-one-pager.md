# Interview one-pager: Culinary Lab Book v2 (AI focus)

> *Draft, for me to put in my own words.* Each section answers one of the
> interview questions: tracing a request, identity and access, where API calls
> happen and why, a failing test, and what I stopped the agent from doing.

**What it is:** a lab notebook for developing recipes. Rough kitchen notes go in;
the AI asks what it can't know, never invents an amount, and writes the recipe
with the food science labeled. Then nutrition, in grams, cups, or both, comes
from USDA data.

## 1. Trace a request: "Create recipe with AI"

1. **Browser → server action** `createRecipe` (`app/actions.ts`). No AI runs in the browser.
2. **Who's asking:** `requireUser()` checks the Clerk session; `supabaseForUser()`
   talks to Supabase *as that user*, so the database's row rules apply.
3. **Budget:** `recordAiCall()` checks 20 an hour and 50 a day *before* calling Gemini.
4. **Pass 1** (`draftRecipe`, `gemini-3.5-flash`): the notes go in, and a draft plus
   questions come out as **structured JSON** (a Zod schema sent as JSON Schema,
   checked on the way back). The questions page shows them, each with a suggestion.
5. **Pass 2** (`finalizeRecipe`): the draft and the answers go in, and the recipe
   comes out with every amount and reason labeled `cook`, `user_answer`,
   `suggested`, or `food_science`.
6. **Redirect to the recipe**, where the page sees there's no estimate and starts
   **nutrition**: `estimateRecipeNutrition` → `estimateNutrition` (`gemini-3.5-flash-lite`).

## 2. The AI decisions, and why

| Decision | Why |
|---|---|
| **Two passes**, questions first | "Ask, don't guess": unknowns become questions before anything is written |
| **Tool calling for nutrition:** `search_food` (the app queries USDA) and `report_nutrition` (food + grams per ingredient) | Models guess numbers; USDA has the real ones. The AI matches, **the app does the math** |
| **The server checks the model:** every food must come from a search; grams 0–10 kg; a kitchen measure only for gram amounts; water moved to "Not counted" | Don't trust the model's output just because it's well-formed |
| **Models chosen by eval:** 3.5 Flash for recipes (3.7 timed out; 3.8 took about 12 min); Flash-Lite for nutrition (same score, about 3 s instead of 2–5 min) | The newest model wasn't the best one for this app |
| **Limits:** 20/hour, 50/day per person; 16k output-token cap; 80k-character prompt cap; retries on 429/5xx | Free tier, no billing; one person can't use it all up |
| **Dev cache** (`.ai-cache/`, off in production and evals) | Testing doesn't burn quota; `verify` makes 0 calls after the first run |

## 3. Evals: how I know it works

- **Recipe eval** (`npm run eval`): Grandma's 3 real dictations, never edited.
  Must-pass checks: it asks about the "10 in" container, and it flags the missing
  cooling step. Honesty checks: a reason labeled as hers must **quote her
  exactly**, and her amounts can only use numbers she said. **p5: 47/50, up from
  45**, every must-pass passing.
- **Nutrition eval** (`npm run eval:nutrition`): 4 recipes I worked out by hand
  from USDA values (including my custard, written in grams). **73 checks,
  must-pass 12/12 on 3 runs in a row.**
- **Not teaching to the test:** the eval's answers stay out of the prompt, and
  new prompt examples use different foods than the eval checks.

## 4. Failing tests that changed the design

- **p1 hid a suggestion under the cook's label** ("whole pasteurized milk").
  Fix: a `suggested_detail` field, prompt p2, and a new must-pass check.
- **n6 started counting water** after I asked for weights of skipped items.
  Rewording fixed it about half the time, so **the app** now moves foods with
  no nutrients to "Not counted".
- **n7 gave vanilla a measure but not milk**, because the prompt's only example
  was small. "For EVERY amount, large or small" fixed it: 3 runs, must-pass 12/12.

## 5. Identity and access

- **Clerk** signs people in; **Supabase trusts Clerk's token**; **row-level
  security on every table** (`owner_id` = the token's user). Tested: user B and
  signed-out visitors see 0 rows (`supabase/tests/rls_check.sql`).
- **No service-role key anywhere.** Share links go through one database function
  that returns one recipe for the right token.
- **The security review found a real hole in v1:** a copied recipe's question could be
  re-pointed at someone else's original. Fixed with column grants and a parent
  check (`repoint_attack.sql` now gets "permission denied"). The v2 reviews found
  nothing exploitable.

## 6. What I stopped the agent from doing

- **Reading keys:** a deny rule on `.env*` from day one. When the agent tried to
  create `.env.local`, it was blocked, and I pasted the keys myself.
- **Merging on its own:** every change is a PR, merged only when I say "merge PR N".
- **Breaking v1:** v2 shares v1's database, so migrations are additive only.

## 7. Honest limits and what's next

- Calories are within about 20–25% on the eval recipes; a soup's finished weight
  comes out light (about 1,200 g against 1,750 g).
- 3 dictations is a small eval; my flan dictation is next.
- Trade-off: with "Show sources" removed, a suggested amount looks like the cook's
  on the page (the label is still saved).
