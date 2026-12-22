import {describe,it,expect} from "vitest";
import {groupGameStart,groupGameAnswer,parseGroupGame,groupGameState} from "@/lib/solf-group-games";
describe("Shared group games",()=>{
 const id="12345678-1234-1234-1234-123456789012",start=groupGameStart("cities",1123);
 it("accepts only compatible game markers",()=>{expect(parseGroupGame(start)?.kind).toBe("start");expect(parseGroupGame(groupGameStart("xo",1))).toBeNull();expect(parseGroupGame("hello")).toBeNull();});
 it("supports group adaptations",()=>{for(const game of ["rps","number","truth","word","who","predict"])expect(parseGroupGame(groupGameStart(game,23))?.kind).toBe("start");});
 it("supports votes for the fifth and sixth seats",()=>{const s=groupGameState([{id,sender_slot:1,body:groupGameStart("who",23)},{id:"a",sender_slot:5,body:groupGameAnswer(id,5)},{id:"b",sender_slot:6,body:groupGameAnswer(id,4)}],6);expect(s?.round.options).toHaveLength(6);expect(s?.answers).toEqual({5:5,6:4});});
 it("shares one question and records each member's first answer",()=>{const state=groupGameState([{id,sender_slot:1,body:start},{id:"a",sender_slot:2,body:groupGameAnswer(id,0)},{id:"b",sender_slot:2,body:groupGameAnswer(id,1)},{id:"c",sender_slot:3,body:groupGameAnswer(id,1)}]);expect(state?.answers).toEqual({2:0,3:1});expect(state?.round.prompt).toBeTruthy();});
});
