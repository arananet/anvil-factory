# 0027, The replay plays by what it sees

Adopted 2027-01-02.

## Context

The journey is written before the product exists. Until now it was a list of inputs with fixed durations, so it guessed distances and timings nobody could know. Umbral run 53215360386 spent seven builder attempts on matching those guesses and never reached the reviewers. An independent player finished the same game four times out of four.

## Decision

- A phase can end with `play`: rules that choose the next input by what is visible, repeated until the phase shows its outcome. It works for any product with a page.
- The contract tells the test-writer to use it for everything that depends on position, aim, rhythm, chance or waiting. Plain actions stay for menus and fixed controls.
- `play` reads only what a person can see, uses real keys and touches, varies its timing with a fixed seed and has a limit of time. It cannot run scripts or grant an outcome.
- A product that cannot be finished still fails. The failure says what was on the screen and how often each rule was used.
- `anvil look --journey` lets the builder take the same exam before it delivers.
- Touches find their controls in one question to the page, so quick double taps arrive in time on narrow screens.

## Evidence

The product of that run passes at both sizes, with the keyboard and with its touch buttons, once its journey plays this way.

## Limits

- The rules are only as good as the cues the product shows. A product without visible cues is hard to play, for people too.
- An outcome that is over before its picture is taken is accepted from its visible text and marked `brief` in the trace.
- Journeys with only fixed inputs are still accepted, because filed ones use them.
