# Fair demo script (Dec 1)

> About 3 minutes, live on dbs-project-v2.vercel.app. Show it on my phone
> (390px is what it's built for) or on the laptop with the phone as a backup.
> *Draft, for me to rehearse and edit.* Bold = what I click.

## Before the fair (setup checklist)

- [ ] **Laptop and phone signed in** to my demo lab book (not the test account).
- [ ] **Ready-made items** in that lab book, so nothing depends on waiting. One
  dish only, yogurt (decided Nov 28):
  - an **Idea** with a photo (e.g. "Honey yogurt", a photo of a batch)
  - a **Development** item with the yogurt dictation already in (made live in section 2)
  - a **finished yogurt recipe made ahead**, with a **dish photo** and **2
    iterations** with dated notes from my real batches (e.g. 8 hours: mild and
    thin; 12 hours with less sugar: tangier and thicker). It's also the backup
    if the AI is slow.
- [ ] **Open every demo recipe once the day before.** Older nutrition estimates
  redo themselves the first time a recipe opens, and that uses AI requests.
  After that, each one shows "Per serving: … g · ≈ … kcal" right away.
- [ ] **Units on Both** on the laptop and the phone (it's the default; the
  device remembers if I changed it).
- [ ] **AI budget:** each account gets 20 AI requests an hour. One new recipe
  is about 4: 2 for the recipe and about 2 for nutrition. If people will try it
  on my laptop, raise `AI_LIMIT_PER_HOUR` in Vercel for the day; Gemini's free
  tier is still the real limit.
- [ ] One fresh tab on **Ideas**, one on the yogurt **Development** item.
- [ ] Wi-Fi checked; phone hotspot as a backup.
- [ ] Gemini quota: don't run `npm run verify:fresh` or evals that morning.
- [ ] Backup if the AI is slow or rate-limited: the finished recipe is already
  there ("here's one it made earlier").

## The script

### 0. Hook (15 s)

> "This is Culinary Lab Book, a lab notebook for developing recipes. Start from
> an idea, dictate rough kitchen notes, and AI turns them into a real recipe,
> asking only what it can't know."

### 1. Ideas: capture inspiration (20 s)

- On **Ideas**, type "Miso caramel" in the quick-add, tap the **camera**, pick
  a photo, press **Enter**.
- > "Inspiration is often a photo. One step: name, photo, what inspired me.
  > My cousin got stuck here in v1, so it's now a single box."

### 2. Development: rough notes → AI recipe (55 s)

- Open the yogurt item in **Development**. Point at the kitchen notes:
  > "These are my grandma's words, dictated with the phone keyboard: they
  > ramble, have mistakes, and skip steps."
- Tick **"The kitchen notes are complete"** → **Create recipe with AI**.
- While it works (about 20 s):
  > "Two passes on Gemini Flash. The first pass reads every sentence and lists
  > what a first-time cook couldn't figure out. The rule is: never invent an
  > amount. Ask instead."
- On the questions: point at the **"10 in" container** question.
  > "It caught that '10 in' is a misheard brand, and asked which yogurt, which
  > is the whole secret of the recipe. If nobody knows, I can accept a
  > suggestion, and it stays marked as a suggestion."
- Answer one, accept one suggestion, **Make the recipe with AI**.

### 3. The recipe and its nutrition (40 s)

- The recipe opens. Under the Ingredients heading, "Updating weights and
  nutrition…" runs for a few seconds; then point at the line under the title:
  **Serves − 8 +   Per serving: 252 g (1 cup) · ≈ 182 kcal**.
  > "Nobody pressed a button. The AI uses the USDA food database as a tool: it
  > picks a food and a weight for each ingredient, and the app does the math,
  > so the AI can't make up a number."
- Every ingredient reads **1,816 g (1/2 gallon) milk**. Tap **+** a few times:
  > "Grams for a scale, cups for everyone else, and every amount follows the
  > servings."
- Open **Nutrition → How it was counted**: every ingredient links to its USDA
  entry.
- If there's time: the **flask** (why it works) and **sliders** (8 hours
  milder, 12 hours tangier). "The food science is one tap away."

### 4. Iterations: the "lab" part (25 s)

- Switch to the **yogurt I made earlier** (dish photo).
- Tap **Iteration 2 ▾** → **Iteration summary**.
  > "Every time I make it, I make a new iteration: a copy I tweak, with notes.
  > The first batch sat 8 hours and came out mild; 12 hours with less sugar made
  > it tangier and thicker. When I changed the sugar, the weights and nutrition
  > updated by themselves."

### 5. Close: how I know it works (25 s)

> "Because the focus was AI, I measured it with two evals. One runs real
> dictations and checks the AI never invents an amount. The other checks the
> nutrition against recipes I worked out by hand. Every must-pass check passes.
> Want to try it?"

(The numbers are in "If someone asks…": recipe eval 47/50, up from 45; nutrition
eval 73 checks with every must-pass passing three runs in a row.)

## If someone asks…

| Question | Short answer |
|---|---|
| How do you stop the AI making things up? | Hard rules (never invent an amount; quote the cook exactly), and an eval that checks every recipe for invented numbers and fake quotes. Unknowns become questions. For nutrition, the AI only picks foods and grams; the server rejects any food that didn't come from a USDA search, or a weight over 10 kg. |
| How good are the evals? | Recipe eval: 47 of 50 checks, up from 45 with the old prompt, every must-pass passing. Nutrition eval: 4 recipes I worked out by hand from USDA values (including my custard, written in grams), 73 checks, every must-pass passing three runs in a row. |
| How accurate are the calories? | Within about 20–25% of totals I worked out by hand on the eval recipes. The weak spot: a soup's finished weight comes out light (about 1,200 g against about 1,750 g), so its serving weight is low. |
| Why tool calling, not just asking the AI for calories? | Models guess numbers. USDA has the real ones. The AI does what it's good at (matching "1 can sweetened condensed milk" to a food and a weight); the app does the math. |
| Why Gemini? Which models? | Free tier, fast enough: I compared models with the same eval. For recipes, 3.8 Flash timed out and 3.5 Flash passed. For nutrition, 3.5 Flash took minutes and was often "busy"; Flash-Lite passes the same eval in about 3 seconds. |
| What did user testing change? | My cousin got stuck three times in v1 (long intro, no next step after an idea, no way to add more). All three are fixed, and the main screens went from 300 to 149 words. In the v2 test, a new person liked the AI's questions and the weight-and-volume conversions most; what's still hard is seeing how a recipe develops without me explaining it, which is next. |
| Is my data private? | Every table only shows your own rows (database rules, not just the app). Photos are private files with short-lived links. Shared recipes go out only through a link you can turn off. |
| What happens if the AI is busy? | A clear message and your notes are saved; the limit says when you can try again. If the nutrition update fails, the recipe is still saved, and it says why. |
| Can it show grams and cups? | Yes: Volume, Grams, or Both. If my recipe already has both ("15 g (1 tbsp)"), it uses mine; if it only has grams, the AI suggests a measure, marked "≈": "2 g (≈ 1/2 tsp) vanilla". |
| What's next? | My own flan dictation as a fourth eval sample, and better finished weights for soups and stews. |

## Rehearsal notes

- Time it twice with a stopwatch; cut the flask and sliders from section 3 if over 3:15.
  (Word count, Nov 28: about 130 s of talking, which leaves about 50 s for tapping and the
  two AI waits.)
- The AI may not ask the "10 in" question in exactly those words: point at whichever
  question is about the yogurt starter.
- Practice the 20-second AI wait out loud: that's where the explanation goes.
- Have the finished recipe open in a second tab in case the AI is slow.
- If the nutrition line doesn't appear (busy or rate-limited), switch to the
  yogurt made earlier: its estimate is already saved.
