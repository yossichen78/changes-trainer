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
167 steps from one note on one chord to whole tunes, played as a game: stars
for tempo, points and levels, a daily goal and streak, and a short set picked
for you each day, with progress kept in the browser.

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
- `#/course`: the course as a game (below), beside the same player cut down to
  what a step needs: the lesson card, the fretboard and the paper (no chart for
  one-chord steps). Under 1000 px the player comes first and the path follows.
  "Open in the full tool" switches view and keeps the step; changing the tune by
  hand leaves the course.

On a screen at least 600 px wide and 600 px tall the page fits the window and
the chart and the line scroll inside it; smaller screens scroll as a page.

## The course

167 steps in 15 units, shown as a path of four chapters (One chord, Cadences,
Colour, Tunes) with each unit a station and its stars out of the possible
total. The header carries the level, the points, today's ring with the streak
(tap the ring to set the daily goal of 5, 10 or 15 minutes) and "Play today's
set". Nothing is locked; "next up" is only a highlight.

- **Placement.** A new player picks a door: "New to this" (the start), "I know
  my arpeggios" (the 2-5-1s) or "I play tunes" (Autumn Leaves). Earlier units
  are marked as skipped.
- **Warm-up.** The first station: six quests on the Practice page (move the
  position, play and pause, change the tune, change the pattern, loop a bar,
  switch tab and notation), done in any order, 10 points each.
- **Stars are tempo.** Each step has three targets by note value: half notes
  90 / 130 / 180 bpm, quarters 80 / 120 / 160, 8ths 66 / 96 / 132, triplets
  60 / 84 / 112. A star is a target held for four bars in a row. With test mode
  on, those four bars also need 80% of the notes right; otherwise the card says
  "Self-checked".
- **Start** plays the one-minute ramp: from a slow tempo (half notes 72,
  quarters 64, 8ths 54, triplets 50), 6 bpm faster every 4 bars, which reaches
  the first star inside the minute. The result card then shows the stars, the
  best tempo, the accuracy or "Self-checked", the points, and offers "Next",
  "Again, faster" (at the next star's tempo) and "Keep playing".
- **The brief**: starting a drill first shows, on the stage, what it is: the
  title, what you play and over what, the position, how the minute runs and
  the three star tempos, with "Start" and "I know this". In today's set the
  brief starts the drill by itself after five seconds.
- **I know this** asks for no proof: the step is marked as known, with no
  stars and no points, and the next step opens on its brief. It is in the
  brief, at the head of the lesson card and on the path. A known step can
  still be played; its first star replaces the mark. Known steps are left
  out of reviews.
- **Test out** on a unit plays its hardest step for 4 bars at the two-star
  tempo; a pass gives every step in the unit at least one star.
- **Today's set**: for every 5 minutes of the daily goal, one new step, two
  reviews (fewest stars, then longest ago; a review starts 6 bpm under its best)
  and one tune step. It plays through by itself with a five-second card between
  steps and ends on a summary of what it picked and why.
- **Points and levels**: 10 points a minute of playing (on either page), 20 a
  new star, 10 a warm-up quest, 10 for each step a test out marks. Levels:
  Woodshed 0, Rehearsal 100, Jam session 300, Sideman 800, Bandleader 2000,
  Headliner 4000.
- **Daily goal and streak** use the player's local day (`today()` in
  `app.js`). A missed day resets the streak quietly.

A new star or level gets a short burst on the stage and one phrase from the
app's synth (silent when the line volume is at zero; no motion with reduced
motion).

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
python3 build.py && for t in home browser trainer exercises layout testmode transport scales course tour; do python3 test/$t.py; done
```

`test/_env.py` has small helpers that open the popover or sheet holding a
control before using it (`pick(pg, 'material', 'scale')`, `select`, `check`,
`fill`). `test/layout.py` checks the layout at 390×844, 844×390, 820×1180,
1180×820 and 1440×900: no sideways scrolling, 40 px touch targets, Play on
screen, popovers and sheets opening inside the window and closing with Esc
(focus back on what opened them) or an outside click, and settings surviving a
reload. It also checks the course page at each size: the doors, the path
(with the ring, today's set and the next station on screen without scrolling),
a step and the result card.

`test/course.py` plays the course through (about eight minutes, one real
one-minute ramp) and `test/tour.py` the warm-up. They use hooks the page reads
only for tests: `window.__ctRampSecs` shortens the minute, `window.__ctClock`
speeds up practice time, `window.__ctToday = 'YYYY-MM-DD'` moves the local day,
`window.__ctSim` replaces the microphone with a scripted player, and
`window.__ctSetPlan()` returns what today's set would pick and why.

## Deploy

Every push to `main` runs the engine tests, builds the page and publishes it to
GitHub Pages (`.github/workflows/pages.yml`). The repository's Pages source must
be set to "GitHub Actions" once, under Settings → Pages.

## Storage

Settings, exercises, templates and course progress are kept in the browser's
`localStorage` (key `changes-trainer-v1`). Course progress saved before the
stars existed (`done[id] = { n, bpm, at }`) turns into stars from its best tempo,
at least one per step played, and those stars count as points once. Older saves may hold `order` and `folds` from the
draggable, folding layout; they are ignored and dropped on the next save. Exercises can be passed between people as share
codes (`CT1.…`). When the page runs as a Claude artifact it also syncs
exercises to that artifact's per-user storage; everywhere else that code is
inactive.
