# Course brief: adapt to the player

## Why

The owner's words:

> it has to be more adaptive to the users level - in speed of moving faster in
> the lessons until more challenging ones [...] step 1 - you are shown the
> lesson. then the user plays it at his base bpm. after 4 repeats - the user is
> asked if they already know this well or does it need work - then we set an
> appropriate bpm and practice it in loops with increasing speed - until the
> user wants to move forward. if they say it was easy - try again faster or
> move forward. if it was hard - try again with slower bpm (let the user pick).
> they can also mark this for more practice or move forward. that way more
> advanced users can move faster until they reach something that challenges
> them.

Today every step is the same fixed minute for everyone, starting at the same
tempo. A strong player crawls; a weak one is rushed.

## The new flow of one step

1. **The brief** (exists): what the drill is. "Start" and "I know this" (the
   instant skip) stay.
2. **The first pass**: the drill plays at the player's **base tempo** for that
   note value, with no speeding up.
   - It lasts 4 repeats of the drill. For the four-bar drills that is 16 bars.
     For a tune, where one repeat is the whole form, it is once through the
     form. Show progress as "time 2 of 4" (or "bar 9 of 32" for a tune).
3. **The question**, on the stage, when the pass ends: "How was that?" with
   three answers.
   - **Easy**: offer "Next step" (the main button) and "Again, faster" (the
     same pass at a clearly higher tempo; the question comes back after it).
     Raise the player's base tempo for this note value.
   - **Needs work**: go to practice (below) starting at the tempo just played.
   - **Too fast**: let the player pick a slower tempo with a simple stepper,
     prefilled about 15 percent lower, then go to practice from there. Lower
     the player's base tempo for this note value to what they picked.
4. **Practice**: the drill loops and the tempo goes up a little each time the
   loop comes round (each 4 bars on a tune). There is no timer and no further
   question. The lesson card carries three controls for as long as it runs:
   - **Move on**: the next step, opening on its brief.
   - **Slower**: drop the tempo a step and carry on rising from there.
   - **Mark for more practice**: a toggle. A marked step shows a marker on the
     path, is preferred by Today's set as a review, and loses the mark when it
     is later answered "Easy".
   The player can also just stop.

"I know this" on the brief, "Easy, next step" after 16 bars, and practice for
as long as it takes: three speeds through the same course.

## The base tempo

- One base tempo per note value (half notes, quarters, 8ths, triplets), kept
  in saved state. Start from today's ramp start tempos.
- The three starting doors seed it: "New to this" as today, "I know my
  arpeggios" clearly higher, "I play tunes" higher again. Choose the numbers by
  trying them: the second door should make chapter 1 feel brisk, not frantic.
- "Easy" raises it, "Too fast" sets it to the tempo picked, "Needs work"
  leaves it. Keep it inside sensible limits.
- Show it where the player can see and change it: on the brief ("First pass at
  84 bpm") with minus and plus beside it.

## What stays, what goes

- **Stays:** stars from the best tempo held for four bars (they are now earned
  in the first pass, in "Again, faster" and in practice), points, levels, the
  daily ring and streak, the path and chapters, the warm-up, the brief, the
  instant "I know this", known steps, placement, old saved progress.
- **Goes:** the fixed one-minute ramp as the way a step is played, the result
  card that ended it, and "Again, faster" as a chase to the next star. A star
  earned shows as a short moment on the lesson card or stage and does not
  stop the music.
- **Today's set** keeps playing through by itself. Each item is one first
  pass; the question then shows with a countdown and moves on as "Needs work"
  if nothing is chosen. "Easy" and "Too fast" adjust the base tempo and the
  mark, then the set goes on. No practice phase inside a set.
- **Test out** on a unit: leave its behaviour as it is today.
- **Test mode** is switched off (`HAS_TEST`); keep it working behind its
  switch but design for it being off.

## Quality floor

Same as `docs/ui-redesign.md`. The question and the tempo stepper must fit on
the stage at all five sizes, with every button on screen and at least 40 px on
touch. Nothing in the flow needs a scroll to reach on a phone.
