# Interview one-pager: Culinary Lab Book v2 (AI focus)

> *Draft, for me to put in my own words.* Section 2 is the long version, to study
> from; the rest fits a page. Each section answers one of the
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

> The thread through all of them: **the AI does what only a model can do**
> (reading messy notes, finding gaps, matching foods), **and code does everything
> that can be exact.** Every rule that matters has an eval or a server check behind it.

**1. Two passes: questions first, then the recipe.** Pass 1 reads the kitchen
notes and returns a draft plus questions; pass 2 writes the recipe from the draft
and the answers.
- *Why:* "ask, don't guess." In one pass the model fills gaps silently ("cool for
  10 minutes") and it looks as sure as her real words. Two passes put a person
  between finding a gap and filling it.
- *Cost:* two calls (about 20 s each), double the quota, and the cook answers questions.
- *Say:* "The AI finds what's missing before it writes anything, so a person fills the gaps, not the model."

**2. Structured output with a schema.** The recipe format is defined once in Zod
(`lib/ai/schema.ts`), sent to Gemini as JSON Schema, and every response is checked.
- *Why:* the app needs real fields (amount, item, a source label on every reason);
  free text would need fragile parsing; a bad response becomes a clear error, not a broken page.
- *Cost:* the schema limits what the model can express, and the prompt is longer.

**3. Every reason labeled by source** (`cook`, `user_answer`, `suggested`, `food_science`).
- *Why:* the app shouldn't put words in the cook's mouth, and labels make that
  checkable: the eval checks that anything labeled `cook` quotes the transcript
  exactly and uses only numbers she said.
- *Say:* "Labels turn honesty into something I can test."

**4. Tool calling for nutrition.** Gemini gets `search_food` (the app searches USDA
and returns the top 5 real foods, with nutrients per 100 g and portion weights like
"1 cup = 244 g") and `report_nutrition` (which food and how many grams per
ingredient). At most 5 rounds, the last one report-only; usually 2: search
everything, then report.
- *Why:* asked for calories, a model makes up a plausible number. USDA has the real
  ones. **The model** does the fuzzy part (matching "1 can sweetened condensed milk"
  to a food, turning "1/2 gallon" into grams); **the app** does the arithmetic,
  which models get wrong and code never does.
- *Cost:* more calls and code; accuracy depends on the matching and conversions
  (within about 20–25% of my hand-worked totals).
- *Say:* "The AI doesn't know any nutrition numbers. It looks them up with a tool, and my code does the math."

**5. The server checks the model's output.** Every USDA food id must have come from
an actual search; grams must be 0–10 kg; a suggested kitchen measure is kept only
for gram amounts and only if it looks like one; water is moved to "Not counted".
- *Why:* well-formed output can still be wrong. Asking for weights of skipped items
  made the model count water, and rewording fixed it only about half the time;
  asking for measures made it add them where there already was one ("8 cups" for
  "1/2 gallon"). **When a prompt fix is only sometimes reliable, the rule moves into code.**
- *Say:* "Prompts reduce mistakes; code checks rule them out."

**6. Models chosen by eval.** `gemini-3.5-flash` for recipes; `gemini-3.5-flash-lite`
with light reasoning for nutrition.
- *Why:* on the same eval, 3.7 Flash timed out and 3.8 took about 12 minutes;
  3.5 Flash passed in about 20 s a pass. Nutrition is simpler (look up and
  convert) and runs automatically, so speed matters: Flash-Lite scored the same in
  about 3 s instead of 2–5 minutes, and kept answering while 3.5 Flash was "busy".
- *Say:* "The newest model wasn't the best one. I let the eval decide."

**7. Nutrition runs by itself**: when a recipe is made, when its ingredients change,
and once for older estimates; at most once per ingredient list, so a failure doesn't loop.
- *Why:* weights should follow an edit without a button (asked for while testing).
- *Cost:* about 2 AI requests a run; **Remove estimate** turns it off for that recipe.

**8. Limits and caps.** 20 requests per person an hour and 50 a day, checked *before*
each call (`lib/ai/limits.ts`, an `ai_calls` table); a 16k output-token cap on
recipe calls (8k for nutrition) and a prompt-size cap; retries with a wait when
Gemini is busy.
- *Why:* free tier with no billing, and one person shouldn't use it all up; the
  caps stop a runaway response; the message says when to try again, and the notes are saved.

**9. The AI's conversions are marked "≈"**: "2 g (≈ 1/2 tsp)" when the volume is
the AI's; my own "15 g (1 tbsp)" shows plainly.
- *Why:* product rule 3 in miniature: what the AI supplied never looks like the cook's.

**10. Dev cache.** While developing, Gemini responses are saved in `.ai-cache/`,
keyed by the exact request (off in production and evals).
- *Why:* re-running the browser test would burn the free quota; with the cache a
  re-run makes 0 calls, and a prompt change changes the key, so answers are never stale.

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
