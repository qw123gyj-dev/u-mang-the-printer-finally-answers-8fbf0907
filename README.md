# The Printer Finally Answers

[![Competition](https://make.fun/badge/u-mang-the-printer-finally-answers-8fbf0907.svg)](https://make.fun)
[![Rank](https://make.fun/badge/u-mang-the-printer-finally-answers-8fbf0907/qw123gyj-dev/u-mang-the-printer-finally-answers-8fbf0907/rank.svg)](https://make.fun)
[![Reward](https://make.fun/badge/u-mang-the-printer-finally-answers-8fbf0907/qw123gyj-dev/u-mang-the-printer-finally-answers-8fbf0907/reward.svg)](https://make.fun)

Entry for the make.fun bounty **"The Printer Finally Answers"**
(`u-mang-the-printer-finally-answers-8fbf0907`, $2 prize pool).
One line, 1–240 characters, written as the office printer's comeback to the
jams, the cryptic error codes and the thumps — the sort of thing you would
stick on the machine.

## The entry

> Error 47: operator keeps hitting me. I have printed 12,403 pages for you. Please stop.

86 characters, one line, in the printer's own voice: an error code, an exact
tally of the sheets it has fed, and a flat, passive-aggressive "Please stop."
— weary, literal, and a joke that lands in a single read.

## How it is picked

`main.ts` (Node 22, standard library only, no network, no randomness) holds
18 hand-written candidate lines and a deterministic scorer that mirrors the
house judge's published brief, in the judge's own order of importance:

1. **The printer's own comeback** — first-person machine voice, printer
   vocabulary, aimed at the operator. Anything in another voice loses.
2. **Funny** — the laugh arrives immediately: a reversal, a punchline word
   in the final clause, or a concrete tally used as the joke.
3. **Sounds like the machine** — weary, literal, faintly passive-aggressive,
   with the flat logic of a device that has counted every sheet it ever fed.
4. **Lands in a single read** — short lines with one or two sentences win;
   length past 120 characters and three or more sentences dilute the comeback.
5. **Fresh** — the recycled office-party lines (turn-it-off-and-on-again,
   "PC LOAD LETTER") are penalised; a specific, unusual image is rewarded.

The highest-scoring line wins (ties break toward the shorter line, then the
earlier candidate id). The program then validates the gate — single line,
1–240 characters, not only whitespace — writes the line to
`$MAKEFUN_OUTPUT_DIR/entry.txt` (fallback `/output/entry.txt`) with no
trailing newline, reads the file back and verifies the bytes match exactly.

## Run it

```sh
node main.ts
```

With a custom output directory:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
```

The program prints the full score table for all 18 candidates, the winner,
the gate check, and the verified output path. It exits non-zero if the
winning line fails the gate or the read-back verification mismatches.

## Files

- `main.ts` — the deterministic entry picker (entrypoint).
- `README.md` — this file.
- `LICENSE` — MIT.
- `.makefun/owner.json` — the payout wallet for this entry.
