# Course redesign brief: make it a game worth coming back to

## Why

The owner's words: "the tutorial sucks. gamify it. organize it better, with
easier UI to skip if the lesson is easy. this needs to be fun", for guitarists
"at all levels".

What is wrong today:

- The course is a flat list of 167 text rows in 15 units. It reads as homework.
- Every step costs a full minute before it counts. A player who already knows
  the material has only a "Skip" button that gives no credit.
- Finishing a step gives a tick and a number. Nothing is at stake and nothing
  is celebrated.
- It has one entry point. A beginner and a working player start in the same
  place.
- The tutorial is a separate card with its own look and no reward.

## The player

An adult guitarist, anywhere from "knows a few chords" to "plays tunes at
sessions", practising alone for 5 to 20 minutes. Fun for this person is
momentum, visible progress and a fair challenge, not mascots. No childish
copy, no fake urgency, no guilt for a missed day.

## Design

### 1. Stars: mastery is tempo

Every step can earn up to three stars. A star is earned by holding a tempo
for four bars.

- One star is reachable inside the normal one-minute ramp.
- Two and three stars are the same step at a working tempo and at a gig tempo.
- Suggested targets by note value (tune them by trying): half notes
  90 / 130 / 180 bpm, quarters 80 / 120 / 160, 8ths 66 / 96 / 132, triplets
  60 / 84 / 112.
- When test mode is on (the microphone), a star also needs 80 percent of the
  notes right over those four bars. When it is off, tempo held is enough and
  the result card says "self-checked". Do not pretend to verify what was not
  heard.
- Existing saved progress (`done[id] = { n, bpm, at }`) must turn into stars
  from its best tempo.

### 2. Skipping is proving

- **On a step: "I know this".** One pass (4 bars, or one time through a short
  tune loop) at the two-star tempo, no ramp. Pass it and the step is done with
  two stars in about 15 seconds. This replaces "Skip".
- **On a unit: "Test out".** A checkpoint made of the unit's hardest step at
  the two-star tempo. Passing marks every step in the unit done with one star
  and moves on.
- **At the start: placement.** Three doors: "New to this" (start of the path),
  "I know my arpeggios" (starts at the 2-5-1s), "I play tunes" (starts at the
  tunes). Earlier units are marked as skipped, never locked. Nothing in the
  course is ever locked; "next up" is only highlighted.

### 3. Today's set

One button that builds a short session for today and plays through it without
menus: one new step, two reviews chosen from steps with the fewest stars or
practised longest ago, and one step on a tune. Length follows the daily goal
(5, 10 or 15 minutes). Between steps there is a five-second result card that
moves on by itself; the player can stop any time. This is the main way in for
a returning player.

### 4. Progress that is felt

- **Result card** after every step: stars earned (animated once), best tempo,
  accuracy if the microphone was on, points gained, and one large "Next"
  button. Also "Again, faster" at the next star's tempo.
- **Points and levels.** Points for minutes practised and for each new star.
  Levels named from a player's life, in order, for example: Woodshed,
  Rehearsal, Jam session, Sideman, Bandleader, Headliner. Keep the list short
  and the thresholds reachable: the first level change inside the first
  session.
- **Daily goal and streak.** A ring that fills with minutes practised today
  against the goal; a count of days in a row the goal was met. A missed day
  resets the count quietly. No nagging.
- **A small celebration** on a new star or level: a short burst on the stage
  and one sound from the app's own synth. Respect reduced motion and the mute
  state. Nothing loops.

### 5. A map, not a list

- Four chapters instead of fifteen undifferentiated units:
  1. One chord (major, minor, dominant, half-diminished)
  2. Cadences (major 2-5-1, minor 2-5-1)
  3. Colour (approach notes and enclosures, other scales on the 2-5-1s)
  4. Tunes (Autumn Leaves, So What, Blue Bossa, All the Things You Are, The
     Girl from Ipanema, jazz blues in F, Blues for Alice)
- The course page shows the path: chapters, then units as stations with their
  stars out of the possible total, with the next station marked. Opening a
  unit shows its steps as a compact strip of nodes with stars, not text rows;
  the selected step shows its title, what to do, its three tempo targets and
  the two buttons: "Start" and "I know this".
- The subject offers a natural picture for the path: the neck of the guitar,
  with units as fret markers. Use it if it stays clear at a glance on a phone;
  otherwise use a plain path. Clarity wins.
- The header carries level, points, the daily ring, the streak and the
  "Play today's set" button.

### 6. The tutorial becomes the warm-up

Replace the separate tutorial card with a first station on the map, "Warm-up:
find your way around", made of the same small tasks (move the position, play
and pause, change the tune, change the pattern, loop a bar, switch tab and
notation). Each task is a quest that turns to done and gives points, in the
same visual language as the rest of the course. It takes place on the Practice
page with a compact quest card. Help's "Take the tour" opens it. The
first-visit pointer to Help stays.

## Must keep working

Everything in `docs/ui-redesign.md` under "Must keep working", plus: the
existing step definitions and their order, the one-minute ramp (6 bpm every 4
bars) as the default way to play a step, "Open in the full tool", leaving the
course by changing the tune by hand, progress in `localStorage` under
`changes-trainer-v1` with old progress carried over, the intro page and its
two ways in.

## Quality floor

Same as `docs/ui-redesign.md`: no sideways overflow at the five sizes, 40 px
touch targets, Play always reachable, visible focus, Esc and outside click
close what is open, reduced motion respected. On a phone the course page must
show the daily ring, "Play today's set" and the next station without
scrolling.
