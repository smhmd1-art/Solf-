import {describe,it,expect} from "vitest";
import {inviteCode,inviteLink,inviteText,savedRoomIds,validStars} from "@/lib/solf-rooms";
const code="1234567890abcdef1234567890abcdef";
describe("Solf persistent rooms",()=>{
 it("accepts only exact invite codes and fragments",()=>{expect(inviteCode(code.toUpperCase())).toBe(code);expect(inviteCode("https://solf-sa.vercel.app/#room="+code)).toBe(code);expect(inviteCode("1234")).toBe("");expect(inviteCode(code+"x")).toBe("");});
 it("keeps the invite in the URL fragment",()=>{expect(inviteLink("https://solf-sa.vercel.app/",code)).toBe("https://solf-sa.vercel.app/#room="+code);expect(()=>inviteLink("https://solf-sa.vercel.app","bad")).toThrow();expect(inviteText("أصحابي",inviteLink("https://solf-sa.vercel.app",code))).toContain(code);});
 it("saves memberships and not unjoined public groups",()=>{expect(savedRoomIds([{id:"1",title:"أ",kind:"public",joined:false,owner:false},{id:"2",title:"ب",kind:"friends",joined:true,owner:true}])).toEqual(["2"]);});
 it("never invents a star count",()=>{expect(validStars(0)).toBe(0);expect(validStars(12)).toBe(12);expect(validStars(null)).toBeNull();expect(validStars(-1)).toBeNull();expect(validStars("10")).toBeNull();});
});
