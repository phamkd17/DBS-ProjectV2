# Build log — Culinary Lab Book v1

Picks up from the proposal's decision log (`notes/process.md` in
`phamkd17/DBS-project_proposal`). Each entry has the decision, the student's
answer (quoted), and why.

---

## Nov 13 — Setup and scope

### B1. Where the build lives
- **Decision:** its own repo, `phamkd17/DBS-ProjectV1` (created by the student).

### B2. Core task for v1
- **Draft (agent):** paste a dictation → the app asks what it can't know →
  answer, or accept/edit a suggestion → recipe page (her words · recipe ·
  labeled why) that someone else can open and cook from.
- **Kept:** sign-in, verbatim capture, two Gemini passes, recipe page with
  source labels, sharing, eval script on the 3 real dictations.
- **Left out of v1:** dials UI and the five tastes (dials still appear as text),
  photos, function-calling tools, lab book of trials, Playwright test.

### B3. Who it's for, and how sharing works
- **Student:** "I want this to be an app where people can send recipe to each
  other. Or have a labbook of their own. It could be multi-user or single user."
- **Decision:** every user gets a private lab book. This replaces the proposal's
  PROPOSED "Clerk Organizations = families."
- **Options offered:** (1) link → save a copy, (2) send by email to an inbox,
  (3) both.
- **Student chose:** "Link → save a copy."
- **Why:** simplest to build, works for solo users, nothing to look up. Tradeoff
  accepted: anyone with the link can read that one recipe until the owner turns
  the link off.

### B4. Accounts
- Clerk app, Supabase project, and Vercel ↔ GitHub: already set up.
- Gemini key: still to create (AI Studio).

### B5. Safety before keys
- `.claude/settings.json` denies agent reads of `.env` / `.env.*`.
- `.env.example` lists the variable names; the student creates `.env.local`.

### B6. The deny rule in action
- The agent tried to run `cp .env.example .env.local` itself; the permission
  system **denied** it. The student created `.env.local` and pasted the keys
  themselves. The agent has never read the keys.

### B7. Talking points
- **Student:** "Can you also keep notes of what we are doing so I can speak
  about it."
- **Decision:** `notes/talking-points.md`, a running draft organized around the
  questions the course asks in class (tracing a request, identity/access, where
  API calls happen, the failing test, what the agent was stopped from doing).

## Nov 13 — First eval run

### B8. Model choice
- `npm run models` listed 12 Flash models. Agent recommended `gemini-3.8-flash`
  (newest full Flash; Lite models reason less well about missing steps), with
  `gemini-2.5-flash` as the fallback if the free-tier quota is too low.

### B9. First run failed with a 400, and the harness hid why
- The error said only "unavailable (400)", and the summary wrongly printed "All
  must-pass checks passed" even though nothing ran.
- **Fixes:** errors now carry Gemini's raw message (for logs and evals only,
  never shown to users); the summary reports run errors instead of a false pass;
  the `$schema` key is stripped from the JSON Schema sent to Gemini.
- **Real cause:** a typo in `.env.local` (`GEMINI_MODEL=GEMINI_MODEL=…`). Found
  by printing only the model value, never the keys.

### B10. First real eval: yogurt, prompt p1, gemini-3.8-flash (14/17)
- **Both must-pass checks passed:** it asked about the "10 in" container
  ("What brand or size…?") and flagged the missing cooling step ("Do you let the
  milk cool down…?", suggestion ≈110–115°F).
- **Missed:** it didn't ask the incubator *temperature* (it asked what kind of
  incubator instead), and it didn't ask fridge vs. freezer.
- **Real bug, the one the product promises can't happen:** the accepted suggestion
  "whole pasteurized milk" ended up inside an ingredient labeled **cook**. The
  110°F from a suggestion was labeled as the family's answer.
  One label per ingredient couldn't hold mixed sources.
- **Fix (prompt p2):** ingredients and steps get a `suggested_detail` field for
  the parts that came from a suggestion. Pass 2 must surface every accepted
  suggestion there or in a "suggested" why. A new must-pass check fails if a
  suggestion hides under a cook/family label.
- **Too slow:** ~12 minutes for two calls. Added a 90 s request timeout, timing
  per pass, and a `GEMINI_THINKING` setting to compare thinking levels.

## Nov 13 — Connecting the services

### B11. Clerk ↔ Supabase
- New Clerk app "Culinary Lab Book" (development keys, email sign-in).
- Clerk's Supabase integration activated, so session tokens carry
  `role: authenticated`. Clerk domain (public, not a secret):
  `https://loved-lionfish-7298.clerk.accounts.dev`
- Supabase → Authentication → Third-Party Auth → Clerk, using that domain.
  RLS reads the Clerk user id from `auth.jwt() ->> 'sub'`.

### B12. Supabase project + keys
- The student created a new Supabase project (`zsfkpztpdxcowqsjfylu`, free
  plan) and added Clerk under Third-Party Auth.
- `npm run check-env` validates `.env.local` without printing secrets: formats,
  doubled names, a service-role key used by mistake, and that the Clerk key's
  domain matches. All passed.

### B13. How migrations get applied
- **Options offered:** connect the Supabase MCP, or paste into the SQL Editor.
- **Student chose:** "Connect Supabase MCP."
- Scoped to this one project (`project_ref=…` in `.mcp.json`, committed; no
  secrets in it, since login is OAuth in the browser).

### B14. Migration applied + RLS verified (Nov 13)
- `/mcp` connected the **claude.ai Supabase connector** (account-wide), not
  the project-scoped server in `.mcp.json`. The agent only used project
  `zsfkpztpdxcowqsjfylu`. To do: switch to the scoped server for v2.
- Before applying: pinned `search_path` on the helper functions, and revoked
  anon EXECUTE on `save_shared_recipe` (Supabase grants it to anon by default).
- **RLS checks** (`supabase/tests/rls_check.sql`, rolled back): user A sees 1
  own dictation; **user B sees 0; signed-out visitor sees 0**. The owner's
  attempt to edit the transcript changed 0 rows. A signed-out visitor with the
  link gets the recipe, and with a wrong token gets nothing. User B's "save a
  copy" creates their own recipe with the transcript unchanged.
- **Security advisor:** 3 warnings, all that `get_shared_recipe` /
  `save_shared_recipe` are callable. That's intentional (they are the
  share-link door), and both require the token.

### B15. Model comparison on prompt p4 (all 3 dictations)
| Model | Score | Must-pass | Time |
|---|---|---|---|
| gemini-3.5-flash | 45/50 | all ✓ | ~20 s per pass |
| gemini-3.7-flash | — | — | every call 504 (timed out) |
| gemini-3.8-flash | 14/17 (p1, yogurt only) | ✓ | ~12 min, then 504s |
| gemini-2.5-flash | — | — | 404: closed to new users |
- p3 → p4 on 3.5-flash: 42/50 → 45/50. Pork soup questions went 5 → 7 (the
  scan step), and the mango contradiction is now asked. Still missed: where the
  green onions go, the number of parboils, tomatoes ≈ 5, kind of milk, fridge or
  freezer.
- **Student chose:** "gemini-3.5-flash" for v1. Why: it passed every must-pass
  check and is fast enough for someone waiting on a phone.

## Nov 13 — Screens + first run of the core task

### B16. Screens built (one commit each)
Home (lab book + empty state + signed-out landing) → New dictation → Dictation
page (Create recipe, with a loading state that says what's happening) →
Questions (answer / Use suggestion / leave blank) → Recipe page (labeled why,
"What the app changed", her words, Send panel) → Shared link page (read +
"Save to my lab book").

### B17. First run, by the student, on localhost
- **Student:** "done, it worked"
- Yogurt, 4 questions: cooling step (used suggestion → **Suggested**), brand
  and size (answered → **Family answer**, Dannon credited), incubator
  (suggestion), fridge or freeze (answered). All labels saved correctly.
- Timing: create recipe 35 s, finish recipe 13 s.
- Agent found in the logs: a dev warning on every page (data fetched without a
  placeholder during navigation). Fixed by adding a `loading.tsx` skeleton to
  each route.
- Share link not tried yet in this run.

### B18. Deployed (Nov 13)
- Vercel: https://dbs-project-v1-omega.vercel.app, with all 6 env vars set in Vercel.
- Signed-out checks on the live site: home ✓; `/new` and recipe pages →
  Clerk sign-in ✓ (non-browser requests get a 404); fake share token → "isn't
  shared anymore" ✓; `/.env.local` → 404 ✓.

### B19. Phone + share link test (student, live site)
- **Student:** "done, it worked on my phone." Signed in on the phone, read the
  recipe, made a link, opened it signed out, and saw the recipe without getting
  into the lab book.

## Nov 14 — Security review

### B20. `/security-review` on the whole app (d5c7577..HEAD)
- One reviewer agent searched for vulnerabilities, and a second agent checked
  each finding for false positives.
- **Finding (MEDIUM, confirmed by both; 7/10 confidence, so just under the
  skill's 8/10 reporting bar):** the UPDATE policy on `recipe_questions`
  only checked `owner_id`. A user who saved a copy of someone's shared recipe
  could learn the original recipe id (`copied_from`), re-point one of their own
  questions at it, and `save_shared_recipe` would copy that fake Q&A,
  labeled "Family answer", into every later recipient's lab book. The same gap
  existed for `recipes.dictation_id` (no new data exposed).
- **Fixed anyway** (`20261114010000_tighten_updates.sql`): column-level UPDATE
  grants (questions: answer fields only; recipes: generated content + sharing
  only), the UPDATE policy re-checks the parent owner, and both share functions
  only follow rows with the same owner.
- **Proved:** `supabase/tests/repoint_attack.sql`. Both attacks are now
  "permission denied"; normal answering, sharing, and saving a copy still work.
- From here on, work happens on branches (`refine-v1`), each with its own
  Vercel preview link, merged after review.

## Nov 14 — Lab book tabs

### B21. Ideas / Development / Finished
- **Student:** "I want to add tabs for Ideas, Development, and Finished
  Recipes." Then: "I want the ideas to be where i can attached quick notes,
  pictures, links. Development is were I actively work on developing a recipe.
  And the finished have different iterations and notes."
- **Pushback (once):** v1 is due Tuesday, and user testing plus the v2 plan
  still have to happen. Photos are the biggest piece (upload, storage, privacy
  rules).
- **Options offered:** all 3 tabs with photos in v2 / everything now / tabs now
  with the rest in v2.
- **Student chose:** "Tabs now, the rest in v2."
- **Built:** the home page has three tabs with counts. Ideas = words saved, no
  recipe yet. Development = recipe with questions waiting. Finished = ready.
  It opens on the tab where the work is, and each tab has its own empty state.
- **v2 headline:** Ideas get notes, photos, and links, plus "Start developing";
  Finished recipes get iterations (each trial: what changed, how it turned out).

## Nov 14 — Line & Stone + browser verification

### B22. Visual style
- **Student:** "can you use line and stone" (their Assignment 2 design system).
- Restyled every screen from the A2 tokens and components: Limestone, Plaster,
  Ink, Slate, Stone hairlines, Aegean for the one primary action, Instrument
  Serif + Jost, square corners, no shadows, underline tabs.
- Source labels kept their meaning: cook = ochre, food science = Cypress tint,
  suggested = Aegean tint, family answer = ink outline, not stated = dashed.

### B23. "Constantly review" against the design checklist
- **Student:** "Can you constantly review for the following requirements"
  (brief step 6 Verify + Design Requirements). Written into AGENTS.md as a
  standing rule.
- `npm run verify` (Playwright): runs the whole core task as a test user and
  takes screenshots at 390px and 1440px of 16 screens, an axe WCAG AA scan, a
  keyboard Tab pass, and a sideways-scroll check.
- **Caught by looking at the screenshots, not by the automated checks:** the
  first run passed every check, but the screenshots showed none of the colors
  or fonts. The dev server was serving stale CSS (Tailwind's cache, after a
  production build ran alongside it). Restarted it with a clean cache.
- **Review fixes:** placeholders looked like filled-in values ("Yogurt",
  "Grandma"), so they now read "e.g. …" in italic. The "Made with model ·
  prompt" line moved inside "Questions the app asked" (Simplicity).
- **Result:** 0 axe violations on all 16 screens, no sideways scroll at 390px,
  a visible focus style on every Tab stop.
- **Known, left:** Clerk's default avatar is purple (only for accounts without a
  photo).

### B24. Primary color: Scarlet
- **Student:** "Instead of agean blue, I want a scarlet red/ burgundy for the
  design template." Agent made `notes/design/red-swatches.html` (Scarlet →
  Oxblood, with contrast ratios). **Student:** "I am between scarlet and
  crimsom." Agent made `red-swatches-2.html` (5 steps). **Student chose:**
  "Scarlet-leaning": `#ae1f2e` (hover `#941a27`, pressed `#7a1620`), 6.4:1.
- Everything else stays Line & Stone. Terracotta errors still read as
  different from the Scarlet button.

### B25. Verify found two more real problems
- **Stale CSS, again:** the dev server ignores `globals.css` edits (a
  Tailwind/Turbopack cache issue). `npm run verify` now starts with a test
  that compares every color token in `globals.css` to the served CSS, and
  fails with "restart the dev server" if they differ.
- **Finished recipes couldn't be deleted** (only ideas could). Added "Delete
  this recipe" with a confirmation. The verify run now deletes its own
  recipe and checks that it's gone.
- Next's floating dev badge covered the Delete button at 390px (dev only),
  so the badge is now off (`devIndicators: false`).

## Nov 15 — Ideas you can create, and Move to

### B26. New ideas + moving between tabs
- **Student:** "Can you add a way for me to create new ideas a move them between
  ideas, development and finished."
- **Built:** "New idea" (title, optional note, optional link; photos still v2)
  → idea page (note, link opens in a new tab, "Add the cook's words" starts a
  dictation with the dish name filled in, Edit, Delete). A **Move to** row on
  every item (list, dictation page, recipe page). Creating a recipe moves it to
  Development and finishing moves it to Finished automatically; the user can
  move anything afterwards. Moving only reorganizes and never deletes anything.
- **Database** (`20261115000000_ideas_and_stages.sql`): `ideas` table with
  owner-only RLS; links must be http(s) (a check constraint, plus server
  validation); `dictations.stage`, where owners may update **only** `stage`
  (column grant). Her words stay blocked by the grant + trigger. Copies saved
  from a link land in Finished. Tested: owner moves ✓, transcript edit
  blocked ✓, `javascript:` link rejected ✓, another user sees/moves 0 ✓.
- **Verify found:** Move gave no feedback (now shows "Moving to …"). Other
  failures were test issues: Next keeps hidden copies of past pages, and its
  screen-reader route announcer still holds the old title, so checks now count
  only visible text inside `<main>`.
- **Hit the Gemini free-tier rate limit** after many verify runs. The app
  showed its designed state ("The recipe helper is busy right now. Try again in
  a minute.") with Try again. Verify now fails fast with that message instead
  of waiting 4 minutes.

### B27. Limit Gemini calls during testing
- **Student:** "Can you limit the API call to Gemini during testing?"
- **Built:** a dev-only response cache (`lib/ai/cache.ts`), keyed by model +
  prompt + transcript + answers + schema. The same request reuses the saved
  answer; anything new still calls Gemini. Off in production (the live site
  always calls the model) and off for evals (they measure the model).
- **Measured:** two verify runs in a row = **0 Gemini calls** (2 cache hits
  each), and each run took about 35 s instead of over a minute.
- `npm run verify:fresh` clears it, for when a test should use the real model.

### B28. One "New" button
- **Student:** "arent these two buttons do the same thing? Can you merge with
  the option to add dictation in the New button."
- **Built:** a single Scarlet **New** button (the one primary action) that
  opens **Idea** ("A note, link, or dish to try later") or **Dictation** ("The
  cook's words, to turn into a recipe"). It's a disclosure button with
  `aria-expanded`; outside click or Escape closes it and returns focus. The
  first-run "Add your first dictation" became secondary, so there's still one
  primary per screen.
- **Verify found:** the menu was cut off at 390px (anchored right while the
  button sits left on phones), and the ▾ rendered as a dot. Fixed (left-anchored
  on mobile, an SVG chevron). Keyboard test: Enter opens ✓, Tab reaches Idea ✓,
  Escape closes and returns focus ✓. Page waits now time out at 30 s.

### B29. Edit ideas; make the AI step deliberate
- **Student:** "Add a way to edit ideas. The crete recipe should be more
  highlighted because it uses AI to generate the receipe. We do not want to hit
  that as offten untile we are ready."
- **Edit ideas:** an "Edit idea" button under the title → `/i/[id]/edit`
  (same form; Save changes returns to the idea, Cancel goes back). Replaced
  the folded "Edit idea" box that was easy to miss.
- **AI step:** Create recipe is its own panel with a **Uses AI** badge (blue
  tint = from AI, same as "Suggested"), a plain explanation, and a required
  "Their words are complete. I'm ready." checkbox. The button ("Create recipe
  with AI") stays disabled until it's ticked. "Make the recipe with AI" on the
  questions page is marked the same way. The home card hint now says "Words
  saved" instead of "Create recipe", since tapping it only opens the page.
- **Verify:** the button is disabled before the tick ✓ and enabled after ✓;
  edit idea saves and shows the new note ✓; 0 axe violations.

### B30. Dictations become editable (product rule changed)
- **Student** (looking at a dictation): "I don't see edit option."
- **Options offered:** editable until the AI uses them (recommended) / lock the
  words, edit names only / always editable.
- **Student chose:** "Always editable." This replaces the proposal's
  "her words are never edited."
- **How it stays honest:** the database keeps the first version
  (`original_transcript`, shown as "See the original words") and stamps
  `edited_at` (the client can't forge either). A recipe made before an edit
  shows "Their words were edited on …, after this recipe was made, so the
  recipe may not match them anymore." The label reads "Their words · edited
  <date>" instead of "exactly as said".
- **Tested:** in the DB, the first version is kept across two edits ✓, forging
  the original is blocked ✓, another user edits 0 ✓. Verify edits words after
  the recipe exists: notice ✓, original kept ✓, 0 Gemini calls.

### B31. The AI recipe step only lives in Development
- **Student:** "Only have genearte Create Recipe with AI in the development tab."
- **Built:** in Ideas (or Finished, with no recipe yet) a dictation shows
  "Ready to develop it? · Move to Development" instead of the AI panel. Once
  it's in Development, the "Create recipe with AI" panel appears (still behind
  the "I'm ready" tick). **Enforced on the server too:** `createRecipe` refuses
  unless the dictation's stage is development.
- **Verify found:** the "no AI button in Ideas" check first passed on the
  *loading skeleton* (a false pass), so it now waits for the panel. A
  duplicate "Move to: Development" link sat under the big button and was hidden
  (Simplicity). 0 Gemini calls per run.

### B32. Edit in place, no separate page
- **Student:** "I want to be able to edit the title and description and cooks
  word all in the same page ... I don't want to click on the edit idea and open
  up a whole new page."
- **Built:** an **Edit** button turns the idea (title, note, link) or the
  dictation (cook's words, dish name, whose words) into fields **in the same
  spot**. Save changes / Cancel return to the view on the same URL, and focus
  goes back to Edit. The recipe page has "Edit their words" in place too. The
  separate `/edit` pages were removed.
- **Verify found:** the breadcrumb overlapped the edit box (a negative-margin
  spacing trick), and while editing there were two red buttons (Save + "Add the
  cook's words" or "Create recipe with AI"). Fixed: the next-step panel hides
  while editing, so Save is the only primary action. In-place save ✓, focus
  returns ✓, URL unchanged ✓.

### B33. Pencil icons, and "Idea notes" for everything in Ideas
- **Student:** "I want to be able to click on a small icon next to french onion
  soup and Change it. For all ideas it should have a Idea notes. It does not
  need the [Cook · Their words, exactly as said panel]."
- **Built:** a pencil right after every title (ideas and dictations). The title
  becomes a field in place; Enter saves, Escape cancels. Every item in Ideas
  shows **Idea notes** with its own pencil (for an idea: note + link; for a
  dictation in Ideas: its words). The cook's-words panel only appears once
  it's in Development, with the hint "When you move this to Development, these
  notes become the cook's words the AI reads." The big Edit button is gone.
  In-place Save is the secondary style, so the page's one primary stays the
  next step.
- **Verify found:** the title field was much smaller than the title, and long
  titles were cut off in a one-line box. Now it's the same serif size and wraps
  (a textarea where Enter saves). Rename ✓, notes ✓, focus returns to the
  pencil ✓, no cook panel in Ideas ✓.

### B34. Idea notes and the cook's words are separate
- **Student:** "Keep ideas note when it is move to develompent. Have a new
  setction for Cook Their words. If it doesn't have one have a way to add it."
- **Data model change:** ideas and dictations became **one kind of entry**
  (`dictations`: title, `notes` + `link`, optional `transcript`). Existing
  ideas were migrated over (stage and date kept). Adding words for the first
  time doesn't count as an "edit" (the trigger was updated).
- **Every entry page:** title (pencil) · **Idea notes** (pencil, kept in every
  stage, also on the recipe page) · **Cook · Their words**: the words with "Edit
  their words", or a dashed "No cook's words yet" box with **Add the cook's
  words** (in place). The AI step appears only in Development **and** once
  words exist; `createRecipe` refuses without words.
- "Add the cook's words" is the primary button in Development (it's the next
  step) and secondary in Ideas (where "Move to Development" is primary).
- **Verify:** an idea moved to Development keeps its notes ✓, shows "No cook's
  words yet" with no AI button ✓; adding words in place shows them and the AI
  panel ✓; notes still there ✓. 0 Gemini calls.

### B35. v2 plan drafted
- **Student:** "Can you generate V2 proposal with this: V2 will include pictures
  in the idea generation; better UIUX to streamline the workflow from idea
  generation to development to final recipes; iterations and the development
  with notes on how different parameters changes the dish; recipe description
  and the different variation of the same recipes with notes and dates."
- Draft in `notes/v2-plan.md`: each feature with what / why (evidence from
  interviews, this week's flow fixes, evals) / how / done-when, plus the AI
  angle (a labeled trial summary with its own eval), a schedule to Dec 1, and
  a cut order. It has a placeholder for real-user test findings.
- **Student added:** "V2 will include nutritional facts from the ingredients and
  the ability to scale different portions." Added as feature 5, with how vague
  amounts are handled (never invented; nutrition labeled an estimate),
  amounts as number + unit for code-based scaling, and a USDA tool-calling
  nutrition step. Placed in the schedule, first in the cut order.

### B36. Edit ingredient amounts on a recipe
- **Student:** "Please have a way that I can edit the quantity in the
  ingredients list for the recepie."
- **Built:** a pencil next to each amount on your own finished recipe; it edits
  in place (Enter saves, Escape cancels, focus returns to the pencil).
- **Honest labels:** a changed amount becomes **Family answer** (no longer the
  cook's), and the ingredient note keeps the history ("Changed from “1/2
  gallon” (Grandma) on Nov 15."). Clearing it marks it "Not stated". Shared
  links stay read-only (no pencils).
- **Bug avoided:** saving an amount doesn't bump the recipe's `updated_at`,
  which would have hidden the "words edited after this recipe was made" notice.
- **Verify:** edit → "Family answer" ✓, history note ✓, focus ✓, no pencils
  on the shared page ✓.

### B37. One pencil for the whole ingredient list
- **Student:** "I want only one edit button to edit all the ingredients list."
- **Built:** a single pencil next to the "Ingredients" heading (the per-row
  pencils are gone). It opens the whole list as one form: edit any amount or
  name, × to remove, "+ Add ingredient", then Save ingredients / Cancel (Escape
  works too).
- **Labels:** a changed amount → Family answer + "Changed from “…” (Grandma) on
  …"; a renamed item → "Renamed from …"; an added one → Family answer + "Added on
  …"; a removed one → "Removed “…” (Grandma) on …" in "What the app changed".
  Shared links stay read-only.
- **Verify found:** at 390px the side-by-side boxes cut off names ("1 small
  contain…"). On phones each ingredient now stacks (name full width, amount
  below); wider screens keep the table. Change ✓, add ✓, remove ✓, focus
  returns ✓, no per-row pencils ✓.

### B38. A calmer recipe: sources behind a switch, why and dials behind icons
- **Student:** "Can you remove the cook, family answer, and suggested? In
  addition can you make a small Science icon that if the user clicks on it
  explains the food science and Adjust to taste as another icon where the user
  can expand if they want. Having everything shown is too busy." Then: "Only show
  the icon if they are relevant."
- **Pushback (once):** the labels are the proposal's differentiator and the
  AI-focus honesty promise. **Options offered:** hide them behind one "Show
  sources" switch / remove them entirely. **Student chose:** "Hidden, one 'Show
  sources' switch." Her quotes: **behind the Science icon** (her reason first,
  then the science).
- **Built:** the recipe shows only amounts, items, and instructions. A **Show
  sources** switch (`role="switch"`) reveals the labels, answer details, edit
  history, and "What the app changed" (`.src-only` + `[data-sources]`). Each
  step has a **flask** icon (Why it works: "Grandma's reason" → "The science")
  and a **sliders** icon (Adjust to taste), each only if there's real content
  (blank entries don't count). They sit at the end of the step's first line;
  `aria-expanded`, and solid ink when open.
- **Verify found:** stale CSS again. The guard only compared colors, so it now
  checks every custom rule in globals.css too. The icons first sat on their own
  line (big gaps), so they moved inline. Labels hidden by default ✓, science
  opens ✓, dials open ✓, Show sources reveals labels ✓.

## Nov 15 — Review and merge `refine-v1`

### B39. `/security-review` on the branch (origin/main...refine-v1)
- **Result: no findings** at or above the reporting bar. The reviewer agent
  checked: the dictations column grants + owner-only UPDATE policy (owner_id,
  copied_from, original_transcript, edited_at can't be changed); the
  edit-tracking trigger; the ideas → dictations migration (keeps each row's
  owner); share functions don't expose `notes`, `link`, or
  `original_transcript`; every server action goes through `requireUser()` +
  RLS, so tampered ids only reach your own rows; links are http(s) only (server
  check + DB constraint), with no `javascript:`; the dev-only AI cache is off in
  production, its file names are hashes (no path traversal), and keys include
  the full input (no cross-user leaks).
- Below the bar (not fixed): malformed `rows` JSON could make
  `updateIngredients` throw (a robustness issue only); the unused `ideas` table
  is still granted but fully owner-only.
- The Vercel preview build of the branch passed. Merged via a pull request.

### B40. Merged and live; user testing script
- PR #1 (`refine-v1` → `main`) merged. Vercel production deploy ✅. The live
  site serves the Scarlet accent (`--color-ls-accent:#ae1f2e`), the landing page
  loads, and signed-out `/ideas/new` → sign-in (307).
- **Student:** "write the user testing script while we wait." Draft in
  `notes/user-testing.md`: who (cousin, aunt, a new person), a read-aloud intro
  (think aloud, I won't help), 5 tasks worded without button names, what to
  watch for in each, after-task questions, a notes template, and the yogurt
  dictation to text.

### B41. Landing eyebrow
- **Student:** "A lab book for family recipes can you change to a lab book for
  receipe development." Now reads "A lab book for recipe development". Verify ✓.
- Landing paragraph updated to match the app (words are editable now; labels
  are behind Show sources). **Options offered:** A workflow / B short and plain /
  C lab-book voice. **Student chose:** "A: The workflow."
- **Student:** "When it's ready, send it to someone else to cook or save it for
  future use. The sending is only an option." Last sentence updated to their
  wording.

### B42. First-run: "Save an idea"
- **Student:** "Add Save an idea" (on the empty lab book's "Start with one dish").
- Added a **Save an idea** button (→ /ideas/new) before "Add your first
  dictation", both secondary (New stays the one primary). Reworded the
  paragraph (agent draft) to mention ideas and drop "keeps their words exactly",
  which is no longer true. Checked with a brand-new test account: 390/1440
  screenshots, 0 axe violations, button goes to /ideas/new.

### B43. First-run: two cards
- **Student:** "Can the first landing page have a different cards for Idea and
  have a similar explanation?"
- The empty lab book now shows "Start with one dish" with two matching cards:
  **Start with an idea** (Save an idea) and **Start with the cook's words** (Add
  the cook's words), side by side on wide screens and stacked on phones.
  Agent-drafted copy. Empty test account at 390/1440 ✓, 0 axe violations.

### B44. Ask the cook for ingredients and detailed steps
- **Student:** "Change this to have the cook dictate how they would make the
  dishes. If possible have ingredients and detailed steps dictated. The AI will
  format it into repeatable recipes."
- The empty "Their words" box now says "Have the cook dictate how they make the
  dish: the ingredients, then each step in detail. The AI will format it into a
  recipe anyone can repeat." The add-words hint asks the cook to talk through
  the ingredients and each step. Verify ✓.
- **Student:** "update in all places." The same ask (ingredients, then each step
  in detail; the AI formats it into a repeatable recipe) is now on the New
  dictation page intro, the dictation form tip, and the first-run "Start with the
  cook's words" card. Dropped "Their words are saved exactly as they are" (no
  longer true). Verify ✓ + empty-account check ✓.

### B45. The cook's words are added only in Development
- **Student:** "only have add cooks word in the development section."
- In Ideas, an entry shows title, Idea notes, and "Ready to develop it? · Move
  to Development" ("…to add the cook's words and create the recipe with AI").
  No cook's-words box. In Development, the words section appears (Add the cook's
  words → then the AI step). Words that already exist still show in any tab.
- To match, **New → Dictation now creates the entry in Development** (adding
  words is Development work). Verify ✓: no words box in Ideas, and a new dictation
  lands in Development with the AI panel.

### B46. New headline (the one-liner evolved)
- **Student:** "It is an app to track culinary inspiration, provides a platform
  for quickly developing recipes/iterations via voice/ai, and a place to store
  the recipes with incorporating food science."
- **Options offered:** A three verbs / B from inspiration to recipe / C your
  culinary lab. **Student chose:** B. The landing headline and page description
  are now "From inspiration to recipe: develop dishes by voice and AI, with the
  food science built in." Added `text-balance`, because verify showed "in."
  alone on the last line at 1440px. AGENTS.md records the change from the
  proposal's one-liner.
- **Student:** "update both." The v2 plan opens with "What Culinary Lab Book is"
  (new headline + the student's description), and its v1 summary matches the
  current flow. Talking points §1 now gives the one-liner, the current core task,
  and "how the one-liner evolved"; §2 adds the shift from family recipes to
  recipe development.

## Nov 16 — User feedback → v2 plan

### B47. First user feedback
- **Student:** "The feedback was it was text heavy so it was a lot of reading
  to understand what the different tabs are. v2 should have a read me or
  instructions on using the app. In addition, a way to add more pictures, a way
  to categorize the recipes would be nice too."
- Added to `notes/v2-plan.md` under "From real users" (who: left for the
  student to fill in), and v2 changes: #2 moves to first priority with a "How
  it works" guide, a header "?", a README, and less text (one line per screen,
  icons + progress line); #1 photos extend to recipes and trials (gallery,
  cover photo); new #6 categories (multi-tag, filter, AI-suggested but never
  auto-applied). Schedule and cut order updated; the guide + less text aren't
  cuttable.
- **Student:** "Cousin was the tester." Filled in the v2 plan's "From real users."
- **Student (cousin's session):** "They took a while to read the intro page.
  After they created an Idea they didn't know what to do next. They didn't know
  how to create multiple ideas." Added as "Where they got stuck" (1–3), each
  mapped to a v2 #2 fix: a shorter landing page with a how-it-works picture; a
  "Saved to Ideas" message plus one next step after saving; "Save and add
  another" and a + New idea button on the Ideas tab and idea pages. New done-when:
  saves three ideas in a row without help.

### B48. v2 plan finished
- **Student:** "Finish the V2 plan." The student removed the draft note
  themselves. Cleanup: "testers" → "my cousin" (one tester); removed the
  leftover placeholders; replaced the stale "polish from testers (to fill in)"
  line; the schedule marks testing done (Nov 15–16, cousin); split the run-on #2
  "Done when" into three checks; tidied the open questions.

---

# v2 (Nov 20 → Dec 1)

## Nov 20 — v2 repo

### V1. A new repo for v2
- **Student:** "I need to create a new repository for projectV2… I want to
  continue building off this session."
- **Options offered:** copy V1 with its history / copy the code with fresh
  history. **Student chose:** "Copy V1 with its history." The new repo is
  `phamkd17/DBS-ProjectV2` (public, like V1), with all v1 commits and a
  **`v1` tag** at the submitted state. This satisfies the brief's "commits that
  show your work since v1" (`git log v1..main`).
- **Options offered:** new Vercel + new Supabase / new Vercel, share V1's
  database. **Student chose:** "New Vercel, share V1's database."
  Consequence: **v2 migrations must be additive** so v1's live site keeps
  working (rule added to AGENTS.md).
- Safety: the `v1` remote's push URL is disabled in this folder.
- Started `notes/what-changed.md` (a brief requirement).

### V2. v2 live URL + issues
- Vercel project for v2: https://dbs-project-v2.vercel.app (same 6 env vars,
  same Clerk app and DB). Smoke test: home ✓, signed-out → sign-in ✓,
  `.env.local` 404 ✓, signed-in lab book loads ✓.
- v2 brief step 1: the plan became **GitHub issues #1–#15**, ordered with the
  cousin's stuck points first (#1–#4), then the required security work (#5
  rate limit + token cap, #6 security pass), then the features (#7 photos, #8
  categories, #9 iterations + AI eval, #10 variations, #11 scaling, #12 prompt
  p5, #13 progress line, #14 nutrition, labeled cut-first), then #15 What
  Changed + demo prep. Labels: stuck-point, security, feature, ai, polish,
  docs, cut-first. **Student:** "Create them in this order."

## Nov 20 — Issues #1–#4: where my cousin got stuck (branch `stuck-points`)

### V3. Stuck points fixed
- **Student:** "yes" (start with #1–#4 on one branch); "Be sure to commit often."
- **Baseline first:** `npm run words` counts visible words on the main screens:
  v1 = landing 81, empty lab book 99, new idea 34, new dictation 86 (**300**).
- **#1:** the landing page is the headline + `HowItWorks` (3 steps, icons) + one
  button, with no paragraph.
- **#2:** `createIdea` → `/d/[id]?saved=1` → `SavedBanner` ("✓ Saved to Ideas" +
  **Add another idea** as the one primary; "Move to Development" drops to
  secondary). The flag is stripped from the URL, so it shows once.
- **#3:** **Save and add another** (`intent=another`) → a fresh form with "Saved
  “X” to Ideas. Add the next one." (a key resets the form); **+ New idea** on the
  Ideas tab and on idea pages.
- **#4:** a **?** in the header opens a native `<dialog>` (Escape closes,
  focus returns); one-line tab hints and empty states; shorter intros and AI
  copy; dropped duplicate tips; README "How to use it". After: landing 50,
  empty lab book 39, new idea 25, new dictation 32 (**146**, under half).
- **Verify** covers each one (the dialog opens/closes with focus return; Saved
  banner; shown once; add-another clears the form; + New idea), 0 axe
  violations at 390/1440. Test fixes: exact name matching (#2 contains #1's
  name; the rename step), and cleanup of the second idea. `npm run verify` now
  runs only `verify.spec.ts`; the word count is `npm run words`.
- Renamed the V1 remote to `v1-repo` (the name "v1" clashed with the tag).
- **Student:** "I also want an option to be able to type it in." Every place
  that asks for the cook's words now says **type or dictate**. That pushed the
  main screens to 154 words (over the ≤150 target), so the New dictation intro
  was trimmed back to 149.
- **Student:** "Mention typing, mention that it makes recipe development easy."
  **Options offered:** A keeps the opening / B leads with easy / C shortest.
  **Student chose:** A: "From inspiration to recipe: type or dictate your dish,
  and AI makes recipe development easy, with the food science built in."
  Also updated AGENTS.md, the v2 plan, and the talking points.
- **Student:** "the text is too big. i want to minimize scrolling." The landing
  headline is now 2rem / 4xl / 5xl (phone / tablet / laptop), was 2.5rem / 7xl,
  with tighter spacing and more compact steps on small screens. Measured: the
  button is fully on screen at 390×844, 375×667, 768×1024, 1280×720, and
  1440×900 (0px scroll except 19px of bottom padding on the 375×667 phone).
- **Student:** "Are you able to add tabs at the top that people can always
  navigate between Ideas, Development and Finished. I don't like finished,
  what's any word?" **Options offered:** Recipes / Cookbook / Perfected /
  Library. **Student chose:** "Recipes." The label is renamed everywhere; the
  stored stage stays `finished` (shared DB with v1). `TopTabs` in the header
  (signed in) marks the open section (`aria-current`). The home page now always
  redirects to an explicit `?tab=`. The in-page tab bar was removed (it's in the
  header now), and the counts moved into the hint ("Ideas · 12 · …"). Verify ✓
  at 390/1440.
- Streamlined the start buttons (the student found New, Save an idea, and Add the
  cook's words redundant). Chosen: one button per tab. The first-run screen is
  now the heading + steps only; the extra + New idea next to the hint is gone.
  Tests point to the right tab for each button. Verify ✓; an empty account
  shows exactly one start link.
- Creating an idea felt indirect (tab → button → separate page). **Options:**
  quick-add box / clickable step cards / "+ New" in the header. **Chosen:**
  quick-add. `quickAddIdea` saves just the name (no redirect); the box resets
  and keeps focus, and a status line confirms it. The Ideas tab's "+ New idea"
  button is gone (the box replaces it); the full form (`/ideas/new`) is still
  reachable from New ▾ on Recipes. Verify ✓: empty Enter error, item appears,
  box clears and keeps focus, cleanup.
- Recipes can be added by hand in the same format as AI recipes.
  `createManualRecipe` saves an entry (stage finished) + a ready recipe
  (`model: "manual"`; everything labeled as the cook's, i.e. "Whose recipe?"; a
  why note → a cook-sourced why, so the science icon shows "<cook>'s reason").
  If the recipe insert fails, the entry is removed (no half-saved rows).
  `/recipes/new` form: rows for ingredients and steps, "+ Why it works" per
  step; errors clear when you edit that part; ids via useId (no hydration
  mismatch). The Recipes tab's button is now **+ New recipe**; the unused New
  menu was removed. Hand-typed recipes hide the cook's-words section. Verify ✓
  (errors, save, format, no words section, delete).
- A way to quit the AI questions. **Options:** both / save only / discard only.
  **Chosen:** both. `saveAnswersForLater` saves the non-empty answers (no AI
  call) → `/?tab=development`; untouched questions stay open. `discardDraft`
  deletes a draft recipe (questions cascade; a ready recipe can't be
  discarded this way) → back to the entry, where Create recipe shows again.
  "Save for later" submits the questions form via `form` + `formAction`.
  Verify ✓: the answer persists after save; after discard the draft URL is gone
  and the recipe can be recreated (dev cache, 0 Gemini calls).

## Nov 21 — Delete the cook's words; no original versions
- Delete their words: `deleteWords` sets the transcript to null; the entry, idea
  notes, and recipe stay. Not offered on the AI questions page (pass 2 needs
  the words). Confirm dialog. Edit comes before Delete when they wrap.
- The student doesn't need original versions kept. The trigger now never keeps
  `original_transcript`, sets `edited_at` on edit, and clears it on delete;
  existing originals were cleared (migrations `20261121000000`,
  `20261121010000`). The column stays (additive rule; v1 reads it and shows
  nothing). Removed "See the original words" and the "first version is kept"
  note. AGENTS.md rule 1 updated.
- Tested in the DB (rolled back): no copy after an edit, everything gone after a
  delete, another user deletes 0. Verify ✓.
- Saving the cook's words empty now deletes them (it used to be an error).
  `updateDictation` sets the transcript to null when empty, except while a draft
  has open AI questions ("The AI questions still need these words…"). The edit
  hint says clearing deletes. Verify ✓ for both cases.

## Nov 21 — Write the recipe yourself from Development
- "Or write the recipe yourself, no AI" under the AI panel and in the no-words
  box links to `/recipes/new?from=<id>`. The page loads the entry through RLS
  and prefills name, cook, and notes. `createManualRecipe` with `dictation_id`
  checks ownership, refuses if a recipe already exists (unless it failed),
  moves the entry to Recipes, and rolls the stage back if the recipe insert
  fails. A manual recipe shows the cook's words section only if words exist.
  Verify ✓.
- Shortcut (student's request): Enter in an ingredient field or a step adds a
  row right below and focuses it (Ingredient on phones, Amount at 640px+, the
  first field on screen). It doesn't submit the form, and it ignores Enter
  while an IME is composing. Shift+Enter is a new line in a step. A hint line
  sits under each heading. Verify ✓ (Enter adds row 3 with focus, no submit;
  Shift+Enter keeps one step).

## Nov 21 — Sections in the Recipes tab (issue #8, first part)
- Student's call: several sections per recipe, their own list (create/delete).
- Migration `20261121020000_sections.sql` (additive; v1 never reads it):
  `sections` (name 1–40, unique per owner ignoring case) and `entry_sections`
  (entry ↔ section). Owner-only RLS; inserting a link checks that **both** the
  entry and the section are yours (the Nov 14 re-pointing lesson). No UPDATE
  grant at all; anon gets nothing. Tested in the DB (rolled back): duplicate
  name blocked, another user sees 0, can't link into someone else's entry
  (42501), can't delete theirs, update and anon blocked, deleting a section
  keeps the entry and removes its links.
- Links hang off the entry (`dictations`), not the recipe, so they survive
  re-creating a recipe. Shared copies don't carry sections (they're personal).
- UI: Recipes tab filter chips (`?section=<id>`, `aria-current`), section names
  on each card; on a Recipes item, toggle chips (`aria-pressed`, optimistic)
  + "+ New section" (adds it and puts the recipe in it); `/sections` to add,
  count, and delete (confirm: the recipes stay). The starter list is offered
  only when you have no sections, so deleted ones never come back on their own.
  Chips are Ink when on, so Scarlet stays the one primary.
- Verify ✓ (axe clean at 390/1440). Fixed after the screenshot review: an
  "Added to …" line stayed on screen after the chip was toggled off, so it was removed.
- Still open in #8: search by title, AI-suggested sections.

## Nov 21 — Sections become Tags, with a type-to-add box
- Student's call after I suggested it: "tag" fits several-per-recipe, and typing
  scales better than a wall of chips. Labels, route (`/tags`), query param
  (`?tag=`), and code names changed. The tables keep their names
  (`sections`, `entry_sections`): no migration, nothing for v1 to notice.
- `TagPicker`: tags on the recipe are Ink chips with ×. One input: Enter adds.
  `tagEntry` reuses your tag with that name (any case) or makes a new one, then
  links it. Your other tags are listed below and narrow as you type; tap to add.
  With no tags yet, the starter names are offered (tapping one makes it).
  Optimistic updates; `aria-busy` while saving.
- Bug found by verify: removing a tag right after adding it sent its temporary
  id and failed. `untagEntry` now goes by name (the server looks the tag up).
- Verify ✓ (axe clean): type to add, Enter, focus stays, no duplicate in any
  case, ×, matching tags, saved after reload, filter, delete keeps the recipe.
  Cleaned leftover test tags and recipes from failed runs (verify names only).
- All tags (student's pick): `/tags` now lists each tag as a region with its
  recipes (one embedded query: tags → links → entries → recipes, all under
  RLS), linking to the recipe (or the entry if it has none). "Edit tags" links
  are now "All tags". Verify ✓ (the tag's region lists the recipe; an unused
  tag says "No recipes yet").

## Nov 27 — Photos on ideas (issue #7, first part)
- Student's request: add an idea as text, a photo, or both.
- Storage: a **private** `photos` bucket (2MB cap, JPEG/PNG/WebP only). Files
  live at `<user id>/<entry id>/<random>`; Storage RLS only allows your own
  folder (read, add, delete; no update). `entry_photos` records them; its insert
  policy checks the entry is yours and the path starts with your folder for
  that entry (`starts_with`, not LIKE, because Clerk ids contain `_`). Tested
  in the DB (rolled back): own folder ok; another user's folder, entry, or a
  `_`-wildcard path blocked; another user sees 0 files; anon sees nothing.
- Photos are shown with **1-hour signed URLs** made on the server, never public
  links. Not shared through recipe links.
- Phone photos are 3–12MB, but server actions are capped at 1MB. The browser
  shrinks each photo (longest side 1600px, JPEG under 900KB, keeps rotation)
  before upload. The server checks the real file bytes (magic numbers), not
  the name. "Not a photo" gives a friendly error. HEIC on desktop Chrome can't
  be decoded, so it gets the same message.
- Deleting a photo or an entry deletes the files too (`deletePhotos`), so
  nothing is left in Storage. Checked after verify: 0 files, 0 rows left.
- Quick-add: the camera button opens the picker (camera on phones), shows a
  preview with "Remove photo", and Enter or Add saves. A photo-only idea is
  called "Photo idea" everywhere. Up to 6 photos per idea.
- Verify ✓ (axe clean). Screenshot review: photos looked blank because the
  shot was taken before they loaded, so verify now waits until each image has
  really loaded (naturalWidth > 0). That also proves the signed URLs work.
  Cleaned up old verify test ideas.
- Student: zoom in on tap instead of opening a new tab, and don't crop
  thumbnails. The viewer is a native `<dialog>` (like the "?" guide): Escape,
  a tap outside, or × closes it, and focus returns to the thumbnail.
  Previous/Next and the arrow keys move between photos. The photo fits the
  screen (`object-contain`, max 100dvh minus the bars). Thumbnails changed
  from `object-cover` to `object-contain` on Plaster. Verify adds a tall
  portrait photo and covers open, arrows, Next, Escape, focus return, and no
  new tab. Axe clean.
- Student didn't like the empty bars from `object-contain` in square boxes.
  Thumbnails now keep each photo's own shape: the same max height (176px on
  phones, 224px wider), width auto, and the border hugs the photo. The list
  thumbnail is max 64×96. On a narrow photo the overlaid × covered half of it,
  so Delete moved below each photo as a text button. Verify ✓, axe clean.

## Nov 27 — "Kitchen notes"
- The student didn't like the cook's-words wording and picked **Kitchen notes**
  from four options. Recipe development = dictate or paste rough
  instructions. Renamed in every UI string, error message, confirm dialog, and
  the AI step ("The kitchen notes are complete. I'm ready."). The COOK badge was
  dropped from the empty box heading. It stays on the notes themselves and on
  recipe parts, where it's the source label (rule 4).
- `KitchenNotesTip` (draft): "include amounts (2 cups flour, 1 tsp salt) and as
  much detail as you can: times, temperatures, what it should look like." It
  shows in the empty box and under the field label (`aria-describedby`). The
  placeholder example now has amounts and temperatures.
- Code names (`transcript`, `DictationEditor`) and the AI prompt are unchanged;
  reframing the prompt is #12 and needs an eval run.
- The page title "Kitchen notes" repeated the field label, so it's now "New
  kitchen notes". Verify ✓, axe clean.
- "Idea notes" → **Inspiration** (my suggestion, the student's call): the
  heading, pencil ("Edit inspiration"), field labels, and empty state ("Nothing
  yet. Tap the pencil to note what inspired it."). Errors that meant the
  transcript now say "kitchen notes". The `notes` column is unchanged.
- Tip trimmed at the student's request: "include amounts and as much detail as
  you can, like times and temperatures. The more detail, the better the recipe."
  Verify ✓.
- Grammar pass on the tip (student's request): "Tip: Include amounts and as
  much detail as you can, such as cooking times and temperatures. The more
  detail, the better the recipe."
- Quick-add now has an always-visible Inspiration textarea (the student's pick
  of three) saved to `notes` with the idea. Enter in the name still saves; Enter
  in the inspiration box is a new line. An idea with only inspiration is
  "Untitled idea". The box clears after saving and keeps what you typed on an
  error. Verify ✓ (saved with the idea and shown in the list), axe clean.
- Compact list rows (the student's pick of three): removed the per-row `MoveTo`
  (moving is on `/d` and `/r`). Name text-2xl → text-xl, padding pt-4/pb-1 +
  a MoveTo line → py-3, preview 2 lines → 1 (truncate), thumbnail max 48×80,
  and tags on their own line in Recipes. Each row is about half as tall. Verify
  updated: rows have no Move buttons, and an idea moves from its own page.
  Axe clean.
- No date on list rows (the item page still has it). The meta line only shows
  when there's a cook, "from a link", or "has a link".
- List thumbnails zoom in: the viewer moved into `components/PhotoViewer.tsx`
  (`usePhotoViewer`, `ZoomThumb`), shared with the idea page. The thumbnail is
  its own button next to the row link (not nested inside it), and it opens all
  of that item's photos. Verify: tapping it opens "Photo 1 of 1", the URL is
  unchanged, and Escape returns focus to the thumbnail.
- The student disliked the magnifying-glass cursor, so it's `cursor-pointer`
  everywhere.
- Photo viewer: a tap anywhere closes it, even on the photo (the student's
  request). Taps on the Previous, Next, and × buttons are excluded with
  `closest("button")`. Verify ✓ (clicking the photo closes it).
- Compact idea page (the student's request). Section gap 32 → 20px, title
  5xl → 4xl on phones, and the "Saved …" date moved onto the breadcrumb line.
  Inspiration padding is tighter. Photos are max 112px tall (144px wider) with
  a dashed camera tile to add more. The text "Add a photo" link only shows
  when there are none. The AI panels are p-4 with 2xl headings, and Move to +
  Delete share one footer line. At 390px: 1205 → 857px (idea with photos),
  1231 → 962px (Development, no notes). With a photo's Delete just above, the
  footer button now says "Delete idea" so the two aren't confused. Verify ✓,
  axe clean.
- Compact recipe page. Section gap 40 → 24px. Title 5xl/6xl → 4xl/5xl.
  Ingredients/Steps/Changes headings 3xl → 2xl. Step rows py-5 → py-3 with a
  2xl number. Show sources sits right above the title (gap 40 → 8px). The Send
  panel is p-4 with a 2xl heading. The kitchen-notes buttons show "Edit" and
  "Delete" (the accessible names stay "Edit/Delete kitchen notes" and contain
  the visible text), so they fit on one line on the idea page too. Footer:
  Move to + "Delete recipe" (was "Delete this recipe"). The same RecipeView
  serves shared links, so they're compact too. At 390px: 2967 → 2534px. Verify
  ✓, axe clean.
- List rows (the student's request): tags and the cook sit on the name's line in
  the eyebrow style (max half the width, truncated). The separate tags line
  (15px Ink) and meta line are gone, leaving two lines and three styles: serif
  name, eyebrow label, muted preview. Verify ✓.
- Tab header (the student's example of "too much going on": a huge "Your lab
  book" plus a mixed Ink/muted "Recipes · 2 · Ready to cook…" line). The h1 is
  now the tab's name (4xl/5xl) with the start button beside it. Removed the
  count/description line and the `blurb` text. Verify ✓.

## Nov 27 — One font: Figtree
- The student felt the condensed Instrument Serif and geometric Jost conflicted.
  Previewed six pairings, then eight one-font options (static HTML in
  `notes/design/`, screenshotted to check the fonts load). The student liked
  Inter, then Manrope and Figtree. I recommended one font, not two similar sans
  together, and Figtree for reading steps on a phone. The student chose it.
- `next/font` loads Figtree only. Both tokens (`--font-ls-serif`,
  `--font-ls-sans`) point to it, so headings keep one class. `.font-ls-serif`
  sets semibold and -0.015em tracking. Clerk's appearance font is updated too.
  AGENTS.md style rule updated.
- Restarted the dev server with a clean `.next` (globals.css changed; the
  stale-CSS guard passed). Verify ✓: 44 screens, axe clean at 390/1440, and the
  landing page still fits one screen.

## Nov 27 — "Show sources" removed
- Student: "I do not need it." I pushed back once. Removing it also hides the
  "Suggested" tag, which is the visible form of rules 3–4 and part of the AI
  honesty story. I offered to keep only that tag. The student chose removing
  the switch and all labels.
- `SourcesScope` keeps `data-sources="hidden"` with no switch, so `.src-only`
  content (labels, legend, history notes, "what the app changed") never shows.
  The labels stay in the recipe JSON (pipeline, evals, shared copies
  unchanged), so restoring them is a one-component change. AGENTS.md rule 4
  notes the change. Verify updated: no switch, edits saved, labels hidden.
  Axe clean.

## Nov 27 — Compact Development page
- Found in the screenshot review: after the Figtree switch, text that used
  `font-ls-serif` for a "reading" style (the kitchen notes, quotes in Why it
  works, the questions' blockquote) became **semibold**, because
  `.font-ls-serif` now means heading. Those are now plain 17px (quotes keep
  italic).
- Kitchen notes: `ClampText` shows 6 lines plus "Show all" / "Show less"
  (`aria-expanded`), only when the text overflows. The header is now just
  "Kitchen notes" (was "…, exactly as written").
- Empty Inspiration is one line ("INSPIRATION  Nothing yet  ✎"). With no
  photos, "Add a photo" sits on the Photos heading line. The breadcrumb drops
  "Saved" so it fits on one line.
- At 390px: 1658 → 1226px (with long notes), and 1231 → 995px with no notes.
  Verify ✓ (Show all/less), axe clean.

## Nov 28 — Compact recipe body (branch `compact-recipe`)
- PR 16 merged and live (Vercel ✓). `/security-review` before the merge found
  no issues at confidence ≥ 8; the live `photos` bucket is private. v1 still
  loads.
- The student asked for a more compact recipe. Title 4xl/5xl → 3xl/4xl;
  Ingredients/Steps headings 2xl → xl; ingredient rows py-3 → py-2; step rows
  py-3 → py-2 with gap 4 → 3; the step number is 17px on the first text line
  (was a 2xl numeral). At 390px: 2534 → 2272px (2967 before any compaction).
  Verify ✓, axe clean.
- Recipe page (the student: "too busy"): Inspiration, Photos, Kitchen notes
  (with Edit/Delete) and "Questions the app asked" now sit inside one native
  `<details>` ("Notes from Ideas and Development"), closed by default. Tags
  and Send stay outside. The "edited after this recipe was made" warning stays
  at the top. At 390px: 2272 → 1999px. Verify: an `openNotes()` helper opens
  it before editing; idea notes are hidden until opened. Axe clean.

## Nov 28 — Correction: Figtree wasn't showing locally
- The student said headings and items looked too similar. Computed styles
  showed weight 400 in the **system font**: the dev server was still serving
  the old CSS (Instrument Serif/Jost variables, which no longer exist), so
  everything fell back to the system font, and the semibold heading rule was
  missing. My Nov 27 "verified" screenshots were of that fallback; I didn't
  catch it. The stale-CSS guard only compared color tokens and selectors.
- Production was fine: Vercel builds fresh, and its CSS has the Figtree tokens
  and the 600 weight (checked with curl).
- Fix: stopped the server and waited for the port to free before clearing
  `.next` (last time the old process may have rewritten it), then restarted.
  The guard now also compares every `--font-ls-*` token.
- Recipe section headings 2xl semibold (24px) vs 17px regular items, so they
  read as headings. Verify ✓, axe clean.

## Nov 28 — Dish photo
- Migration `20261128000000_dish_photo.sql` (additive): `entry_photos.kind`
  ('idea' default | 'dish') and a partial unique index for one dish photo per
  entry. The existing RLS and Storage policies (own entry, own folder) apply
  unchanged.
- `setDishPhoto` checks the entry under RLS, deletes the old dish photo (files
  too), and saves the new one with kind 'dish'. The 6-photo limit in
  `addPhoto` counts only 'idea' photos. The idea page and the folded notes
  show only 'idea' photos. The list thumbnail prefers the dish photo.
- `RecipeView` takes an `aside`: a flex row with the title + ingredients and
  the photo (112px wide on phones, 224px wider; max 176/288px tall, its own
  shape). Empty: a dashed "Add dish photo" tile. Shared links don't show it
  (a recipient can't sign the owner's file).
- Verify: add (tall photo), loads, zoom, Change replaces it (still one), Remove
  brings back the tile. Axe clean.
- Wrap (the student's request): the photo is a `float-right` (`w-fit`, max
  112/224px) inside a `flow-root`. Each ingredient row is `flow-root`, so rows
  beside the photo narrow and their lines stop at it, and rows below it run
  full width. The list's outer borders moved onto the first/last row
  (`border-t-ls-ink` / `border-b-ls-ink`, since Tailwind v4's `divide-y`
  uses border-bottom). Change/Remove live in the viewer's bottom bar
  (`usePhotoViewer(photos, actions)`). Tapping the photo opens it large with
  them. Verify: they're absent until the photo is tapped. Fixed a race in the
  test (waits for the new photo's src before Remove). Axe clean.

## Nov 28 — Crop photos; ingredient notes; science vs adjustments
- Cropping (react-easy-crop 6, MIT, free). `PhotoCropper` is a native dialog
  with shape radios (Original = the photo's own ratio, Square 1, Wide 4:3,
  Tall 3:4), drag, and a zoom slider. `cropPhoto` cuts the area on a canvas
  and shrinks it like any upload (≤1600px, ≤900KB JPEG). A new dish photo
  opens the cropper first (after checking the browser can decode it). "Crop"
  in the photo's view re-crops the saved photo: it's loaded with
  `crossOrigin="anonymous"` from the signed URL (Supabase Storage allows CORS),
  so this cuts down the saved version, not the original. Verify: Square saves
  ~1:1 and re-crop to Wide saves ~4:3 (checked by naturalWidth/Height).
- Ingredient notes (`IngredientNote`) hide behind an icon. Notes matching a
  taste pattern ("to taste", "less", "optional", "prefer"…) get the sliders
  and a blue "Adjust to taste:" panel; others get a plain note icon. The flask
  stays only on steps (food science).
- Panels: "Why it works" = Cypress tint + green rule; "Adjust to taste" = blue
  tint + blue rule (existing `src-science` / `src-suggested` tokens). Axe
  clean.
- "Show all notes" (the student's request): `AllNotesProvider` holds
  `{all, gen}`. Each note uses `useFollowAll()`, so it follows every flip but
  can still be toggled by hand. A step's Why and Adjust can now be open
  together. The switch shows only when `recipeHasNotes()`.
- The student didn't like the blue/green, so all note panels are muted: a 1px
  `ls-rule` left rule, no tint, a plain Adjust list, and the open icon is a
  light `ink/8%` square instead of solid Ink.
- The switch moved onto the breadcrumb line (the student asked; I suggested
  dropping the recipe name from the breadcrumb, since it's the title right
  below, so both fit on a phone). Label: "All notes". Shared links keep their
  own switch above the recipe. Verify ✓ (opens all, closes all), axe clean.
- Tags, mobile-app style (the student's request: less space, like tagging in
  phone apps). The chips are 32px tall (Ink when set, with a 28px ×). The row
  ends in a dashed "+ Tag" chip that turns into a 144px box in the row
  (autofocus; Enter adds and stays open; Escape or tapping away empty closes
  it and focus returns to "+ Tag"). The hint and suggestions show only while
  it's open. No Add button. The tags block went from ~250px to ~60px when not
  editing. Verify: the box is hidden until "+ Tag", then the existing tag flow
  runs. Axe clean.
- Removed the "All tags" link from a recipe's Tags (the student's request). The
  Tags page is still one tap away from the Recipes tab filter row. Verify ✓.
- Send (the student picked "one line" over a Share icon at the top): an
  eyebrow and a compact Make a link (min-h-10). With the link on: "Send · link
  on", Send… (`navigator.share`, falling back to copy), Copy link, Turn off,
  the URL as a small read-only line (sr-only label "Private link"), and one
  short sentence. ~190px → ~50px.
- Tags vs the rows below (the student's request): Notes + Send are wrapped as
  one block with `pt-4` above, and Send has only a bottom rule, so there's no
  doubled line between them. Verify ✓, axe clean.

## Nov 28 — PR for compact-recipe
- /security-review on the branch (fresh subagent): no findings ≥ 8. PR opened; merge waits for the student.

## Nov 28 — AI limits (#5, branch `ai-limits`)
- Migration `20261128010000_ai_calls.sql`: one row per real Gemini call. RLS
  is owner-only; the grants are select plus `insert (kind)` only, so the
  client can't set `owner_id` or backdate `created_at`, and there's no
  update/delete (you can't erase your history). Tested as two users (rolled
  back): own rows only; backdating, inserting as someone else, delete, and
  update all blocked (42501); B sees 0 of A's; anon blocked.
- `lib/ai/limits.ts` `recordAiCall()`: counts your rows in the last 24h and
  1h; over 50/day or 20/hour it throws `AiLimitError` with "You can make more
  in about N minutes/hours. Your kitchen notes are saved." Otherwise it records
  the call. Limits can be set with `AI_LIMIT_PER_HOUR` / `AI_LIMIT_PER_DAY`.
- `generate()` runs it as `beforeCall` after a dev-cache miss and before the
  network call, so cache hits (verify runs) don't count, and over the limit
  there is no Gemini call. Retries of one call count once.
- Token cap: `maxOutputTokens` 16,384 on every call (`GEMINI_MAX_OUTPUT_TOKENS`
  overrides). A `MAX_TOKENS` finish gives "The recipe came out too long…".
  Input was already capped (notes ≤ 20,000 chars, answers ≤ 2,000).
- Proof: `npm run verify:limits` uses its own Clerk test user, fills the hour
  through the REST API with that user's token (RLS applies), then tries Create
  recipe with AI. The message shows, the URL is unchanged, and the server log
  has `createRecipe … 332ms` with no "[ai] calling Gemini". After the main
  verify, `ai_calls` held only that user's 20 rows; the main user had none
  (cache hits), so another user isn't affected.

## Nov 28 — Security pass (#6)
- Checklist run: 27/27 server actions check the user; 8/8 tables have RLS
  (live DB query); bucket private; no keys in git; `.env*` deny rule present.
- Fresh-session review (a new agent with no context, whole project,
  read-only): no findings at confidence ≥ 7. Two low notes, both fixed:
  retries now count toward the AI limit, and the whole prompt is capped at
  80k chars.
- My own check found the v1 tables still had Supabase's default grants (anon
  CRUD blocked by RLS; TRUNCATE etc.). Migration
  `20261128020000_tighten_v1_grants.sql` revokes them. Verify passes, and the
  v1/v2 live sites still load.
- Write-up: `notes/security-pass.md`.

## Nov 28 — Edit the instructions (branch `edit-instructions`)
- "Steps" → **Instructions** (the recipe page, shared view, and the hand-typed
  recipe form). `EditableSteps` works like the ingredient editor: one pencil,
  edit everything, Save/Cancel, Escape, focus back on the pencil. Per step:
  the text, each Why it works (a cook's reason shows its quote), each Adjust
  to taste as setting → effect, + Why it works / + Adjust to taste / remove,
  + Add step / remove step.
- `updateSteps`: RLS read of your own recipe; at most 60 steps and 8 notes
  each, with length limits. Unchanged notes keep their original object
  (source and quote); changed or new ones become `user_answer`. A step with
  notes but no text is an error, and at least one step must remain.
  `from_answers` is kept. `updated_at` isn't bumped.
- The ingredient editor's hint no longer mentions "Family answer" (labels
  aren't shown since Nov 27).
- Verify: edit step 1, add Why + Adjust on step 2, save, open both icons, then
  remove step 1's Why. Axe clean.
- More space between Tags and the Notes/Send block (pt-4 → pt-10, the student's request). Verify ✓.
- Hand-typed recipe form (the student's request): each step has a list of
  Why it works notes and Adjust to taste pairs, with + buttons and × to
  remove (the old single "+ Why it works" couldn't be closed again). New
  boxes autofocus. `createManualRecipe` accepts `why` as a string (older) or
  an array, plus `dials`, all saved as the cook's own (source `cook`). The
  Adjust to taste boxes wrap onto two lines on phones (`basis-32`) in both
  editors. Verify: add/close a second Why, add an Adjust; the saved recipe
  shows both icons.

## Nov 28 — Recipe parts
- From the student's own recipe document (D - 2.0 Flan.docx): ingredients
  grouped by component (Egg Mixture, Milk, Caramel Sauce), and directions with
  one general step and then one section per component.
- Data: an optional `section` string on each ingredient and step in the
  recipe JSON. It isn't in the AI's output schema, so prompts and evals are
  unchanged and older recipes have none. Helpers in `lib/types.ts`:
  `partsOf`, `groupByPart` (ingredients: no-part first, then by first
  appearance, order kept within each part), and `runsByPart` (steps: never
  reordered; a new run when the part changes; numbering continues).
- View: part headings are small uppercase Ink h3s (distinct from the 24px
  section headings and the 17px items).
- Editing: `PartsBar` names the parts (chips, "+ Part", Enter adds, Escape
  closes only that box), and `PartSelect` appears on each row once there are
  parts. New rows (Enter or + Add) start in the same part as the row above.
  Removing a part leaves its rows with no part. Used in the hand-typed form,
  the ingredient editor, and the instructions editor. `createManualRecipe`,
  `updateIngredients`, and `updateSteps` save `section` (≤60 chars) or leave
  it out.
- Verify: a flan with Caramel sauce/Custard. Enter inherits the part; the
  saved recipe has the headings in both lists; the preheat step comes first;
  moving "water" to Custard in the editor works. Axe clean.
- Renamed parts → **Components** in the UI (the stored field stays `section`).
  The student found the dropdown slow (two taps), so `PartSelect` is now a
  `radiogroup` of small chips (None + each component; Ink when chosen): one
  tap. Rows are also shorter than with the full-width select. Adding a
  component is one tap on "+ Component" (the box is focused) and Enter. Verify
  updated (radio chips), axe clean.
- Bulk move (the student's pick of three): once there are components, each
  row has a checkbox before its chips. With any ticked, a sticky
  `BulkMoveBar` ("Move N to: None · A · B · Clear") moves them all in one tap
  and clears the selection. In the hand-typed form (ingredients and steps
  separately) and both recipe editors. Verify: tick 2, move to Custard, both
  set, bar gone; move back.
- Overlap fix (from the student's screenshot): the ingredient editor's box
  ran under the floated dish photo. The form is now `clear-both`, so it starts
  below the photo while the heading stays beside it. Verify asserts the form's
  top is at or below the photo tile's bottom.
- Component headings: 19px semibold Ink (was 12px uppercase), with items and step text at 16px (was 17px), so Ingredients (24) > component (19) > items (16). Space between components 12 → 24px. Verify ✓, axe clean.
- Bulk move polish (the student's screenshots): the checkbox moved to the row's left edge (`RowCheck`, beside the step number) in all three editors. The Move bar moved from sticky-bottom (the browser's own bars covered it) to fixed at the top of the screen like a phone's selection bar, so ticking never shifts the list. Items and steps under a component heading are indented (ml-4) in the recipe view. Verify ✓, axe clean.
- Component headings: 19px medium in Slate (`font-ls-sans`, so not the forced 600 of `font-ls-serif`). Section headings are 24px semibold Ink. The student's pick of three. Axe clean.

## Nov 28 — Prompt p5: components (part of #12)
- Schema: optional `section` on Ingredient and Step, described for the model
  ("in the cook's words; "" for a one-part dish and for general steps").
- Prompt rule 8 (shared by both passes): use components only when the dish has
  separately prepared parts; the same name on that part's ingredients and
  steps; "" for preheating/assembling/baking/serving; never reorder to group
  (the order rule wins). PROMPT_VERSION p4 → p5. No eval answers pasted in.
- New eval checks (not must): components match between ingredients and steps
  (all samples, draft and final), and the yogurt (one pot) gets no
  components.
- `npm run eval` (gemini-3.5-flash, 6 calls): **52/55, all must-pass**. On
  the same 50 checks as p4: **47/50 vs 45/50**. Still missed: where the green
  onions go (soup), which kind of milk and fridge vs freezer (yogurt). The
  model used components sensibly: tomato-tofu → Tofu / Tomato Sauce, the soup
  → Rice, yogurt → none. Saved as
  `evals/results/2026-11-28T02-57-38-324Z_p5_gemini-3.5-flash.json`.
- Still open in #12: reframe the prompt from "families preserve recipes" to
  recipe development, and a flan dictation as a 4th sample (needs the
  student's own dictation, verbatim).
- Verify with the new prompt made real calls (cache miss). One check was too
  broad ("removed ingredient" matched a step that mentions sugar), so it's now
  scoped to the Ingredients region.

## Nov 28 — Lines and buttons
- Double line in Instructions (the student's screenshot): runs each drew top
  and bottom lines. Now every ingredient group and step run has the same
  indented dark top/bottom lines, with light dividers between. A step run
  without a heading that follows another run drops its top line, so the two
  share one line.
- Red: Save ingredients/instructions are primary (the one red action while
  editing); Make a link and Send… are secondary. Removed the extra line above
  Move to.
- Lines beside the dish photo (the student's screenshot): the list's own top/bottom borders ran under the float and touched the photo, while row dividers (flow-root rows) stopped short. The dark top/bottom lines are now on the first/last row (`border-t-ls-ink`/`border-b-ls-ink`), so every line stops the same way, and rows below the photo still run full width. Verify ✓.
- Even row spacing (the student's screenshot: more space under the text than over it). Cause: `space-y` (Tailwind v4 adds margin-bottom to every child but the last) still reserved space for hidden note panels and hidden source details, and the 44px icon buttons made rows taller. Fix: rows use `flex flex-col gap` (display:none children take no space), and the icons sit on the first text line with negative margins (-my-2.5 ingredients, -my-[9px] steps), so they don't add height. Ingredients and steps now have equal space above and below. Verify ✓, axe clean.

## Nov 28 — Iterations: the trial log (#9, branch `iterations`)
- Migration `20261128030000_trials.sql`: `trials` (entry, `tried_on` date,
  `changed` ≤1000, `result` ≤2000). Owner-only RLS; the insert checks the entry
  is yours; the only column grant for update is (tried_on, changed, result),
  so a trial can't be re-pointed. Tested as two users (rolled back): own only,
  B can't add to A's entry (42501; a first test wrongly showed "allowed"
  because B's select returned 0 rows, so it was re-run with A's id captured),
  B can't edit or delete A's, re-pointing blocked, anon blocked.
- `saveTrial` (new or edit) / `deleteTrial`. A valid date is required, plus
  "what changed" or "how it turned out".
- `TrialLog` on the recipe page below Instructions: "Trials N" with + Log a
  trial. The form has a date (today by default), what you changed (chips from
  the recipe's own dial settings, one tap appends), and how it turned out.
  Trials are oldest first, side by side: a sideways scroll-snap row on phones
  (85% cards so the next one peeks), two columns wider. Edit in place or
  delete (confirm).
- Verify: an empty trial is refused; log 2 (one via an adjustment chip);
  date order; edit; delete. Axe clean.
- Not yet: the AI summary of trials and its eval (#9's AI part), and photos on
  trials.

## Nov 28 — Iterations as recipe versions (replaces the trial log)
- The student: manual only, no suggestion chips; each iteration is a slightly
  different recipe with its own notes. Migration
  `20261128040000_iterations.sql` drops the unmerged `trials` (test data
  only) and adds `iterations` (entry, `made_on`, `notes` ≤5000, `recipe`
  jsonb ≤200 KB). recipe = null is the original's notes row (a partial unique
  index allows one). Owner-only RLS; the insert checks the entry; update
  grant is (made_on, notes, recipe) only. Tested as two users (rolled back):
  own only, B can't add/edit/delete A's, re-pointing and a second original
  row blocked, anon blocked.
- Actions: `createIteration` copies the viewed version's recipe JSON and
  redirects to `?it=<id>`; `saveIterationNotes` (original → upsert the null
  row); `deleteIteration` (never the original). `updateIngredients` /
  `updateSteps` take an `iterationId` and read/write through
  `loadRecipeJson`/`saveRecipeJson`, so the pencils edit whichever version is
  shown.
- Page: `?it=` picks the version. `IterationBar` (above the title):
  "1 · Nov 27  2 · Nov 28  + New iteration", then the current iteration's
  date and notes with a pencil (and × for non-original). Shared links and the
  AI show the original. Tags, dish photo, and notes from Ideas/Development
  belong to the dish (shared by all iterations).
- Verify: notes on 1; + New iteration; change an amount in 2; notes on 2; the
  original is unchanged; delete 2. Axe clean.
- Iterations rework (the student's request): the breadcrumb row is now the
  iteration control: an outlined "Iteration N · Nov 28 ⌄" button (closed by
  default) plus All notes. Open, it shows the chips (1 → `?it=original`),
  + New iteration, Iteration summary, and this iteration's date/notes. No
  `?it` = the latest (`pickIteration`); `lib/iterations.ts` shares
  `loadIterations` with the new `/r/[id]/iterations` summary page (newest
  first, each with Open). Tests updated: the "moved to Recipes" checks no
  longer use the breadcrumb (they use Move to).
- Clickability: a `Chevron` SVG (rotates when open). The notes `<details>`
  shows Show/Hide via `group-open`, and the iteration control is outlined
  like a dropdown. Verify ✓, axe clean.

## Nov 28 — Logo
- Bigger wordmark (22px phones / 30px wider), then a logo explored in rounds of
  static HTML sheets (`notes/design/logo-options*.html`, screenshotted): 12
  first ideas → notebook-with-flask variations (L1–L8) → the solid cover (L8)
  with other icons → mortar and pestle (M1–M8) → pestle designs (P1–P8) →
  skinnier clubs (P4a–c). The student picked **P4c**.
- `components/Logo.tsx` (inline SVG, aria-hidden; the link text is the name)
  sits in the header at 36/44px. `app/icon.svg` is the browser-tab icon (Next
  file convention), with heavier strokes for 16px; the default `favicon.ico`
  was removed. On phones the header stays on one line (nowrap, Sign in px-2).
  Verify ✓, axe clean.

## Nov 28 — Nutrition estimate with tool calling (#14)
- The AI focus asks for "models… with tools, and evals". Nutrition facts were
  already a v2 plan item, so the tool is a **USDA FoodData Central** lookup.
- `lib/ai/usda.ts`: `searchFood(query)` → up to 5 generic foods (Foundation,
  SR Legacy, Survey/FNDDS; no brands) with nutrients per 100 g and USDA's own
  portion weights ("1 cup = 244 g"). Key from `USDA_API_KEY` in a header
  (DEMO_KEY fallback: only ~10 lookups an hour). Cached in memory, and on disk
  outside production (also during evals: USDA is a reference table, caching it
  doesn't change what the model sees).
- `lib/ai/nutrition.ts`: Gemini function calling with `search_food` and
  `report_nutrition` (mode ANY, so every turn is a tool call; the last of 5
  rounds may only report). The model sends back each ingredient's fdc_id,
  grams, and how it got the grams. **The server** checks every fdc_id came
  from a search this session (otherwise "couldn't match it") and grams are
  0–10 kg, then does all the math. Each real Gemini round is one AI request
  toward the per-user limit (`ai_calls.kind = 'nutrition'`, migration
  `20261128050000`). Only ingredients and steps are sent (no title, no notes).
- Stored in the recipe JSON as `nutrition` (so each iteration has its own),
  with the ingredient list it was made from; edits make it "out of date".
- Page: a folded **Nutrition** row above the notes, with "≈ N kcal a serving"
  visible when closed; inside, a per-serving grid, servings labeled Suggested
  when the AI picked them, "How it was counted" (each ingredient → USDA food,
  linked, grams and how), and what wasn't counted and why.
- Eval `npm run eval:nutrition`: 3 recipes with hand-worked answers (yogurt,
  flan, tomato soup). Must-pass: no made-up fdc_id, every ingredient counted or
  skipped, no-amount / removed / no-calorie items skipped. Also: each match is
  the right kind of food, grams within 35%, total kcal within 20–25%, servings
  labeled right. n1 yogurt: 8/8, but 4 rounds (it re-searched milk), so n2
  asks for every search in the first turn and a report as soon as each fits.
- With a real USDA key (3,600 lookups an hour): n3 on `gemini-3.5-flash`
  scored 32/34 (both misses were my check looking for "sugar" at the start of
  "1 cup sugar"), but took **112–292 s** a recipe. Even "say hi" took 26–36 s,
  and the model returned 503 "high demand". `gemini-3.5-flash-lite` scored
  **34/34 twice in 2–4 s**, so nutrition defaults to it (`NUTRITION_MODEL`
  overrides) with LOW thinking. Recipes still use 3.5-flash.
- The verify screenshots showed what the eval missed: lite wrote its working
  out into `grams_basis` ("…wait, 1 cup = 244 g… let's use 1952 g") and
  reported grams that disagreed with it. n4 asks for one short line and 2–4
  word reasons; two new eval checks (short explanations; grams agree with the
  explanation, multiplying "a × b"). n4: **40/40**, must-pass 10/10.
- Still visible on the verify recipe: 1/2 gallon milk as 1,816 g (≈ 1,952 g),
  about 7% low; within the eval's 35% grams tolerance. Labeled an estimate,
  with the working shown.
- Student asks (Nov 28): remove an estimate; show the serving size in grams or
  cups. **Remove estimate** sits beside Estimate again. n5: the AI reports a
  serving as a kitchen measure and what the whole dish weighs; the app
  divides (asked for a serving's grams directly, it called a 1-cup serving
  the whole 1,945 g batch). "Count the water" made it count water as an
  ingredient, so the rule became "what the dish would weigh on a kitchen
  scale". Eval adds a short-measure check and servings × serving ≈ the dish:
  **46/46 three runs in a row**. Soup still comes out light (1,170–1,250 g vs
  ~1,750 g), just inside ±35%.

## Nov 28 — Adjust servings (scale the recipe)
- The student chose "scale the whole recipe" (over nutrition-only, or saving
  as an iteration). `components/Scale.tsx`: `ScaleProvider` + "Serves − 8 +"
  under the title; starts from the estimate's servings (labeled Suggested
  when the AI picked them); without an estimate it's a batch size (¼×–4×).
  Display only: nothing is saved; Reset goes back; also on shared links.
- `lib/scale.ts`: scales the leading number (fractions, mixed numbers,
  ranges, ½-style characters) and weights in parentheses ("1 can (14 oz)" →
  "2 cans (28 oz)"; "(9-inch)" is left alone); kitchen fractions under 10;
  small amounts move to smaller spoons (1/3 cup × ½ → 2 2/3 tbsp); cup/cups
  agree with the number. Instructions aren't scaled (a note says so).
- The nutrition panel follows: "makes N" and the whole-recipe calories scale;
  a serving stays the same size.
- Bug found by verify: resetting the scale by remounting the page section
  closed the Nutrition panel right after Estimate; it now resets in place.


## Nov 28 — Units: Volume · Grams · Both

- Student asked for a switch to show amounts as volume, grams, or both. It sits under
  the Ingredients heading, quiet (13px text buttons, the chosen one underlined).
- The grams come from the nutrition estimate (each ingredient's USDA-based weight), so
  the switch only appears when there's an estimate made from the current ingredients.
  Ingredients the estimate didn't weigh, and amounts already in grams, stay as written.
  Both reads "1,816 g (1/2 gallon) whole milk": grams first, the volume in parentheses
  (student). Grams follow the servings scale. Labeled "Units:"; **Grams is the default** (student);
  a different choice is remembered on the device.
- After an ingredient edit the estimate is out of date; the switch first disappeared
  (student asked why). Now ingredients that didn't change keep their grams and edited
  ones show as written until "Estimate again".
- Amounts written as a weight ("5.3 to 6 oz") show only grams in Both: there's no
  volume to put in parentheses (student pointed it out).
- Skipped ingredients had no grams (vanilla: "optional, negligible calories"). Prompt
  n6: every skipped entry also gives the weight of its amount, only for Units, never
  counted. The first wording, with a water example, made the model count water; and it
  still did about half the time, so the app now moves any matched food with no
  nutrients (water, ice) to "Not counted" itself. Eval: two new checks (the soup's
  skipped water has ≈ 946 g; no weight made up for "salt, to taste"); must-pass 10/10
  on three runs, 49–50/50 overall (misses: a short explanation giving per-tbsp grams).
- A serving's weight sits at the right of the Units line, under Serves (student):
  "252 g (1 cup) a serving", following Units. It stays the same when you scale.
- Weights update by themselves (student's pick, over a manual "Estimate again" link):
  saving ingredients that no longer match the estimate re-runs it in the background
  ("Updating weights and nutrition…" under the heading). Only on recipes that already
  have an estimate; one AI call per such save, through the same limits. Checked on the
  student's yogurt recipe: 1 tsp vanilla = 4 g.
- Fully automatic (student, Nov 28: "when the recipes generate, have both weight and
  volume"). The recipe page estimates by itself when there's no estimate yet (a new AI
  or typed recipe), when the ingredients changed, or when the estimate is from before
  weights (< n6). Once per ingredient list, so a failure doesn't loop. "Remove estimate"
  now also turns this off for that recipe (`nutrition_off`); "Estimate nutrition" turns
  it back on. Units default changed to **Both** (student).
- "More cohesive" (student): tried the weight under the stepper, then a panel under the
  Ingredients heading; the student liked neither. Picked a cookbook-style facts line
  under the recipe title: "Serves − 8 +   Per serving: 252 g (1 cup) · ≈ 182 kcal"
  ("per serving", not "each", was clearer). Units stays under the Ingredients heading.
  Even space title → servings → Ingredients (a hidden legend was adding 12px; the header
  is now a flex column with a gap). Verify measures the two gaps at 390 and 1440.
- No dangling "·" on a phone when "≈ 182 kcal" wraps (student): the dot goes before each
  fact and the row is shifted past a clipped left edge, so a fact that starts a line
  loses its dot. Verify checks for stray dots at 390 and 1440.
- Recipes written in grams kept the cook's volume in the note ("15 g", note "1 tbsp"),
  so Volume and Both had nothing to show (student). Now the measure is read back out of
  the note (`volumeFromNote`: "1/2 cup", "Equivalent to 3 egg yolks" → 3): Both shows
  "15 g (1 tbsp) Bourbon", Volume "1 tbsp Bourbon", Grams as before. A note that's only
  the measure is hidden in Both and Volume (it would repeat). Notes that aren't a
  measure ("let it come to room temperature") are left alone.
- Both in the amount, as the cook types them (student: "I tend to have both volume and
  grams"): "15 g (1 tbsp)", "1/2 cup (100 g)", "100 g / 1/2 cup", "3 (45 g)". The cook's
  grams win over the estimate's. "1 can (14 oz)" is a can size, not grams, and stays.
  All the rules are one pure function (`showAmount` in `lib/scale.ts`) with unit tests:
  `npm test` (`tests/scale.test.ts`).
- Amounts written only in grams, with no measure anywhere ("2 g vanilla"): prompt n7 asks
  the estimate for a kitchen measure; shown with "≈" because it's the AI's conversion, not
  the cook's: "2 g (≈ 1/2 tsp)". The cook's own volume always wins. The model also offered
  measures for amounts that already were one ("1/2 gallon" → "8 cups"), so the server keeps
  a measure only for gram amounts, and only if it looks like one (a number, a unit, short).
  First wording gave vanilla but not milk (its only example was small); "for EVERY amount…
  large or small" fixed it. Eval: new custard case (the student's recipe, in grams);
  73 checks, must-pass 12/12 on three runs (72, 73, 73). Older estimates redo themselves
  only for recipes with a gram-only amount.
- Matching an estimate line to an ingredient: exact "amount item" first, then the
  closest line containing the ingredient's name (`lib/grams.ts`).
