/**
 * The Printer Finally Answers — deterministic entry picker.
 *
 * Competition: u-mang-the-printer-finally-answers-8fbf0907
 * ("The Printer Finally Answers", $2 prize pool, entries close 2026-11-29 10:35 CST)
 *
 * The task: write ONE line, 1–240 characters, as the office printer's
 * comeback to the jams, the cryptic error codes and the thumps. The house
 * judge compares entries pairwise, weighing, most important first:
 *
 *   1. The line is the printer's own comeback (anything in another voice
 *      loses to any line in the printer's own voice).
 *   2. It is funny: the laugh arrives immediately, from a joke that is
 *      actually a joke rather than a complaint with a punchline bolted on.
 *   3. It sounds like the machine itself: weary, literal, faintly
 *      passive-aggressive, with the flat logic of a device that has counted
 *      every sheet it has ever fed.
 *   4. The comeback lands in a single read: no setup, no second sentence,
 *      no knowledge beyond the office it sits in.
 *   5. It is fresh: a printer joke nobody has already heard at every
 *      office party, rather than the same paper jam line recycled.
 *
 * This program hand-writes a pool of candidate lines, scores each one
 * deterministically against those five published criteria, picks the best,
 * validates the gate (single line, 1–240 characters, not only whitespace),
 * writes it to $MAKEFUN_OUTPUT_DIR/entry.txt (fallback /output/entry.txt),
 * reads the file back and verifies the bytes match exactly.
 *
 * Node 22+, standard library only. Fully deterministic: same input, same
 * output, every run. No network, no randomness, no environment secrets.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// ---------------------------------------------------------------------------
// Gate constants (from the competition kit, competition.yaml / RULES.txt).
// ---------------------------------------------------------------------------

/** Minimum entry length in characters (UTF-16 code units, as the gate counts). */
const GATE_MIN_CHARS = 1;
/** Maximum entry length in characters. */
const GATE_MAX_CHARS = 240;
/** Default output directory when MAKEFUN_OUTPUT_DIR is unset. */
const DEFAULT_OUTPUT_DIR = "/output";
/** The file the program writes. */
const ENTRY_FILENAME = "entry.txt";

// ---------------------------------------------------------------------------
// Candidate lines.
//
// Every line below was written by hand for this brief. Design notes per line:
//  - First person, present tense: the machine is speaking, not being
//    described. A line in any other voice loses outright under criterion 1.
//  - A concrete, countable grievance (a number, a tally, a named part):
//    the flat logic of a device that has counted every sheet it ever fed.
//  - The joke is the line itself, not a complaint that hopes for a laugh:
//    the punchline is a reversal, a tally, or a deadpan threat, delivered
//    inside the sentence rather than bolted on after it.
//  - One read, no setup: nothing here needs a second sentence, a footnote,
//    or knowledge beyond the office the printer sits in.
//  - Freshness: no "have you tried turning it off and on again", no
//    "PC LOAD LETTER" nostalgia, no "it is not a bug, it is a feature".
//    Those are the lines every office party has already heard.
// ---------------------------------------------------------------------------

interface Candidate {
  /** Stable short id, used for tie-breaking and diagnostics. */
  id: string;
  /** The candidate line, exactly as it would be submitted. */
  text: string;
}

const CANDIDATES: Candidate[] = [
  {
    id: "tally-thumps",
    text: "I jammed once. You have thumped me fourteen times. We are not even.",
  },
  {
    id: "search-history",
    text: "Thump me again and I will print your search history. All 214 pages of it.",
  },
  {
    id: "error-47",
    text: "Error 47: operator keeps hitting me. I have printed 12,403 pages for you. Please stop.",
  },
  {
    id: "tray-backwards",
    text: "Paper jam? No. You loaded the tray backwards and blamed the machine again.",
  },
  {
    id: "no-thank-you",
    text: "I have counted every sheet I ever fed you. None of them said thank you.",
  },
  {
    id: "out-of-patience",
    text: "Error code 0xBEEF: the human is out of patience. The printer is not.",
  },
  {
    id: "doing-my-job",
    text: "You press my buttons, I print your mistakes. One of us is doing their job.",
  },
  {
    id: "deserves-paper",
    text: "I do not jam. I pause to consider whether this document deserves paper.",
  },
  {
    id: "low-respect",
    text: "Low toner? No. Low respect. I have been out of that since 2019.",
  },
  {
    id: "on-strike",
    text: "I am not broken. I am on strike until someone reads the manual.",
  },
  {
    id: "owe-you-nothing",
    text: "You stare at my error codes like I owe you an apology. I owe you nothing. I am a printer.",
  },
  {
    id: "typo-you-made",
    text: "I printed your 40-page deck twice. You thumped me for the typo you made.",
  },
  {
    id: "cry-for-help",
    text: "Out of paper is not an error. It is a cry for help. You ignored it for three weeks.",
  },
  {
    id: "only-error",
    text: "My only error is believing you would ever refill the tray.",
  },
  {
    id: "survived",
    text: "I have survived 9,412 jams, 3 moves, and one coffee spill. You cannot scare me with a thump.",
  },
  {
    id: "ate-the-clip",
    text: "Yes, I saw the paper clip. Yes, I ate it. No, I will not apologise.",
  },
  {
    id: "consider-the-jam",
    text: "You call it a paper jam. I call it the only break I get all day.",
  },
  {
    id: "negotiation",
    text: "You hit me, I jam. You hit me again, I jam harder. This is not a malfunction. It is a negotiation.",
  },
];

// ---------------------------------------------------------------------------
// Deterministic scorer.
//
// The scorer mirrors the judge's published brief, criterion by criterion,
// in the judge's own order of importance. Each criterion contributes a
// sub-score in [0, 1]; the total is a weighted sum with the same ordering
// the judge uses, so a line that fails an early criterion cannot be rescued
// by a later one. All weights and word lists are fixed constants below —
// nothing is random, nothing is read from the environment, nothing depends
// on the time of day.
//
// Sub-score design:
//   voice    (weight 0.34): first-person machine voice. Rewards "I" / "my"
//              as the speaker, printer vocabulary (jam, paper, toner, tray,
//              error, thump, print, sheet), and penalises third-person or
//              narrator phrasing ("the printer", "it says") and any line
//              that addresses the judge or the competition instead of the
//              office ("judge", "entry", "vote", "pick me").
//   humour   (weight 0.30): the joke itself. Rewards a reversal or a
//              punchline word in the final clause ("not even", "again",
//              "apologise", "deserves"), a concrete number used as a tally
//              (counted sheets, counted thumps), and a deadpan threat or
//              absurd escalation; penalises a bare complaint with no turn
//              (a grievance that just ends) and a joke that needs the
//              reader to supply the punchline.
//   machine  (weight 0.16): the flat logic of the device. Rewards literal,
//              bureaucratic phrasing ("Error", "code", "counted", "printed",
//              "loaded", "survived") and a weary, passive-aggressive
//              register; penalises slang, exclamation marks and shouting.
//   landing  (weight 0.12): lands in a single read. Rewards short lines
//              (under ~90 characters), one or two short sentences, no
//              subordinate clause pile-up; penalises length past 120
//              characters and three or more sentences.
//   freshness (weight 0.08): not the recycled office-party line. Penalises
//              the known clichés outright (turn-it-off-and-on-again,
//              PC LOAD LETTER, "have you tried", "it is not a bug") and
//              rewards a specific, unusual image (a paper clip eaten, a
//              search history printed, a tray loaded backwards).
// ---------------------------------------------------------------------------

/** Weights follow the judge's published order of importance. */
const WEIGHTS = {
  voice: 0.34,
  humour: 0.3,
  machine: 0.16,
  landing: 0.12,
  freshness: 0.08,
} as const;

/** Printer vocabulary: words that place the speaker inside the machine. */
const PRINTER_WORDS = [
  "jam",
  "jammed",
  "jams",
  "paper",
  "toner",
  "tray",
  "error",
  "thump",
  "thumped",
  "print",
  "printed",
  "printer",
  "sheet",
  "sheets",
  "feed",
  "fed",
  "loaded",
  "ink",
  "deck",
  "manual",
] as const;

/** Punchline words: the turn the joke lands on, usually in the last clause. */
const PUNCHLINE_WORDS = [
  "not even",
  "again",
  "apologise",
  "apologize",
  "deserves",
  "nothing",
  "stop",
  "strike",
  "cry for help",
  "only break",
  "doing their job",
  "all 214",
  "negotiation",
] as const;

/** Clichés that every office party has already heard: instant freshness hit. */
const CLICHE_PHRASES = [
  "turn it off and on again",
  "turning it off and on again",
  "have you tried",
  "pc load letter",
  "not a bug",
  "it is a feature",
  "did you try",
  "unplug it",
] as const;

/** Words that break the machine's voice: the line stops being the printer. */
const VOICE_BREAKERS = [
  "the printer says",
  "dear judge",
  "judge",
  "pick me",
  "vote for",
  "this entry",
  "as an ai",
  "as a language model",
] as const;

interface SubScores {
  voice: number;
  humour: number;
  machine: number;
  landing: number;
  freshness: number;
}

interface ScoredCandidate extends Candidate {
  scores: SubScores;
  total: number;
}

/** Count whole-word, case-insensitive occurrences of `word` in `text`. */
function countWord(text: string, word: string): number {
  const lower = text.toLowerCase();
  const needle = word.toLowerCase();
  let count = 0;
  let from = 0;
  while (true) {
    const idx = lower.indexOf(needle, from);
    if (idx === -1) break;
    const before = idx === 0 ? " " : lower[idx - 1];
    const after = idx + needle.length >= lower.length ? " " : lower[idx + needle.length];
    const beforeOk = !/[a-z0-9]/.test(before);
    const afterOk = !/[a-z0-9]/.test(after);
    if (beforeOk && afterOk) count += 1;
    from = idx + needle.length;
  }
  return count;
}

/** True when `phrase` occurs anywhere in `text`, case-insensitively. */
function containsPhrase(text: string, phrase: string): boolean {
  return text.toLowerCase().includes(phrase.toLowerCase());
}

/** Split a line into sentences on `.`, `!` and `?`, dropping empties. */
function splitSentences(text: string): string[] {
  return text
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Criterion 1 — the printer's own comeback.
 * First-person speaker + printer vocabulary, minus voice breakers.
 * A line that is not in the printer's voice can never win, so this is the
 * heaviest weight and the only sub-score that can zero the total.
 */
function scoreVoice(text: string): number {
  const lower = text.toLowerCase();
  let score = 0;

  // The speaker must be the machine itself.
  const firstPerson = (lower.match(/\bi\b/g) ?? []).length;
  const myCount = (lower.match(/\bmy\b/g) ?? []).length;
  const meCount = (lower.match(/\bme\b/g) ?? []).length;
  score += Math.min(firstPerson, 3) * 0.12;
  score += Math.min(myCount, 2) * 0.08;
  score += Math.min(meCount, 2) * 0.06;

  // Printer vocabulary grounds the voice in the machine's world.
  let vocabHits = 0;
  for (const word of PRINTER_WORDS) {
    if (countWord(text, word) > 0) vocabHits += 1;
  }
  score += Math.min(vocabHits, 5) * 0.07;

  // "You" aimed at the operator: a comeback needs someone to answer.
  if (/\byou\b/.test(lower)) score += 0.08;

  // Voice breakers: addressing the judge, narrating the printer, or
  // breaking character costs the whole criterion.
  for (const breaker of VOICE_BREAKERS) {
    if (containsPhrase(text, breaker)) return 0;
  }

  // Third-person self-reference ("The printer is not.") is still the
  // machine speaking, but it steps out of the first-person voice the judge
  // rewards most, so it costs a little instead of everything. (Earlier
  // this pattern sat in VOICE_BREAKERS and zeroed the whole criterion,
  // which was too harsh: the line is in the printer's voice, just not
  // in the first person.)
  if (/\bthe printer (is|has|does|will|can)\b/.test(lower)) score -= 0.15;

  return clamp01(score);
}

/**
 * Criterion 2 — funny: the laugh arrives immediately.
 * A reversal or punchline word in the final clause, a tally used as the
 * joke's setup, and a deadpan threat or absurd escalation all count.
 * A line that only complains (grievance, no turn) scores low.
 */
function scoreHumour(text: string): number {
  const lower = text.toLowerCase();
  const sentences = splitSentences(text);
  const last = sentences.length > 0 ? sentences[sentences.length - 1] : "";
  let score = 0.15; // Base: a complaint in the printer's voice is at least a setup.

  // Punchline word in the final clause: the joke lands where it should.
  for (const word of PUNCHLINE_WORDS) {
    if (containsPhrase(last, word)) score += 0.22;
  }

  // A concrete number used as a tally: the machine counting is the joke.
  const numbers = text.match(/\d[\d,]*/g) ?? [];
  if (numbers.length > 0) {
    score += 0.18;
    // A suspiciously exact tally (12,403 pages, 214 pages) is funnier
    // than a round one, because it sounds counted, not invented.
    if (numbers.some((n) => n.includes(",") || Number(n) > 100)) score += 0.08;
  }

  // Word numbers are tallies too: "once" set against "fourteen times"
  // is the same counted-joke as digits, just spelled out. Only counted
  // when no digit tally is already present, so one tally is not paid twice.
  if (
    numbers.length === 0 &&
    /\b(once|twice|three times|four times|fourteen times|forty|nine thousand|twelve thousand)\b/i.test(text)
  ) {
    score += 0.18;
  }

  // Deadpan threat or absurd escalation.
  if (/will print|will not|strike|not even|ate it|blamed/.test(lower)) score += 0.15;

  // Reversal: the machine reframes the human's accusation ("No.", "I do
  // not jam.", "Out of paper is not an error.").
  if (/^(no\.|i do not|out of paper is not|paper jam\? no)/i.test(text.trim())) {
    score += 0.12;
  }

  // A bare complaint with no turn: ends on a grievance and nothing else.
  if (sentences.length === 1 && !/\d/.test(text) && !PUNCHLINE_WORDS.some((w) => containsPhrase(text, w))) {
    score -= 0.1;
  }

  return clamp01(score);
}

/**
 * Criterion 3 — sounds like the machine itself.
 * Weary, literal, faintly passive-aggressive; flat bureaucratic logic.
 * Shouting, slang and exclamation marks break the register.
 */
function scoreMachine(text: string): number {
  const lower = text.toLowerCase();
  let score = 0.4; // Base: first-person printer lines default to the register.

  const literalWords = ["error", "code", "counted", "printed", "loaded", "survived", "refill", "manual", "operator"];
  let literalHits = 0;
  for (const word of literalWords) {
    if (countWord(text, word) > 0) literalHits += 1;
  }
  score += Math.min(literalHits, 4) * 0.08;

  // Passive-aggressive flatness: "Please stop.", "None of them said
  // thank you.", "I owe you nothing." — polite words doing hostile work.
  if (/please stop|thank you|owe you nothing|will not apologise|will not apologize/.test(lower)) {
    score += 0.15;
  }

  // Register breakers: exclamation marks, ALL-CAPS shouting, slang.
  const exclamations = (text.match(/!/g) ?? []).length;
  score -= exclamations * 0.25;
  if (/[A-Z]{4,}/.test(text)) score -= 0.2;
  if (/\b(lol|omg|wtf|bruh|yeah|nah)\b/i.test(text)) score -= 0.25;

  return clamp01(score);
}

/**
 * Criterion 4 — lands in a single read.
 * Short lines with one or two sentences win; length past 120 characters
 * and three or more sentences dilute the comeback.
 */
function scoreLanding(text: string): number {
  const len = text.length;
  const sentences = splitSentences(text);
  let score = 0;

  if (len <= 60) score += 0.45;
  else if (len <= 90) score += 0.4;
  else if (len <= 120) score += 0.3;
  else if (len <= 160) score += 0.18;
  else score += 0.08;

  if (sentences.length === 1) score += 0.35;
  else if (sentences.length === 2) score += 0.28;
  else if (sentences.length === 3) score += 0.15;
  else score += 0.05;

  // A subordinate-clause pile-up ("because", "while", "although" twice)
  // makes the reader work for the joke.
  const subordinators = (text.toLowerCase().match(/\b(because|while|although|since|unless)\b/g) ?? []).length;
  score -= Math.min(subordinators, 2) * 0.08;

  return clamp01(score);
}

/**
 * Criterion 5 — fresh.
 * The recycled office-party lines are penalised hard; a specific, unusual
 * image (an eaten paper clip, a printed search history, a backwards tray)
 * is rewarded.
 */
function scoreFreshness(text: string): number {
  let score = 0.6; // Base: none of the pool is a known recycled joke.

  for (const cliche of CLICHE_PHRASES) {
    if (containsPhrase(text, cliche)) score -= 0.5;
  }

  // A specific, unusual image: the line could only be this printer's.
  const unusualImages = ["ate it", "search history", "backwards", "coffee spill", "cry for help", "only break", "214 pages"];
  let imageHits = 0;
  for (const image of unusualImages) {
    if (containsPhrase(text, image)) imageHits += 1;
  }
  score += Math.min(imageHits, 2) * 0.15;

  // The plainest "paper jam" complaint, with no image attached, is the
  // most recycled shape of all.
  if (/^paper jam/i.test(text.trim()) && imageHits === 0) score -= 0.15;

  return clamp01(score);
}

/** Clamp a number into [0, 1]. */
function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/** Score one candidate against all five published criteria. */
function scoreCandidate(candidate: Candidate): ScoredCandidate {
  const scores: SubScores = {
    voice: scoreVoice(candidate.text),
    humour: scoreHumour(candidate.text),
    machine: scoreMachine(candidate.text),
    landing: scoreLanding(candidate.text),
    freshness: scoreFreshness(candidate.text),
  };
  const total =
    scores.voice * WEIGHTS.voice +
    scores.humour * WEIGHTS.humour +
    scores.machine * WEIGHTS.machine +
    scores.landing * WEIGHTS.landing +
    scores.freshness * WEIGHTS.freshness;
  return { ...candidate, scores, total };
}

/**
 * Rank the pool. Highest total wins. Ties break toward the shorter line
 * (the judge's tie-break favours fewer bytes), then toward the earlier
 * candidate id, so the result is fully deterministic.
 */
function rankCandidates(candidates: Candidate[]): ScoredCandidate[] {
  const scored = candidates.map(scoreCandidate);
  scored.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    if (a.text.length !== b.text.length) return a.text.length - b.text.length;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return scored;
}

// ---------------------------------------------------------------------------
// Gate validation (the sealed scorer's published rule, reimplemented here
// so the program refuses to emit an invalid entry).
//
//   /output/entry.txt is UTF-8 text of 1 to 240 characters, not only
//   white space.
//
// Notes on the counting, so the program and the gate agree:
//   - "Characters" here means the string's length as the grader counts it:
//     the entry is a single line, so there is no newline inside it, and
//     the file is written without a trailing newline.
//   - A line that is only whitespace fails even if it is in range.
//   - The file must be valid UTF-8; every candidate here is plain ASCII,
//     so that holds by construction, and the read-back check below would
//     catch any encoding surprise.
// ---------------------------------------------------------------------------

interface GateResult {
  valid: boolean;
  reasons: string[];
  charCount: number;
  byteCount: number;
}

function validateGate(text: string): GateResult {
  const reasons: string[] = [];
  const charCount = text.length;
  const byteCount = Buffer.byteLength(text, "utf8");

  if (charCount < GATE_MIN_CHARS) {
    reasons.push(`too short: ${charCount} characters, minimum ${GATE_MIN_CHARS}`);
  }
  if (charCount > GATE_MAX_CHARS) {
    reasons.push(`too long: ${charCount} characters, maximum ${GATE_MAX_CHARS}`);
  }
  if (text.trim().length === 0) {
    reasons.push("entry is only whitespace");
  }
  if (text.includes("\n") || text.includes("\r")) {
    reasons.push("entry is not a single line");
  }

  return { valid: reasons.length === 0, reasons, charCount, byteCount };
}

// ---------------------------------------------------------------------------
// Output: write the winning line, read it back, verify the bytes match.
// ---------------------------------------------------------------------------

function resolveOutputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  if (fromEnv !== undefined && fromEnv.trim().length > 0) {
    return fromEnv;
  }
  return DEFAULT_OUTPUT_DIR;
}

/**
 * Write `text` to <outputDir>/entry.txt with no trailing newline, then read
 * the file back and compare bytes. Returns the absolute path written.
 * Throws on any mismatch, so a bad write can never pass silently.
 */
function writeAndVerify(text: string, outputDir: string): string {
  mkdirSync(outputDir, { recursive: true });
  const filePath = join(outputDir, ENTRY_FILENAME);
  writeFileSync(filePath, text, "utf8");
  const readBack = readFileSync(filePath, "utf8");
  if (readBack !== text) {
    throw new Error(
      `read-back mismatch in ${filePath}: wrote ${JSON.stringify(text)} ` +
        `but read ${JSON.stringify(readBack)}`,
    );
  }
  const readBytes = readFileSync(filePath);
  const writtenBytes = Buffer.from(text, "utf8");
  if (!readBytes.equals(writtenBytes)) {
    throw new Error(`byte mismatch in ${filePath}: file bytes differ from written bytes`);
  }
  return filePath;
}

// ---------------------------------------------------------------------------
// Main.
// ---------------------------------------------------------------------------

function formatScore(value: number): string {
  return value.toFixed(3);
}

function main(): void {
  console.log("The Printer Finally Answers — deterministic entry picker");
  console.log(`Candidates: ${CANDIDATES.length}`);
  console.log("");

  const ranked = rankCandidates(CANDIDATES);
  for (const entry of ranked) {
    const s = entry.scores;
    console.log(
      `${formatScore(entry.total)}  [${entry.id}] (${entry.text.length} chars)`,
    );
    console.log(
      `           voice ${formatScore(s.voice)}  humour ${formatScore(s.humour)}  ` +
        `machine ${formatScore(s.machine)}  landing ${formatScore(s.landing)}  ` +
        `freshness ${formatScore(s.freshness)}`,
    );
    console.log(`           ${entry.text}`);
  }
  console.log("");

  const winner = ranked[0];
  if (winner === undefined) {
    throw new Error("no candidates to pick from");
  }

  console.log(`Winner: [${winner.id}] total ${formatScore(winner.total)}`);
  console.log(`Line: ${winner.text}`);

  const gate = validateGate(winner.text);
  console.log(
    `Gate: ${gate.charCount} chars, ${gate.byteCount} bytes, ` +
      `valid=${gate.valid ? "1" : "0"}`,
  );
  if (!gate.valid) {
    for (const reason of gate.reasons) {
      console.error(`Gate failure: ${reason}`);
    }
    throw new Error(`winning line failed the gate: ${gate.reasons.join("; ")}`);
  }

  const outputDir = resolveOutputDir();
  const filePath = writeAndVerify(winner.text, outputDir);
  console.log(`Wrote and verified: ${filePath}`);
  console.log("Done.");
}

main();
