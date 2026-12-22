import { describe, expect, it } from "vitest";
import { rockPaperScissorsWinner, scoreGuess, ticTacToeWinner } from "@/lib/solf";
import { joinFailure } from "@/lib/solf-api";
import { chatDistance, nicknameLabel, peerIsStale, PREFERENCE_OPTIONS, SUGGESTION_MAX } from "@/lib/solf-upgrades";

describe("Duo matching refusals", () => {
  it("shows the outside-the-Gulf screen when the database blocks the country", () => expect(joinFailure("duo_country_blocked")).toBe("blocked"));
  it("shows the maintenance screen during maintenance", () => expect(joinFailure("Maintenance")).toBe("maintenance"));
  it("shows the connection error for anything else", () => expect(joinFailure("function not found")).toBe("error"));
});

describe("Duo game rules", () => {
  it("scores rock beating scissors", () => expect(rockPaperScissorsWinner("rock", "scissors")).toBe(1));
  it("recognises a tic-tac-toe row", () => expect(ticTacToeWinner(["X", "X", "X", null, "O", null, "O", null, null])).toBe("X"));
  it("scores exact and misplaced digits separately", () => expect(scoreGuess("123", "132")).toEqual({ exact: 1, close: 2 }));
});



describe("Duo quick setup", () => {
  it("shows the default name when no nickname is given", () => expect(nicknameLabel("  ")).toBe("متصل مجهول"));
  it("keeps a chosen nickname", () => expect(nicknameLabel("سارة")).toBe("سارة"));
  it("defaults the distance preference to everyone", () => expect(PREFERENCE_OPTIONS[0]?.id).toBe("all"));
  it("limits suggestions to 300 characters", () => expect(SUGGESTION_MAX).toBe(300));
});

describe("Privacy and connection states", () => {
  it("does not invent a distance if either location is missing", () => {
    expect(chatDistance(null, null, 0, 0, () => 99)).toBeNull();
    expect(chatDistance(0, 0, 0, null, () => 99)).toBeNull();
    expect(chatDistance(0, 0, 0, 0, () => 0)).toBe(0);
  });
  it("marks a peer stale only after the grace period", () => {
    const lastSeen = "2026-01-01T00:00:00.000Z";
    const now = Date.parse(lastSeen);
    expect(peerIsStale(lastSeen, now + 35000)).toBe(false);
    expect(peerIsStale(lastSeen, now + 35001)).toBe(true);
  });
  it("bounds a display nickname to 20 characters", () => {
    expect(nicknameLabel("س".repeat(100))).toHaveLength(20);
  });
});
