# Changes Trainer

Practise jazz guitar over changing chords. Choose among 33 tunes, enter your own
chart, or follow the guided course from your first open string to a full standard
in another key. Each line appears on the fretboard, in TAB and in staff notation.

[Open the course](https://yossichen78.github.io/changes-trainer/#/course) · [Open free practice](https://yossichen78.github.io/changes-trainer/#/practice)

The player includes swing, bossa and ballad backing, custom loops, a speed trainer
and shareable exercises. Under **Sound → Guide line**, play along with the guide,
trade four bars at a time, or keep only the backing. In trading mode the band
keeps going while the guide sits out, and the stage shows whose turn it is.

One self-contained HTML file runs the entire app. Settings and progress are
saved in the browser.

## Pages

The address hash selects one of three views.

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

196 steps make up 39 units across eleven modules. Each lesson gives the first
note, string and fret. Tap the note to hear its pitch before starting. Each
lesson also gives something specific to listen for and a question to answer
after playing. On a standard, the brief identifies a passage in the actual
chart. Loop those bars on the practice desk, then use **Lesson** to return
to the full exercise.

1. **Major 2-5-1, position V** starts with three open-position exercises.
   Pick low E on beat one, alternate E and G on the same string, then play the
   bass notes D, G, C, C. Continue with Cmaj7, Dm7, G7 and the cadence in fifth position.
2. **Minor 2-5-1, position V**: Dm7♭5, Cm6, then the minor cadence.
3. **The major chord in every position**: Cmaj7 in the other four CAGED
   positions (II, VII, X, XII).
4. **The minor chord in every position**: Cm6 in the other four positions of
   C minor (III, VIII, X, XII).
5. **Major 2-5-1 in every position** moves the major cadence through those fret windows.
6. **Minor 2-5-1 in every position** does the same with the minor cadence.
7. **Connected major 2-5-1** uses an unbroken line in fifth position from
   the root, 3rd, 5th and 7th, followed by a connected scale line.
8. **Connected minor 2-5-1** applies those starting tones to the minor cadence.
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

**Module demos.** First notes opens directly on the playable exercise.
The first time another step of a module is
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
title and what it teaches, and Start. The brief sets the tempo and the lesson card shows star targets. Nothing is locked; "next up" is only a
highlight. "Reset progress" under the path (two presses) starts the course
over.

Progress saved before this layout (course state without `v: 4`) starts over
once, on the next visit; tunes, exercises and settings are kept.

- **Placement.** A new player picks a door: "New to this" (the start), "I know
  my arpeggios" (the major 2-5-1; First notes and the five single chords are marked as
  skipped) or "I play tunes" (Autumn Leaves; the nine modules before it are
  skipped). "Move on" passes over skipped units. The door also seeds the base
  tempos (below).
- **Warm-up.** The first station until it is done (Help opens it after that):
  six quests on the Practice page (move the
  position, play and pause, change the tune, change the pattern, loop a bar,
  switch tab and notation), done in any order, 10 points each.
- **Starting tempo.** Placement seeds a separate tempo for each note value.
  The course remembers the tempo of individual lessons after a rating. A
  lesson's brief lets the player adjust it in 2 bpm steps, down to 40 bpm or
  up to its third star target.

  | Entry | Whole | Half | Quarter | Eighth | Triplet |
  | --- | ---: | ---: | ---: | ---: | ---: |
  | New to this | 60 | 72 | 64 | 54 | 50 |
  | I know my arpeggios | 80 | 96 | 84 | 72 | 64 |
  | I play tunes | 96 | 116 | 100 | 86 | 76 |

- **First pass.** Play four bars in First notes, four trips through an
  ordinary drill, or one full tune at a steady tempo. Each lesson asks a
  question about the musical task immediately after the pass.
  - **Easy** credits a clean pass, clears the practice mark and schedules
    recall. The next tempo for this lesson is 12% faster, up to its third
    star. This may raise the starting tempo for new lessons with the same
    note value. Choose the next step or try the same line 15% faster.
  - **Needs work** marks the lesson for review and loops at the tempo just
    played. **Too fast** offers 15% slower, adjustable before the loop starts.
    Both remember the retry tempo for this lesson.
- **Practice.** The loop holds its tempo. **Slower** lowers it by 10% (at
  least 4 bpm), and **Check this tempo** starts a fresh pass for assessment.
  The mark for more practice can be toggled. **Move on** opens the next
  lesson. Reloading during practice restores the lesson and tempo.
- **Stars.** With the microphone off, a player must confirm **Easy** after a
  pass with at least four consecutive bars at the target tempo. In microphone
  test mode, a four-bar window with at least 80% accuracy can earn the stars
  while playing. A clean pass below the first star still schedules recall.

  | Note value | One star | Two stars | Three stars |
  | --- | ---: | ---: | ---: |
  | Whole | 60 | 80 | 100 |
  | Half | 90 | 130 | 180 |
  | Quarter | 80 | 120 | 160 |
  | Eighth | 66 | 96 | 132 |
  | Triplet | 60 | 84 | 112 |

- **I know this** asks for no proof: the step is marked as known, with no
  stars and no points, and the next step opens on its brief. It is in the
  brief, at the head of the lesson card and on the path. A known step can
  still be played; its first star replaces the mark. Known steps are left
  out of reviews.
- **Test out.** Play four bars of the hardest step at the two-star tempo.
  With the microphone off, explicitly confirm that the line was clean to
  credit the unit, or choose practice. With it on, the four-bar pitch score
  determines the result. A pass gives every step at least one star.
- **Today's set.** Each five minutes of daily goal makes room for up to two due
  reviews, the next unplayed lesson, and an application on a tune. Marked
  exercises come first. Confirmed clean recalls return after 1, 3, 7, 14 and
  then 30 days, including three-star lessons. Repeats on the same day keep
  the current interval. Lessons marked as known and skipped units stay out.
  Drills run once. Tune excerpts start at the lesson's harmonic landmark and
  cover up to 4, 8 or 16 bars for the three placement levels. The brief
  starts playback after 4 seconds unless the tempo is being adjusted. Each
  question waits 8 seconds before continuing unrated. The summary lists the
  selection reason and the player's rating.
- **Points and levels**: 10 points a minute of playing (on either page), 20 a
  new star, 10 a warm-up quest, 10 for each step a test out marks. Levels:
  Woodshed 0, Rehearsal 100, Jam session 300, Sideman 800, Bandleader 2000,
  Headliner 4000.
- **Daily goal and streak** use the player's local day (`today()` in
  `app.js`). A missed day resets the streak quietly.

Course timing and progression constants live in `src/app.js`, including
`DOOR_BPM`, `STAR_BPM`, `PASS_TIMES`, `REVIEW_DAYS`, `EASY_UP` and `TOO_FAST`.

## Microphone test mode

The default course uses the player's own assessment. Microphone scoring is
available by setting `window.__ctTestMode = true` before the page loads, then
enabling test mode in Sound. `test/testmode.py` and `test/course.py` exercise
this path with simulated performances.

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
python3 test/first_notes.py
python3 test/transport.py
```

The browser suites print observations and several make assertions. Check the
exit status and the final `ERRORS: [...]` line when present. All of them:

```sh
python3 build.py && for t in first_notes brief home browser trainer exercises layout testmode transport scales course tour demo theme; do python3 test/$t.py; done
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
many bars a first pass lasts, `window.__ctClock` speeds up practice time,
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
`localStorage` under `changes-trainer-v1`. Version 4 course saves retain their
lesson IDs, stars and points. Older version 4 lessons receive an initial review
date based on their last play and stars until the player rates them again.
Each rating saves its due date, review interval and lesson tempo in
`course.done[id]`. Practice in progress is `course.prac = { id, bpm }`. Older saves may hold `order` and `folds` from the
draggable, folding layout; they are ignored and dropped on the next save. Exercises can be passed between people as share
codes (`CT1.…`). When the page runs as a Claude artifact it also syncs
exercises to that artifact's per-user storage; everywhere else that code is
inactive.
