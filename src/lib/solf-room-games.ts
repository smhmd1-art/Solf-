import { GAMES, buildRounds, type GameInfo, type Round } from "@/lib/solf-games";
import type { RoomMessage, RoomSnapshot } from "@/lib/solf-rooms";

// Shared room events are transported by the existing authenticated room RPC. They are not chat bubbles.
export const ROOM_GAMES = GAMES.filter(g => g.kind === "quiz" || g.kind === "match" || g.kind === "number" || g.kind === "rps");
const PREFIX = "::SOLF_ROOM_GAME_V1::";
const ID = /^[0-9a-f-]{36}$/i;
export const roomGameSeconds = (game: GameInfo) => Math.max(20, game.seconds);
export const roomGameStart = (game: string, seed: number) => PREFIX + "start:" + game + ":" + seed;
export const roomGameAnswer = (id: string, choice: number) => PREFIX + "answer:" + id + ":" + choice;
export const roomGameStop = (id: string) => PREFIX + "stop:" + id;

export function parseRoomGame(message: RoomMessage) {
 if (message.kind !== "text" || !message.body.startsWith(PREFIX)) return null;
 const [kind, id, raw, ...tail] = message.body.slice(PREFIX.length).split(":");
 if (tail.length) return null;
 if (kind === "start") {
  const game = ROOM_GAMES.find(g => g.id === id);
  if (!game || !/^\d{1,9}$/.test(raw ?? "")) return null;
  const seed = Number(raw);
  const built = buildRounds(game, "v3." + (seed % Math.max(1, game.pool)) + "." + seed)[0];
  if (!built) return null;
  const round = game.id === "who" ? {...built, options: ["أنا", "مو أنا"]} : built;
  return {kind, game, round, seed} as const;
 }
 if (!ID.test(id ?? "")) return null;
 if (kind === "answer" && /^\d{1,2}$/.test(raw ?? "")) return {kind, id, choice: Number(raw)} as const;
 if (kind === "stop" && raw === undefined) return {kind, id} as const;
 return null;
}
export type RoomGameState = {id: string; game: GameInfo; round: Round; seed: number; deadline: number; answers: Map<string, number>};
export function roomGameState(snapshot: RoomSnapshot): RoomGameState | null {
 let current: RoomGameState | null = null;
 const members = new Map(snapshot.members.map(m => [m.id, m]));
 for (const message of snapshot.messages) {
  const event = parseRoomGame(message);
  const member = members.get(message.member);
  const timestamp = Date.parse(message.createdAt);
  if (!event || !member || !Number.isFinite(timestamp)) continue;
  const canControl = member.owner || snapshot.kind === "public";
  if (event.kind === "start" && canControl && ID.test(message.id)) {
   if (current && timestamp < current.deadline) continue;
   current = {id: message.id, game: event.game, round: event.round, seed: event.seed, deadline: timestamp + roomGameSeconds(event.game)*1000, answers: new Map()};
  } else if (event.kind === "stop" && canControl && current?.id === event.id) {
   current = null;
  } else if (event.kind === "answer" && current?.id === event.id && timestamp < current.deadline && event.choice < current.round.options.length && !current.answers.has(member.id)) {
   current.answers.set(member.id, event.choice);
  }
 }
 return current;
}
export function nextRoomGameSeed(game: GameInfo, previous?: RoomGameState | null) {
 let seed = Math.floor(Math.random()*1_000_000_000);
 if (previous?.game.id === game.id && game.pool > 1 && seed % game.pool === previous.seed % game.pool) seed = (seed + 1) % 1_000_000_000;
 return seed;
}
