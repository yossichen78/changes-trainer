# Changes Trainer

A guitar practice tool for playing arpeggios, triads and scales over chord
changes: pick a tune (27 standards, or type your own chords), a position on the
neck and a pattern, and it writes the line, shows it on the fretboard and in
tab, and plays a backing track with a click.

It is one self-contained web page: no framework, no server, no dependencies.

Live at https://yossichen78.github.io/changes-trainer/

What it does beyond that: single notes, triads, arpeggios and scales; lines that
restart on each chord or connect through the changes; lead-in notes and
enclosures; a choice of scale per chord; swing, bossa and ballad backing; a speed
trainer; saved exercises and templates; a microphone test mode; and a course of
eleven modules from the triad of one chord to whole tunes, every position and
every key, each opening with a demo of where it ends, played as a game that
adapts to the player's tempo: stars for tempo, points and levels, a daily goal
and streak, and a short set picked for you each day, with progress kept in the
browser.

## Pages

One HTML file, two views switched by the address hash:

- `#/`: the intro page, with the way in to Practice and to the Course. A first visit lands here; after that the page reopens where you left it. A first visit to Practice also gets a pointer to Help, whose "Take the tour" opens the warm-up.
- `#/practice`: the whole tool, laid out as a practice desk in three zones. At
  the top, what you play: the tune and key, then the pattern as one row of
  chips that each open their choices in a small popover ("More" holds lead-in
  notes, scales on dominant 7ths, each time round and the templates). In the
  middle, the instrument: a dark stage with the chord that is sounding, the
  fretboard and the position. At the bottom, the paper: the chart beside the
  line as tab or notation; under 1000 px these are three tabs. The transport
  (back, play, forward, stop, tempo, the current chord, the loop) is a bar
  fixed to the bottom of the window. Occasional jobs open in a sheet from the
  top bar: Tune (from the tune name), Saved, Sound, Help (keys and the tour).
  The page follows the device's light or dark mode; Colours in the Sound sheet
  fixes it to light or dark.
- `#/course`: the course as a game (below). It shows the path or a lesson,
  never both. The path has no transport, since nothing plays there. A lesson
  is the same player cut down to what a step needs: the lesson card, the
  fretboard with its position stepper, the paper (no chart for one-chord
  steps) and a transport of play, stop and tempo. "Course" on the lesson card,
  on the brief and in the top bar goes back to the path. Practice in the top
  bar opens the step in the full tool; changing the tune by hand leaves the
  course.

On a screen at least 600 px wide and 600 px tall the page fits the window and
the chart and the line scroll inside it; smaller screens scroll as a page.

## The course

193 steps in 38 units, shown as a path of eleven modules with each unit a
station. The first eight are the core; each chord or cadence gets the same
three steps from its root: triad, arpeggio, scale.

1. **Major 2-5-1, position V**: Cmaj7, Dm7, G7, then the cadence.
2. **Minor 2-5-1, position V**: Dm7♭5, Cm6, then the minor cadence.
3. **The major chord in every position**: Cmaj7 in the other four CAGED
   positions (II, VII, X, XII).
4. **The minor chord in every position**: Cm6 in the other four positions of
   C minor (III, VIII, X, XII).
5. **Major 2-5-1 in every position** and 6. **Minor 2-5-1 in every
   position**: the cadences in those positions.
7. **Major 2-5-1, connected through the changes** and 8. the same for the
   **minor**: one unbroken line of arpeggio notes in position V, begun on the
   root, the 3rd, the 5th and the 7th, then a connected scale line.
9. **Colour**: approach notes and enclosures on every drill, then the altered,
   Lydian, harmonic minor and melodic minor scales on the cadences.
10. **Tunes**: nine standards in order of difficulty, eight steps each.
11. **Every key**: the connected line in the other eleven keys.

Steps in the position modules set the position (`pos`) and steps in Every key
set the key (`transpose`); the player's own position and the key of C come
back with the next step that sets none, or on going back to the path
(`courseHome` in `app.js`). The connected steps of modules 7 and 8 set
`fromTone`, which makes the engine begin a connected line on the start tone
instead of at the edge of the position.

**Each module opens with a demo.** The first time a step of a module is
started, the app plays the module's end result first (`demo` on the module in
`CHAPTERS`: steps and bars, each part counted in, at its two-star tempo; a
quiet line volume is raised for the demo only). The lesson card says it is a
demo and offers "Skip the demo". Then a card on the stage offers "Start the
module", "I can play this: skip the module" and "Hear it again". Skipping
marks the module's units as skipped, as a starting door does, and opens the
next module the same way. A demo earns nothing: no stars, points or practice
time. On the path every open module has "Hear where it ends" and "Skip this
module" (or "Bring this module back"). Today's set plays no demos.

The header carries the level and points, today's ring (tap it to set the daily
goal of 5, 10 or 15 minutes; a streak of two days or more shows under it) and,
once a step has been played, "Play today's set". An open unit shows its steps
as numbered nodes (stars appear on a node once earned), the selected step's
title and what it teaches, and Start. Tempos and star targets are on the brief
and the lesson card, not on the path. Nothing is locked; "next up" is only a
highlight. "Reset progress" under the path (two presses) starts the course
over.

Progress saved before this layout (course state without `v: 4`) starts over
once, on the next visit; tunes, exercises and settings are kept.

- **Placement.** A new player picks a door: "New to this" (the start), "I know
  my arpeggios" (the major 2-5-1; the five single chords are marked as
  skipped) or "I play tunes" (Autumn Leaves; the nine modules before it are
  skipped). "Move on" passes over skipped units. The door also seeds the base
  tempos (below).
- **Warm-up.** The first station until it is done (Help opens it after that):
  six quests on the Practice page (move the
  position, play and pause, change the tune, change the pattern, loop a bar,
  switch tab and notation), done in any order, 10 points each.
- **The base tempo.** One per note value (half notes, quarters, 8ths,
  triplets), kept in saved state. "New to this" starts them at 72 / 64 / 54 /
  50 bpm, "I know my arpeggios" at 96 / 84 / 72 / 64, "I play tunes" at 116 /
  100 / 86 / 76. A base stays between 40 bpm and the three-star tempo for its
  note value. A save without base tempos gets the "New to this" values.
- **The brief**: starting a step first shows, on the stage, what it is: the
  title, what it teaches, what you play and over what (and the position or key
  when the step sets one), and "First pass at 72 bpm" with minus and plus
  (2 bpm a press; this sets the base for that note value). "Start", "I know
  this" and "Course" (back to the path). The transport is away under the brief
  and the question; Space still starts the pass.
- **The first pass** plays at that tempo with no speeding up: 4 times through
  a drill (16 bars) or once through a tune's form. The lesson card counts it
  ("time 2 of 4", "bar 9 of 32"). Then the stage asks **How was that?**
  - **Easy** raises the base for this note value to 12% above the tempo just
    played, and the other note values' bases by 4%, and clears the practice
    mark. It then offers "Next step" and "Again, faster" (the same pass 15%
    faster, then the question again).
  - **Needs work** starts practice at the tempo just played. The base stays.
  - **Too fast** shows a stepper, prefilled 15% lower (2 bpm a press, no
    higher than the tempo just played); "Practise at ..." sets the base to it
    and starts practice there.
- **Practice** loops the drill and gets 3 bpm faster every 4 bars, with no
  timer and no further question. The lesson card carries "Move on" (the next
  step, on its brief), "Slower" (10% down, at least 4 bpm, then rising again)
  and "Mark for more practice", a toggle. A marked step shows a red dot on its
  node and a count on its station, is picked first as a review by today's set,
  and loses the mark when it is later answered "Easy". A reload in the middle
  of practice reopens the step in practice at the tempo it had reached.
- **Stars are tempo.** Each step has three targets by note value: half notes
  90 / 130 / 180 bpm, quarters 80 / 120 / 160, 8ths 66 / 96 / 132, triplets
  60 / 84 / 112. A star is a target held for four bars in a row, in a first
  pass, "Again, faster" or practice. With test mode on, those four bars also
  need 80% of the notes right. A new star shows for a moment on the stage and
  the music goes on.
- **I know this** asks for no proof: the step is marked as known, with no
  stars and no points, and the next step opens on its brief. It is in the
  brief, at the head of the lesson card and on the path. A known step can
  still be played; its first star replaces the mark. Known steps are left
  out of reviews.
- **Test out** on a unit plays its hardest step for 4 bars at the two-star
  tempo; a pass gives every step in the unit at least one star. It ends on a
  result card.
- **Today's set**: for every 5 minutes of the daily goal, one new step, two
  reviews (marked steps first, then fewest stars, then longest ago) and one
  tune step. It plays through by itself: each brief starts the first pass
  after 4 seconds (touching its tempo waits for Start), and the question then
  waits 8 seconds and counts as "Needs work" if nothing is chosen. "Easy"
  raises the base as above; "Too fast" lowers it 15% and marks the step.
  There is no practice inside a set. It ends on a summary of what it picked,
  why, and what you answered.
- **Points and levels**: 10 points a minute of playing (on either page), 20 a
  new star, 10 a warm-up quest, 10 for each step a test out marks. Levels:
  Woodshed 0, Rehearsal 100, Jam session 300, Sideman 800, Bandleader 2000,
  Headliner 4000.
- **Daily goal and streak** use the player's local day (`today()` in
  `app.js`). A missed day resets the streak quietly.

A new star or level gets a short burst on the stage and one phrase from the
app's synth (silent when the line volume is at zero; no motion with reduced
motion). The numbers above are constants at the top of the course section of
`src/app.js` (`DOOR_BPM`, `PASS_TIMES`, `PRAC_INC`, `AGAIN_UP`, `EASY_UP`,
`EASY_SPILL`, `TOO_FAST`, `SLOWER`, `BASE_STEP`, `ASK_SECS`, `BRIEF_SECS`).

## Test mode is off

The microphone test mode is hidden for now: its section in Sound, its entry in
Help and its mentions are not shown, and stars are earned on tempo alone. The
code and its tests are still there. Setting `window.__ctTestMode = true` before
the page loads brings it back; `test/testmode.py` and the test-mode part of
`test/course.py` do that.

## Layout

| Path | What it is |
| --- | --- |
| `src/engine.js` | Music logic with no DOM: chord parsing, scale choice, line writing, backing track, pitch detection and scoring |
| `src/app.js` | The page: state, audio, transport, drawing, exercises, templates, test mode |
| `src/template.html` | Markup and CSS, with placeholders for the two scripts |
| `build.py` | Joins the three into `dist/index.html` |
| `test/` | Engine tests (Node) and browser tests (Playwright) |

## Build

```sh
python3 build.py        # writes dist/index.html
```

Open `dist/index.html` in a browser. Test mode needs the microphone, which
browsers only allow on `https://` or `localhost`:

```sh
python3 -m http.server --directory dist 8000   # then open http://localhost:8000
```

## Test

```sh
node test/run.js        # engine: all tunes, scales, lines
node test/listen.js     # pitch detector and scorer on synthetic guitar audio
```

The browser tests need Python Playwright and Chrome. Build first, then run any
of them; set `CHROME` if Chrome is not at `/usr/bin/google-chrome`:

```sh
python3 test/transport.py
```

They print what they observe rather than asserting, so read the output; each
ends with `ERRORS: [...]`, which should be empty. All of them:

```sh
python3 build.py && for t in brief home browser trainer exercises layout testmode transport scales course tour; do python3 test/$t.py; done
```

`test/_env.py` has small helpers that open the popover or sheet holding a
control before using it (`pick(pg, 'material', 'scale')`, `select`, `check`,
`fill`). `test/layout.py` checks the layout at 390×844, 844×390, 820×1180,
1180×820 and 1440×900: no sideways scrolling, 40 px touch targets, Play on
screen, popovers and sheets opening inside the window and closing with Esc
(focus back on what opened them) or an outside click, and settings surviving a
reload. It also checks the course page at each size: the doors, the path
(with the ring, today's set and the next station on screen without scrolling),
the brief, a first pass, the question, the slower-tempo stepper, practice and
the test out's result card, with every button on screen.

`test/course.py` plays the adaptive course through (about five minutes, with a
real 16-bar first pass on a drill and a real 32-bar pass on a tune),
`test/brief.py` the brief and "I know this", `test/tour.py` the warm-up, and
`test/theme.py` the light and dark switch, and `test/demo.py` the module demos
(the other tests turn the demos off with `window.__ctNoDemo = true`;
`window.__ctDemoBars` shortens each part of a demo).
They use hooks the page reads only for tests: `window.__ctPassBars` sets how
many bars a first pass lasts, `window.__ctLoopBars` how many bars practice
plays before it speeds up, `window.__ctClock` speeds up practice time,
`window.__ctToday = 'YYYY-MM-DD'` moves the local day, `window.__ctSim`
replaces the microphone with a scripted player, `window.__ctSetPlan()`
returns what today's set would pick, at what tempo and why,
`window.__ctSteps()` lists every step of the course and
`window.__ctProbe(id)` opens one without playing and returns its position,
key, chords and the frets its notes use.

## Deploy

Every push to `main` syntax-checks both scripts, runs the engine tests, builds the page and publishes it to
GitHub Pages (`.github/workflows/pages.yml`). The repository's Pages source must
be set to "GitHub Actions" once, under Settings → Pages.

## Storage

Settings, exercises, templates and course progress are kept in the browser's
`localStorage` (key `changes-trainer-v1`). Course progress saved before the
stars existed (`done[id] = { n, bpm, at }`) turns into stars from its best tempo,
at least one per step played, and those stars count as points once. A save
from before the base tempos (`course.base`) gets the "New to this" ones; the
mark for more practice is `done[id].more`, and practice in progress is
`course.prac = { id, bpm }`. Older saves may hold `order` and `folds` from the
draggable, folding layout; they are ignored and dropped on the next save. Exercises can be passed between people as share
codes (`CT1.…`). When the page runs as a Claude artifact it also syncs
exercises to that artifact's per-user storage; everywhere else that code is
inactive.
