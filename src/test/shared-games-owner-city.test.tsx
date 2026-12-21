import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DuoGamesSheet } from "@/components/DuoGames";
import { GROUP_GAMES } from "@/lib/solf-group-games";
import { GAMES } from "@/lib/duo-games";
import { joinDuoQueue } from "@/lib/duo-api";
import { supabase } from "@/lib/duo-supabase";
vi.mock("@/lib/duo-supabase",()=>({supabase:{rpc:vi.fn(async()=>({data:null,error:null}))}}));
describe("Shared game menu",()=>{
 it("uses the same cards and categories, with only XO unavailable",()=>{
  const invite=vi.fn();
  render(<DuoGamesSheet groupGames={GROUP_GAMES} onInvite={invite} onClose={vi.fn()}/>);
  expect(screen.getByRole("dialog")).toHaveClass("games-sheet");
  for(const g of GAMES) expect(screen.getByRole("button",{name:new RegExp(g.name.replace(/[؟?]/g,"."))})).toHaveClass("game-tile");
  expect(screen.getByRole("button",{name:/إكس أو/})).toBeDisabled();
  fireEvent.click(screen.getByRole("tab",{name:"سريعة"}));
  fireEvent.click(screen.getByRole("button",{name:/حجرة ورقة مقص/}));
  expect(invite).toHaveBeenCalledWith(expect.objectContaining({id:"rps"}));
 });
 it("forwards the selected owner city while ordinary matching sends null",async()=>{
  const input={latitude:24.7136,longitude:46.6753,nickname:"",preference:"all" as const};
  await joinDuoQueue({...input,ownerCity:"الرياض"});
  expect(supabase.rpc).toHaveBeenLastCalledWith("duo_join_queue_v2",expect.objectContaining({p_city:"الرياض",p_lat:24.7136,p_lng:46.6753}));
  await joinDuoQueue(input);
  expect(supabase.rpc).toHaveBeenLastCalledWith("duo_join_queue_v2",expect.objectContaining({p_city:null}));
 });
});
