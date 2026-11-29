# Culinary Lab Book

**From inspiration to recipe: type or dictate your dish, and AI makes recipe
development easy, with the food science built in.**

Design, Build, Ship (MPCS 51238), **Project v2**. Course focus: AI (model calls,
tools, evals).

- **Live (v2):** https://dbs-project-v2.vercel.app
- **v1 (as submitted):** https://dbs-project-v1-omega.vercel.app (tag `v1`; repo github.com/phamkd17/DBS-ProjectV1)
- **What changed since v1, and why:** [`notes/what-changed.md`](notes/what-changed.md)

## What it does

A lab notebook for developing recipes. Save what inspires you, dictate rough
kitchen notes, and the AI turns them into a real recipe. It asks only what it
can't know and never invents an amount. Then make the recipe again as
**iterations**, with a note on what changed each time. Every recipe gets its
nutrition from the USDA food database, in grams, cups, or both, for as many
servings as you want. Send a recipe by link; the person you send it to can save
a copy into their own lab book.

## How to use it

1. **Ideas:** type what inspires you in the box at the top (add a photo with
   the camera), and press **Enter**. The box is ready for the next one.
2. **Development:** open an idea and tap **Move to Development**. Type, dictate
   (the phone's 🎤 works), or paste your **kitchen notes**. Tick **The kitchen
   notes are complete** and tap **Create recipe with AI**. Answer what you know,
   or tap **Use suggestion**, then **Make the recipe with AI**.
   Already have it written down? On **Recipes**, tap **+ New recipe** and type
   it in. No AI needed.
3. **Recipes:**
   - **Serves − 8 +** under the title scales every amount; **Per serving**
     shows the weight and calories. **Units: Volume · Grams · Both** changes how
     amounts read, e.g. **15 g (1 tbsp)**.
   - The flask on a step is *why it works* (food science); the sliders are *how
     to adjust it to taste*. **All notes** opens every note at once.
   - **+ New iteration** copies the recipe so you can change it and note how the
     batch went; **Iteration summary** lists them all.
   - Add a **dish photo**, **tags**, and **components** (a flan's Caramel sauce
     and Custard). **Make a link** to send it.

Lost? Tap **?** at the top of any page.

## The AI

All model calls run on the server; the keys never reach the browser.

- **Recipes: two passes on Gemini** (`lib/ai/pipeline.ts`, `lib/ai/prompts.ts`).
  The first pass reads the kitchen notes and lists what a first-time cook
  couldn't figure out: unclear amounts, contradictions, missing steps. Each one
  becomes a question with a suggestion. The second pass writes the recipe from
  the notes and the answers, labeling every reason by who said it (the cook,
  you, a suggestion, or food science).
- **Nutrition: tool calling** (`lib/ai/nutrition.ts`, `lib/ai/usda.ts`). Gemini
  gets two tools. `search_food` looks a food up in USDA FoodData Central and
  returns real foods with their nutrients and portion weights. `report_nutrition`
  reports which food and how many grams each ingredient is. The app rejects any
  food that didn't come from a search and any weight over 10 kg, and does all the
  math itself. It runs by itself when a recipe is made or its ingredients change.
- **Limits:** 20 AI requests per person per hour and 50 a day, checked before
  each call (`lib/ai/limits.ts`), with a token cap on every call.

### Evals

| Eval | What it checks | Result |
|---|---|---|
| `npm run eval` | 3 real dictations (`evals/samples/`, never edited): never invents an amount, asks the critical questions, quotes the cook exactly | **47/50** on prompt p5 (p4: 45/50), every must-pass check passing |
| `npm run eval:nutrition` | 4 recipes with answers worked out by hand from USDA values: no made-up foods, every ingredient counted or skipped, grams and calories close, kitchen measures for gram-only amounts | **73 checks**, every must-pass check passing on 3 runs in a row (prompt n7, `gemini-3.5-flash-lite`) |

Results are saved in `evals/results/`.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then fill in your own keys
npm run check-env            # checks each key is set, without printing it
npm run dev
```

Keys go in `.env.local`, which is never committed:

- Clerk: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`
- Supabase: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `GEMINI_API_KEY`
- `USDA_API_KEY`, free from api.data.gov. Without one, nutrition uses USDA's
  `DEMO_KEY`, which allows only 10 lookups an hour.
- Optional: `GEMINI_MODEL`, `NUTRITION_MODEL`, `AI_LIMIT_PER_HOUR`, `AI_LIMIT_PER_DAY`

## Checks

| Command | What it does |
|---|---|
| `npm test` | Unit tests for amounts: scaling, Volume · Grams · Both |
| `npm run verify` | The whole core task in a real browser at 390 and 1440 px: screenshots, accessibility scan (axe), keyboard pass |
| `npm run verify:limits` | The AI limits, end to end |
| `npm run words` | Counts the words on the main screens (v1: 300, v2: 149) |
| `npm run eval`, `npm run eval:nutrition` | The evals above (real model calls) |

In development, Gemini responses are cached in `.ai-cache/` to save the free
quota; `npm run verify:fresh` clears it.

## Layout

- `app/`: the Next.js app (App Router). `app/actions.ts` handles every write: it checks who's signed in, talks to Supabase as that user, and calls Gemini on the server.
- `components/`: the UI, in the Line & Stone style (`app/globals.css`)
- `lib/ai/`: the recipe pipeline, nutrition tool calling, the USDA client, limits
- `lib/scale.ts`: scaling and units (tested in `tests/`)
- `supabase/migrations/`: tables and row-level security (owner-only on every table); `supabase/tests/rls_check.sql` proves it
- `evals/`: samples, eval runners, results
- `verify/`: the Playwright checks
- `notes/`: [what changed](notes/what-changed.md) · [interview one-pager](notes/interview-one-pager.md) · [decision log](notes/build-log.md) · [decisions](notes/decisions.md) · [security pass](notes/security-pass.md) · [user testing](notes/user-testing.md) ([v2 script](notes/user-testing-v2.md)) · [demo script](notes/demo-script.md)
