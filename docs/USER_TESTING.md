# User-testing guide (pilot session)

A short, moderated feedback session you run with **one other person**. Planning estimate only:
about 20 to 30 minutes, not a promised completion time. **No session has happened yet: the
observation template at the end is blank on purpose.** Findings from the internal walkthrough
(an AI reviewer who already knows the product) are in [PROGRESS.md](PROGRESS.md) (Day 11); they
are not user evidence.

**Working assumption (not validated):** the participant is a developer, software-testing
student or technically comfortable reviewer who understands basic web applications and has
never used JourneyLedger. Nothing here shows that this audience exists or wants the product.

**Questions the session explores**

1. Can the person tell how to begin?
2. Can they run a useful journey and find its evidence?
3. Can they tell apart a functional result, a visual difference, an accessibility finding and
   evidence that is missing?
4. Can they produce evidence that another person can open offline?

This session tests the **user interface only**. Installation is a separate task (see the end).

---

## A. Facilitator preparation (about 10 minutes before the participant arrives)

Keep this section to yourself. Environment the app was checked on: Windows 11, Node 26.15.0,
Chromium 160 (headless), 1280 px wide window. Write the output of `git rev-parse HEAD` on every
observation sheet as the **tested commit**.

From the repository folder, in PowerShell. The second line makes the session use its own data
file, so your real projects and runs are never shown or changed:

```powershell
$env:JOURNEYLEDGER_DATA_FILE = "data/demo/journeyledger.json"
npm run dev
```

In a second terminal:

```powershell
npm run demo:seed
npm run demo:theme -- default
npm run demo:a11y -- broken
```

Check, then open a **new private browser window** at <http://127.0.0.1:5173> and leave it there:

- Test Journeys lists four "Demo:" journeys, all "Not run".
- Test Runs, Reports and Accessibility are empty.
- Close other windows and notifications; hide the terminals from the participant's view.

**Do not** let the participant see this guide, `docs/DEMO.md` or the README demo steps. They
describe the exact button sequence that the tasks deliberately leave out.

**Facilitator-only step for Task 2:** when the participant says they have recorded a reference
and are ready, run `npm run demo:theme -- changed` in the second terminal and tell them: "The
demo website has now changed."

### Expected outcomes (do not tell the participant)

| Task | What a successful attempt looks like                                                                                                                                                                                                                                                                                         |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Opens Test Journeys, runs "Demo: accessibility page", reaches the run page, says it passed (3 steps) and points to the step results and the per-step screenshots.                                                                                                                                                            |
| 2    | Opens a run, reviews and approves a screenshot as a baseline (a deliberate action with a confirmation), runs the journey again after the change, compares, and says: the functional result is still **Passed**, two screenshots differ from the approved baseline, one was never reviewed; the difference image shows where. |
| 3    | Runs with **Include accessibility scan** ticked, opens the findings (2 or 3 rules with violations), and generates and downloads the report ZIP. Extracting it and opening `index.html` works with the app stopped.                                                                                                           |

Things worth noticing (write down what happens, do not hint): the scan checkbox is on the
journey list and is off by default; the report button is near the end of the run page; the
"visual review incomplete" wording; a disabled "Compare run with baselines" button.

### Restore afterwards

1. Stop the app with Ctrl+C in the first terminal.
2. `npm run demo:theme -- default` is only needed if you keep the demo running; a restart resets it.
3. Delete only the session data: `Remove-Item -Recurse -Force data/demo`. Your own
   `data/journeyledger.json` is a different file and is never touched.
4. Close the private window. Delete any extracted report folder the participant made.
5. `Remove-Item Env:JOURNEYLEDGER_DATA_FILE` (or close the terminal).

---

## B. Introduction (read aloud, about 2 minutes)

> Thank you for helping. I am testing a tool called JourneyLedger, **not** you: if something is
> confusing, that is a problem with the tool, and that is exactly what I want to find out.
> There are no wrong answers and you cannot break anything; it only runs against a practice
> website on this computer. Please think aloud: say what you are trying to do, what you expect
> to happen, and what you are looking at. I may stay quiet when you are stuck, because I want to
> see what you would do on your own; if you want to stop or skip a task, just say so. I will take
> notes but I will not record audio or video. Do you have any questions before we start?

Do not explain what the tool is for beyond: "It records what a web page did and what it looked
like when someone ran a short set of steps against it." Let them look around for a minute.

---

## C. Participant task sheet (hand over or read; nothing else)

> **Situation.** You have a small practice website running on this computer. JourneyLedger
> is already open in the browser.
>
> **Task 1.** Use JourneyLedger to check the supplied demo interaction ("Demo: accessibility
> page"). Find the evidence that supports the result.
>
> **Task 2.** Record an acceptable reference for this journey. After the supplied demo
> changes, work out what changed and whether the journey still passed.
>
> **Task 3.** Find an accessibility issue and prepare evidence that a teammate can read after
> JourneyLedger has been closed.

Facilitator rules: give no button names or menu paths. If they ask "what does X mean?", answer
"What do you think it means?" If they are stuck for about two minutes, ask what they expected,
then offer help and **write down exactly what help you gave** (a nudge such as "look at the left
menu" counts as assistance). Move on after about 8 minutes per task.

---

## D. Observation template (blank)

Copy this section into a file **outside the repository** (for example a private notes folder)
for each session. Use a code such as `P1`, never a name, email address or employer. Do not
commit completed sheets, notes with personal details or recordings.

```text
Session identifier:            (P1, P2, ...)
Date:
Tested commit (git rev-parse HEAD):
Environment (OS, browser, window size):
Facilitator:
Participant background (one line, no identifying details):
Starting state confirmed (demo reset, empty data)?   yes / no
```

| Task | Outcome (Completed independently / Completed with assistance / Not completed / Not tested) | What the participant did | Assistance given (exact words) | Exact feedback (quote only what was said) | Follow-up question or issue |
| ---- | ------------------------------------------------------------------------------------------ | ------------------------ | ------------------------------ | ----------------------------------------- | --------------------------- |
| 1    |                                                                                            |                          |                                |                                           |                             |
| 2    |                                                                                            |                          |                                |                                           |                             |
| 3    |                                                                                            |                          |                                |                                           |                             |

Also note, in plain facts: where they hesitated, what they clicked that did nothing useful,
what they said a result meant (in their own words), and anything they could not find.

Time per task is optional; record it only if you actually timed it.

## E. Closing questions (ask all three, then stop talking and listen)

1. "What did you think the different results meant?"
2. "Where did you hesitate, and what did you expect to happen?"
3. "When would this be useful in your work, and how would you handle that task today?"

---

## After the session

- Write findings as **observation** (what happened), **quote** (exact words) and **your
  interpretation** (why you think it happened) in separate columns. Do not turn one person's
  comment into "users want...".
- A single session cannot show that the interface is intuitive or that a need exists. A handful
  of sessions can show **where** people get stuck. Treat each repeated stumble as a candidate
  fix and each one-off as a question.
- Bring the sheets back and the Day 11 backlog can be re-ranked against real evidence.

## Optional separate task: installation

Do **not** combine this with the session above. Prerequisites: Git, Node 22.18+ (developed on
26.15.0), about 1 GB of disk and a network connection for the one-time downloads. Give the
participant only the repository link and the README. Record each place they need help, any
command that fails and the elapsed time if you timed it. Observed so far: the documented
commands work on Windows 11 (see [VALIDATION.md](VALIDATION.md)); nothing has been observed with
another person.
