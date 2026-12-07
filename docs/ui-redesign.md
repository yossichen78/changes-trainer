# UI redesign brief

## Why

The owner has called the UI cluttered three times. Folding sections, dragging
them and splitting Course onto its own page did not fix it. Measured on the
Practice page at 1280 px with everything open: 3,173 px tall, 8 stacked cards,
109 visible controls, 18 explanatory paragraphs. The fretboard and the line,
which are what a player looks at while practising, sit below three setup cards.

The subject is a practice desk for a jazz guitarist: an instrument, a lead
sheet on a stand, a metronome. The page should read that way.

## Principles

1. **Practise without scrolling.** At 1280×800 the tune, the pattern, the
   fretboard, the transport and the current line are all on screen. On a
   phone, the fretboard and the transport are on screen on arrival.
2. **Setup is a sentence, not a form.** The pattern reads as one row of chips
   ("Arpeggios, 8ths, up, restart on each chord, from the root"). A chip opens
   its choices in a small popover and closes on choosing. Around 15 controls
   are visible at rest.
3. **Three fixed zones.** Top: what you play (tune and pattern). Middle: the
   instrument (fretboard and the chord that is sounding). Bottom: the paper
   (chart, tab, notation). The transport is a bar fixed to the bottom of the
   window on every page and size; it replaces both the Playback card and the
   floating dock.
4. **One door for each occasional job.** A sheet (drawer or dialog) each for:
   - Tune: pick a tune or drill, key, write or edit a chart.
   - Saved: exercises, templates, share codes.
   - Sound and tools: backing rhythm, mix, count-in, click on 2 and 4,
     speed trainer, test mode.
   - Help: keyboard shortcuts and the tutorial.
5. **No prose on the working surface.** Hints move into the sheet they belong
   to, a tooltip, or the tutorial. No all-caps eyebrow labels; a chip or
   heading names itself in sentence case.
6. **Removed on purpose:** drag-to-reorder, per-section folding, "reset the
   layout", the keys legend on the page. A designed layout does not need them.
   Old saved `order` and `folds` state must load without error and be ignored.

## Layout

Desktop (1000 px and wider):

```
 Changes Trainer    Practice   Course                    Saved   Sound   Help
 ---------------------------------------------------------------------------
 Autumn Leaves v    G minor v                              32 bars, 4/4
 Arpeggios v  8ths v  Up v  Restart on each chord v  From the root v  More v
 ---------------------------------------------------------------------------
  Cm7             +----------- fretboard -----------+     Position V  - +
  C dorian        |                                 |     Reach 5 frets
  next F7         +---------------------------------+     Degrees | Notes
 ---------------------------------------------------------------------------
  Chart                         |  Tab | Notation            whole form [ ]
  (whole form, click to loop)   |  (follows the playhead)
 ---------------------------------------------------------------------------
 |<  [ Play ]  >|  stop    tempo ----o---- 96      Cm7, bar 3 of 32    loop x
```

- Chart and line sit side by side on desktop (about 5:7). Below 1000 px they
  become three tabs in one panel: Chart, Tab, Notation.
- Tab and Notation are two views of one panel, switched with a two-way
  control. They are not two stacked sections.
- "More" on the pattern row holds the less-used pattern settings (lead-in
  notes, scales on dominant 7ths, each time round) and the template picker,
  or the template picker can be the first chip. Pick whichever reads better.
- Scale chips on the chart stay as they are: on the chart, shown only when the
  line uses scales.

Phone (under 600 px), top to bottom: compact top bar; tune line; pattern chips
in one horizontally scrolling row; fretboard; paper panel with tabs; fixed
transport (previous, play, next, tempo minus and plus, current chord).

Course page: the syllabus beside the same player. The player shows the lesson
card, fretboard and paper; the tune line and pattern row are hidden because
the step sets them. "Open in the full tool" switches to Practice and keeps the
step. One-chord steps hide the chart.

## Look

Keep the existing identity: the colour tokens (light and dark), Bricolage
Grotesque for display, Instrument Sans for text, the dark stage for the
fretboard, vermilion for Play and the sounding note. The redesign is about
structure, density and hierarchy, not a new skin. Spend the boldness on the
stage: the chord name is the largest thing on the page.

- Fewer boxes: zones are separated by space and one rule, not by a card each.
  Only the stage (dark) and the paper (white) are surfaces.
- One radius scale, one shadow at most (sheets and popovers).
- Motion only as a response: popovers and sheets open and close; nothing
  animates on load. Respect reduced motion.

## Must keep working

Everything the tool does today, including: transposition, custom charts,
loops by clicking bars, pause/resume, bar stepping, speed trainer, exercises
and share codes, templates, test mode with calibration, scale picks on the
chart, the dominant rule, lead-in notes, backing rhythms, notation, the
course with its one-minute ramp and progress, the tutorial (retargeted to the
new zones, chips and sheets), keyboard shortcuts (Space, arrows, Esc, up/down
tempo, [ ] position), light and dark themes, saved state in localStorage under
`changes-trainer-v1`.

## Quality floor

- No sideways overflow at 390×844, 844×390, 820×1180, 1180×820, 1440×900.
- On touch (`pointer: coarse`) every target is at least 40 px.
- Play is reachable without scrolling at every size.
- Popovers and sheets close with Esc and an outside click, trap nothing, and
  return focus to what opened them. Visible keyboard focus everywhere.
- Chip popovers must not be clipped by the horizontally scrolling row on
  phones (use a bottom sheet or a fixed-position popover there).
