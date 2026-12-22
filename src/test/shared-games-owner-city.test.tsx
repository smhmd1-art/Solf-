import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DuoGamesSheet } from "@/components/SolfGames";
import { GROUP_GAMES } from "@/lib/solf-group-games";
import { GAMES } from "@/lib/solf-games";
import { joinDuoQueue } from "@/lib/solf-api";
import { supabase } from "@/lib/solf-supabase";
vi.mock("@/lib/solf-supabase",()=>({supabase:{rpc:vi.fn(async()=>({data:null,error:null}))}}));
describe("Shared game menu",()=>{
 it("uses the same cards and categories, with only XO unavailable",()=>{
  const invite=vi.fn();
  render(<DuoGamesSheet groupGames={GROUP_GAMES} onInvite={invite} onClose={vi.fn()}/>);
  expect(screen.getByRole("dialog")).toHaveClass("games-sheet");
  const tiles=screen.getAllByRole("button").filter(button=>button.classList.contains("game-tile"));
  for(const g of GAMES) expect(tiles.some(button=>button.textContent?.includes(g.name))).toBe(true);
  expect(screen.getByRole("button",{name:/إكس أو/})).toBeDisabled();
  fireEvent.click(screen.getByRole("tab",{name:"سريعة"}));
  fireEvent.click(screen.getByRole("button",{name:/حجرة ورقة مقص/}));
  expect(invite).toHaveBeenCalledWith(expect.objectContaining({id:"rps"}));
 });
 it("searches the shared catalog and only chooses an available matching game",async()=>{
  const invite=vi.fn();
  const close=vi.fn();
  render(<DuoGamesSheet groupGames={GAMES.filter(g=>g.id==="cities")} hideUnavailable onInvite={invite} onClose={close}/>);
  expect(screen.queryByRole("button",{name:/إكس أو/})).not.toBeInTheDocument();
  const search=screen.getByRole("searchbox",{name:"ابحث عن لعبة"});
  fireEvent.change(search,{target:{value:"لا توجد لعبة"}});
  expect(screen.getByRole("button",{name:/لعبة عشوائية/})).toBeDisabled();
  fireEvent.click(screen.getByRole("button",{name:"مسح البحث"}));
  fireEvent.click(screen.getByRole("button",{name:/لعبة عشوائية/}));
  expect(invite).toHaveBeenCalledWith(expect.objectContaining({id:"cities"}));
  fireEvent.keyDown(screen.getByRole("dialog"),{key:"Escape"});
  await waitFor(()=>expect(close).toHaveBeenCalledTimes(1));
 });
 it("forwards the selected owner city while ordinary matching sends null",async()=>{
  const input={latitude:24.7136,longitude:46.6753,nickname:"",preference:"all" as const};
  await joinDuoQueue({...input,ownerCity:"الرياض"});
  expect(supabase.rpc).toHaveBeenLastCalledWith("duo_join_queue_v2",expect.objectContaining({p_city:"الرياض",p_lat:24.7136,p_lng:46.6753}));
  await joinDuoQueue(input);
  expect(supabase.rpc).toHaveBeenLastCalledWith("duo_join_queue_v2",expect.objectContaining({p_city:null}));
 });
});
