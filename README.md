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
167 one-minute steps from one note on one chord to whole tunes, with progress
kept in the browser.

## Pages

One HTML file, two views switched by the address hash:

- `#/`: the intro page, with the way in to Practice and to the Course. A first visit lands here; after that the page reopens where you left it. A first visit to Practice also gets a pointer to Help.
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
- `#/course`: the syllabus beside the same player, which shows the lesson card,
  the fretboard and the paper (no chart for one-chord steps). Under 1000 px the
  player comes first and the syllabus follows. "Open in the full tool" switches
  view and keeps the step.

On a screen at least 600 px wide and 600 px tall the page fits the window and
the chart and the line scroll inside it; smaller screens scroll as a page.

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
python3 build.py && for t in browser trainer exercises layout testmode transport scales course tour; do python3 test/$t.py; done
```

`test/_env.py` has small helpers that open the popover or sheet holding a
control before using it (`pick(pg, 'material', 'scale')`, `select`, `check`,
`fill`). `test/layout.py` checks the layout at 390×844, 844×390, 820×1180,
1180×820 and 1440×900: no sideways scrolling, 40 px touch targets, Play on
screen, popovers and sheets opening inside the window and closing with Esc
(focus back on what opened them) or an outside click, and settings surviving a
reload.

## Deploy

Every push to `main` runs the engine tests, builds the page and publishes it to
GitHub Pages (`.github/workflows/pages.yml`). The repository's Pages source must
be set to "GitHub Actions" once, under Settings → Pages.

## Storage

Settings, exercises and templates are kept in the browser's `localStorage`
(key `changes-trainer-v1`). Older saves may hold `order` and `folds` from the
draggable, folding layout; they are ignored and dropped on the next save. Exercises can be passed between people as share
codes (`CT1.…`). When the page runs as a Claude artifact it also syncs
exercises to that artifact's per-user storage; everywhere else that code is
inactive.
