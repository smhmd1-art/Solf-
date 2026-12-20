import { describe, expect, it } from "vitest";
import { CITY_FAME_QUESTIONS, CITY_GUESS_QUESTIONS, DIALECT_QUESTIONS, GULF_WORDS, COMPATIBILITY_QUESTIONS, SALFA_PROMPTS, quizOptions, seededRandom, shuffle } from "@/data/gulfData";
import { GAMES, buildRounds, gameInfo, gameMessage, parseGameMessage, roundPoints } from "@/lib/duo-games";

describe("Gulf question bank", () => {
  it("holds curated Gulf questions and everyday words", () => {
    expect(CITY_GUESS_QUESTIONS.length + CITY_FAME_QUESTIONS.length).toBe(35);
    expect(DIALECT_QUESTIONS).toHaveLength(315);
    expect(GULF_WORDS).toHaveLength(119);
    expect(COMPATIBILITY_QUESTIONS).toHaveLength(35);
  });
  it("offers at least 25 conversation starters", () => expect(SALFA_PROMPTS.length).toBeGreaterThanOrEqual(25));
  it("shuffles without losing or repeating items", () => expect(shuffle([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]));
  it("gives the right answer plus three different wrong ones from the same list", () => {
    const { options, correct } = quizOptions(CITY_FAME_QUESTIONS, 0, seededRandom(7));
    const answers = CITY_FAME_QUESTIONS[0]!.slice(1);
    expect(new Set(options).size).toBe(4);
    expect(options[correct]).toBe(CITY_FAME_QUESTIONS[0]?.[1]);
    expect(options.every((option) => answers.includes(option))).toBe(true);
  });
});

describe("Game invites", () => {
  it("lists fourteen games", () => expect(GAMES).toHaveLength(14));
  it("builds every question game with full rounds, real prompts and no repeated options", () => {
    for (const game of GAMES.filter((item) => item.pool > 0)) {
      const rounds = buildRounds(game, [...Array.from({ length: game.rounds }, (_, index) => game.pool - 1 - index), 42].join("."));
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
    expect(parseGameMessage("::GAME2_ACCEPT::rps::ab12::99")).toMatchObject({ kind: "accept", data: "99" });
    expect(parseGameMessage("::GAME2_DECLINE::xo::ab12")?.kind).toBe("decline");
  });
  it("treats ordinary text and unknown games as normal messages", () => {
    expect(parseGameMessage("هلا")).toBeNull();
    expect(parseGameMessage("::GAME2_INVITE::chess::ab12")).toBeNull();
  });
  it("builds the same five rounds on both phones from the accept message", () => {
    const game = gameInfo("dialects")!;
    expect(buildRounds(game, "3.20.41.37.12.555")).toEqual(buildRounds(game, "3.20.41.37.12.555"));
    expect(buildRounds(game, "3.20.41.37.12.555")).toHaveLength(5);
  });
  it("synchronizes both new games and has one correct symbol per board",()=>{
    const spot=gameInfo("spot")!;
    const boards=buildRounds(spot,"457");
    expect(boards).toEqual(buildRounds(spot,"457"));
    expect(boards).toHaveLength(5);
    for (const board of boards) expect(board.options.filter(v=>v===board.options[board.correct!])).toHaveLength(1);
    const mind=gameInfo("mind")!;
    const rounds=buildRounds(mind,"2.4.6.1.5.333");
    expect(rounds).toEqual(buildRounds(mind,"2.4.6.1.5.333"));
    expect(roundPoints(mind.kind,rounds[0]!,2,2)).toEqual([1,1]);
    expect(parseGameMessage("::GAME2_ACCEPT::mind::ab12::bad")).toBeNull();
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
