import { describe, expect, it } from "vitest";
import { CITY_FAME_QUESTIONS, CITY_GUESS_QUESTIONS, DIALECT_QUESTIONS, GULF_WORDS, COMPATIBILITY_QUESTIONS, SALFA_PROMPTS, quizOptions, seededRandom, shuffle } from "@/data/gulfData";
import { GAMES, buildRounds, gameInfo, gameMessage, newGameData, parseGameMessage, roundPoints } from "@/lib/duo-games";

import { CITY_V3, DIALECT_V3 } from "@/data/solefGameBank";

describe("Gulf question bank", () => {
  it("holds 80 city questions, at least 150 everyday dialect words, 160 words and 35 compatibility questions", () => {
    expect(CITY_GUESS_QUESTIONS.length + CITY_FAME_QUESTIONS.length).toBe(80);
    expect(DIALECT_QUESTIONS.length).toBeGreaterThanOrEqual(150);
    expect(new Set(DIALECT_QUESTIONS.map((item) => item[1])).size).toBe(DIALECT_QUESTIONS.length);
    expect(GULF_WORDS).toHaveLength(160);
    expect(COMPATIBILITY_QUESTIONS).toHaveLength(35);
  });
  it("offers at least 25 conversation starters", () => expect(SALFA_PROMPTS.length).toBeGreaterThanOrEqual(25));
  it("shuffles without losing or repeating items", () => expect(shuffle([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]));
  it("gives the right answer plus three different wrong ones from the same list", () => {
    const { options, correct } = quizOptions(CITY_FAME_QUESTIONS, 0, seededRandom(7));
    const answers = CITY_FAME_QUESTIONS.map((item) => item[1]);
    expect(new Set(options).size).toBe(4);
    expect(options[correct]).toBe(CITY_FAME_QUESTIONS[0]?.[1]);
    expect(options.every((option) => answers.includes(option))).toBe(true);
  });
});

describe("Game invites", () => {
  it("lists 18 distinct games", () => {
    expect(GAMES).toHaveLength(18);
    expect(new Set(GAMES.map((game) => game.id)).size).toBe(GAMES.length);
  });
  it("builds every question game with full rounds, real prompts and no repeated options", () => {
    for (const game of GAMES.filter((item) => item.pool > 0)) {
      const rounds = buildRounds(game, ["v3", ...Array.from({ length: game.rounds }, (_, index) => game.pool - 1 - index), 42].join("."));
      expect(rounds).toHaveLength(game.rounds);
      for (const round of rounds) {
        expect(round.prompt.length).toBeGreaterThan(0);
        expect(new Set(round.options).size).toBe(round.options.length);
        expect(round.options.every((option) => option.length > 0)).toBe(true);
      }
    }
  });
  it("reads an invite, an accept and a decline", () => {
    expect(parseGameMessage(gameMessage("invite", "cities", "ab12"))).toMatchObject({ kind: "invite", inviteId: "ab12" });
    expect(parseGameMessage("::GAME_ACCEPT::rps::ab12::99")).toMatchObject({ kind: "accept", data: "99" });
    expect(parseGameMessage("::GAME_DECLINE::xo::ab12")?.kind).toBe("decline");
  });
  it("treats ordinary text and unknown games as normal messages", () => {
    expect(parseGameMessage("هلا")).toBeNull();
    expect(parseGameMessage("::GAME_INVITE::chess::ab12")).toBeNull();
  });
  it("builds the same five rounds on both phones from the accept message", () => {
    const game = gameInfo("dialects")!;
    expect(buildRounds(game, "3.20.41.77.120.555")).toEqual(buildRounds(game, "3.20.41.77.120.555"));
    expect(buildRounds(game, "3.20.41.77.120.555")).toHaveLength(5);
  });
  it("plays rock paper scissors over three rounds", () => expect(buildRounds(gameInfo("rps")!, "5")).toHaveLength(3));
});

describe("Round scoring", () => {
  const quiz = { prompt: "", options: ["a", "b", "c", "d"], correct: 2 };
  it("gives a quiz point only for the right answer", () => expect(roundPoints("quiz", quiz, 2, 0)).toEqual([1, 0]));
  it("gives no point for an unanswered quiz round", () => expect(roundPoints("quiz", quiz, undefined, undefined)).toEqual([0, 0]));
  it("counts a compatibility match only when both pick the same", () => {
    expect(roundPoints("match", { ...quiz, correct: null }, 1, 1)).toEqual([1, 1]);
    expect(roundPoints("match", { ...quiz, correct: null }, 1, 0)).toEqual([0, 0]);
  });
  it("lets rock beat scissors", () => expect(roundPoints("rps", { ...quiz, correct: null }, 0, 2)).toEqual([1, 0]));
  it("gives the number point to the closer guess", () => expect(roundPoints("number", { ...quiz, correct: 4 }, 3, 8)).toEqual([1, 0]));
});

describe("questions already played", () => {
  it("are skipped on the phone that did not pick them", async () => {
    const { markUsed, pickUnused } = await import("@/data/gulfData");
    window.localStorage.removeItem("duo_used_repeat-test");
    markUsed("repeat-test", [0, 1, 2]);
    expect(pickUnused("repeat-test", 5, 2).sort()).toEqual([3, 4]);
  });
});

describe("truth or dare bank", () => {
  it("has a dare for every truth question and no repeated words", async () => {
    const { TRUTH_PROMPTS, DARE_PROMPTS } = await import("@/data/gulfData");
    expect(DARE_PROMPTS).toHaveLength(TRUTH_PROMPTS.length);
    expect(new Set(GULF_WORDS).size).toBe(GULF_WORDS.length);
  });
});

describe("Current Gulf quiz banks", () => {
  for (const [id, bank] of [["cities", CITY_V3], ["dialects", DIALECT_V3]] as const) {
    it(`validates every ${id} answer and prompt in the v3 bank`, () => {
      const game = gameInfo(id)!;
      expect(game.pool).toBe(bank.length);
      expect(new Set(bank.map((row) => row[0])).size).toBe(bank.length);
      for (const [index, row] of bank.entries()) {
        const round = buildRounds(game, `v3.${index}.555`)[0]!;
        expect(round.prompt).toBe(row[0]);
        expect(round.options).toHaveLength(4);
        expect(new Set(round.options).size).toBe(4);
        expect(round.options[round.correct!]).toBe(row[1]);
        expect(round.options.every((option) => option.trim().length > 0)).toBe(true);
      }
    });

    it(`does not repeat ${id} questions in consecutive fresh games`, () => {
      window.localStorage.removeItem(`duo_used_${id}_v3`);
      try {
        const game = gameInfo(id)!;
        const first = newGameData(game);
        const second = newGameData(game);
        expect(buildRounds(game, first)).toEqual(buildRounds(game, first));
        const picks = (data: string) => data.split(".").slice(1, -1);
        expect(new Set([...picks(first), ...picks(second)]).size).toBe(game.rounds * 2);
      } finally {
        window.localStorage.removeItem(`duo_used_${id}_v3`);
      }
    });
  }
});

describe("Gulf prediction game",()=>{
 it("alternates guessing roles and builds six reproducible rounds",()=>{const g=gameInfo("predict")!;const data="v3.0.1.2.3.4.5.55";const r=buildRounds(g,data);expect(r).toHaveLength(6);expect(r).toEqual(buildRounds(g,data));expect(r.map(x=>x.describer)).toEqual(["inviter","acceptor","inviter","acceptor","inviter","acceptor"]);});
 it("awards only the guesser on a correct prediction and not for missing answers",()=>{const g=gameInfo("predict")!;const [a,b]=buildRounds(g,"v3.0.1.55");expect(roundPoints("predict",a!,1,1)).toEqual([0,1]);expect(roundPoints("predict",b!,0,0)).toEqual([1,0]);expect(roundPoints("predict",a!,0,1)).toEqual([0,0]);expect(roundPoints("predict",a!,undefined,undefined)).toEqual([0,0]);});
});
