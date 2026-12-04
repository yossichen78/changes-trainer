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

- `#/practice`: the whole tool. The Tutorial button walks through its sections.
- `#/course`: the syllabus beside the same tool cut down to what the current
  step needs (fretboard, playback, tab, notation, and the chart when there is
  more than one chord). "Open in the full tool" switches view and keeps the step.

There is one player; the views only choose which of its sections are shown.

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

They print what they observe rather than asserting, so read the output.

## Deploy

Every push to `main` runs the engine tests, builds the page and publishes it to
GitHub Pages (`.github/workflows/pages.yml`). The repository's Pages source must
be set to "GitHub Actions" once, under Settings → Pages.

## Storage

Settings, exercises and templates are kept in the browser's `localStorage`
(key `changes-trainer-v1`). Exercises can be passed between people as share
codes (`CT1.…`). When the page runs as a Claude artifact it also syncs
exercises to that artifact's per-user storage; everywhere else that code is
inactive.
