import {describe,expect,it} from "vitest";
import {ROOM_GAMES, parseRoomGame, roomGameStart, roomGameAnswer, roomGameStop, roomGameState, nextRoomGameSeed} from "@/lib/solf-room-games";
import type {RoomMessage,RoomSnapshot} from "@/lib/solf-rooms";
const startId="00000000-0000-0000-0000-000000000001";
const time=Date.parse("2026-12-22T12:00:00Z");
const message=(body:string,member="a",at=0,id=startId):RoomMessage=>({id,member,nickname:member,body,kind:"text",createdAt:new Date(time+at).toISOString()});
const snapshot=(messages:RoomMessage[]):RoomSnapshot=>({id:"r",title:"room",kind:"friends",owner:true,me:"a",game:null,seed:null,pinned:null,retentionDays:null,members:[{id:"a",nickname:"A",owner:true},{id:"b",nickname:"B",owner:false}],messages});
describe("Persistent timed room games",()=>{
 it("provides more playable games with options and identical deterministic rounds",()=>{
  expect(ROOM_GAMES.length).toBe(14);
  for(const game of ROOM_GAMES){
   const e=message(roomGameStart(game.id,42));
   const a=roomGameState(snapshot([e]));
   expect(a?.round).toEqual(roomGameState(snapshot([e]))?.round);
   expect(a?.round.options.length).toBeGreaterThan(1);
   expect(a?.deadline).toBeGreaterThanOrEqual(time+20000);
  }
 });
 it("counts the first valid choice only and rejects late, unrelated, or unauthorized events",()=>{
  const state=roomGameState(snapshot([message(roomGameStart("cities",42)),message(roomGameAnswer(startId,1),"b",1000),message(roomGameAnswer(startId,2),"b",2000),message(roomGameAnswer(startId,99),"a",3000),message(roomGameStart("flags",12),"b",4000),message(roomGameAnswer(startId,0),"a",20000)]));
  expect(state?.game.id).toBe("cities");expect([...state!.answers]).toEqual([["b",1]]);
 });
 it("does not treat chat or envelopes as events",()=>{
  expect(parseRoomGame(message("🎮 جدة"))).toBeNull();
  expect(parseRoomGame({...message(roomGameStart("cities",42)),kind:"envelope"})).toBeNull();
  expect(parseRoomGame(message(roomGameAnswer("invalid",1)))).toBeNull();
 });
 it("does not let nonowners close a private game and resets after an authorized stop",()=>{
  const start=message(roomGameStart("cities",42));
  expect(roomGameState(snapshot([start,message(roomGameStop(startId),"b",1000)]))).not.toBeNull();
  expect(roomGameState(snapshot([start,message(roomGameStop(startId),"a",1000)]))).toBeNull();
 });
 it("does not repeat the same bank index on the next challenge",()=>{
  const current=roomGameState(snapshot([message(roomGameStart("cities",42))]))!;
  expect(nextRoomGameSeed(current.game,current)%current.game.pool).not.toBe(42%current.game.pool);
 });
});
