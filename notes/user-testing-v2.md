# User testing script: Culinary Lab Book v2

> **Draft for me to adjust.** Same method as v1 (`notes/user-testing.md`): give
> the task, watch without helping, write down what they did and said. About
> 25 minutes. Live link: https://dbs-project-v2.vercel.app

## Who

**One person who has never used the app**, on their own phone, with a **new
account** (a fresh lab book: nothing ready-made). A second session with my cousin
is a bonus: they can tell me if v1's three stuck points are really fixed.

## Before the session (5 min, me)

- [ ] Open the live link on my phone and check it loads and a recipe shows
      "Per serving: … g · ≈ … kcal".
- [ ] Have the **yogurt dictation** (bottom of this file) ready to text them, in
      case they don't have a dish of their own.
- [ ] A blank copy of the notes template (below).
- [ ] Ask: "Is it OK if I take notes and maybe quote you in my class project? I
      won't use your name." Only write quotes if they say yes.
- [ ] AI budget: their new account gets 20 AI requests an hour; one recipe uses
      about 4, so there's room for a second try.

## What I say at the start (read it, don't improvise)

> "Thanks for helping. I'm testing an app I built, not you, so there are no
> wrong answers. If something is confusing, that's exactly what I need to find.
> Please **think out loud**: say what you're looking at, what you expect, and
> what surprises you. I'm going to stay quiet and **not help**, even if you get
> stuck. If you'd give up at home, just say 'I'd give up here' and we'll move on."

**My rule while they work:** don't point, don't explain, don't say the name of any
button. If they ask, reply *"What would you try?"* If they're stuck for over
2 minutes, write it down and say *"Let's move to the next part."*

---

## The tasks

Give one at a time; **read it exactly as written** (no button names on purpose).
**v1 stuck point** marks the places my cousin got stuck in v1, to check the fixes.

**Task 1: Start** (about 2 min)
> "Here's a link. Get started with it as if you'd heard about it from me."

*Watch:* can they say what it's for from the first screen? Do they read the three
steps, or skip them? (**v1 stuck point:** "took a while to read the intro page".)

**Task 2: Save some ideas** (about 3 min)
> "You've seen a few dishes you want to make someday. Save two or three of them,
> with a photo for one if you have one."

*Watch:* do they find the box on Ideas and press Enter? Do they add a second one
without help? Do they find the camera? (**v1 stuck points:** "didn't know how to
create multiple ideas"; "didn't know what to do next" after saving one.)

**Task 3: Turn one into a recipe with the AI** (about 8 min, the core of the app)
> "Pick one of your ideas and turn it into a recipe someone else could follow.
> Here's what the cook said (text the yogurt dictation), or use a dish of your own."

*Watch (most important):*
- Do they find how to move it to **Development** and where to put the kitchen notes?
- Do they understand the tick ("The kitchen notes are complete") before the AI step?
- The wait (about 20 s, twice): what do they do? Do they think it froze?
- The **questions**: do they answer, use the suggestions, or skip? Do they get
  *why* it's asking (the "10 in" container, cooling the milk)?
- On the recipe: do they notice "Per serving: … g · ≈ … kcal" under the title?
  Do they find the flask (why it works) and the sliders (adjust to taste)?

**Task 4: Make it for more people** (about 2 min)
> "You're making this for twice as many people. What would you use?"

*Watch:* do they find **Serves − +**? Do they trust the new amounts? Do they notice
the "Amounts are scaled…" line and the way back?

**Task 5: Grams or cups** (about 2 min)
> "You'd rather weigh everything on a kitchen scale. Can you get the amounts in grams?"

*Watch:* do they find **Units**? Is "Both" clear: "1,816 g (1/2 gallon)"? Do they
notice the "≈" on any amount, and what do they think it means?

**Task 6: Write down how it went** (about 3 min)
> "You made it, and next time you want to try it with less sugar. Keep a record
> of that change, so you can compare the two."

*Watch:* do they find **+ New iteration**, change the sugar, and add a note? Do they
see the weights and nutrition update by themselves ("Updating weights and
nutrition…")? Do they find the **Iteration summary**?

**Task 7: Send it** (about 2 min)
> "Send this recipe to someone in your family."

*Watch:* do they find **Make a link**? What do they expect the other person to see?

## After the tasks (5 min): ask, then listen

1. "In one sentence, what is this app for?"
2. "What was the most confusing moment?"
3. "Would you trust this recipe enough to cook it? And the calories?"
4. "Grams, cups, or both: which would you use, and why?"
5. "Was there anything you expected to find and didn't?"
6. "If you could change one thing, what would it be?"

Thank them. **Don't explain or defend the design** until the notes are done.

---

## Notes template (one copy per person)

**Person:** ______ (role, e.g. "classmate", no names in the repo) · **Date:** ______ · **Device:** phone / laptop · **New account?** yes / no

| Task | Done? (yes / with trouble / gave up) | Time | What they did | What they said (quotes) |
|---|---|---|---|---|
| 1 Start | | | | |
| 2 Ideas | | | | |
| 3 AI recipe | | | | |
| 4 More people | | | | |
| 5 Grams | | | | |
| 6 Iteration | | | | |
| 7 Send | | | | |

**v1 stuck points, fixed?**
- Intro page quick to read: yes / no, because ______
- Knew what to do after saving an idea: yes / no, because ______
- Added several ideas without help: yes / no, because ______

**Where they got stuck** (the moment, and what they tried):
-

**Surprises** (good or bad):
-

**Answers to the after-task questions:**
1.
2.
3.
4.
5.
6.

**My top 3 fixes from this session:**
1.
2.
3.

---

## Yogurt dictation to text them

> Yogurt is a very simple dish you need about 1/2 gallon jug of milk and then one of these small 10 in yogurt container that is not flavored at all uh you heat up the milk make sure it doesn't boil uh just until it steams a little bit and then from there you add 1/3 a cup of sugar maybe less if you like it less sweet and then you mix in the yogurt with the milk you stir it into everything blends and then you put it into these little jars and then you put all these little jars into this incubator and you let it sit for about 8 hours if you don't like it too tangy but I like it at 12 hours super tangy and then from there you can either keep it in the fridge or freeze it and then serve

## Results: session 1 (Nov 30)

*Summarized from my notes after the session; the tester's words are paraphrased.*

**Where they got stuck**
- **The workflow wasn't clear from the app alone.** The overview made sense, but
  there are many features you have to play with to understand. I had to explain my
  workflow and how a recipe develops (Ideas → Development → Recipes → iterations).
- **It fits my way of working, maybe not theirs.** The app follows my own, very
  methodical process closely; someone who cooks less methodically may not want
  every step.

**What worked**
- **The AI's clarifying questions:** they really liked them.
- **A consistent recipe:** whatever format they typed the instructions in, the
  recipe came out in the same clear format.
- **Weight and volume together:** some recipes give weights and others volumes;
  having the app convert between them consistently helped their workflow the most.

**v1 stuck points, fixed?** The intro now makes sense (the overview was clear). The
next step after an idea and adding several ideas weren't reported as problems.

**Top fixes from this session**
1. Show how a recipe develops, in the app, so I don't have to explain it (issue #31).
2. A shorter path for less methodical cooks (issue #32).
3. Keep the questions, the consistent format, and the units as they are: they're
   what the tester valued most.

## After the session

- [ ] Put the findings in `notes/what-changed.md` (a "v2 test" line under "In short")
      and anything to fix as GitHub issues.
- [ ] Fix what's quick before Dec 1; note the rest as "what's next" in the demo script.
- [ ] 1–2 quotes (with permission) for the demo's Q&A ("What did user testing change?").
