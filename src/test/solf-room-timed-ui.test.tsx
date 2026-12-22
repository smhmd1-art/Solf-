import {fireEvent,render,screen,within,waitFor} from "@testing-library/react";
import {describe,expect,it,vi} from "vitest";
import {SolfRooms} from "@/components/SolfRooms";
import {roomRpc,type RoomSnapshot} from "@/lib/solf-rooms";
import {roomGameStart,roomGameState,parseRoomGame} from "@/lib/solf-room-games";
vi.mock("@/lib/solf-rooms",async importOriginal=>({...await importOriginal<typeof import("@/lib/solf-rooms")>(),roomRpc:vi.fn()}));
const id="00000000-0000-0000-0000-000000000001";
function fixture(age=0):RoomSnapshot{
 return {id:"room",me:"a",title:"غرفة الأصحاب",kind:"friends",owner:true,game:null,seed:null,pinned:null,retentionDays:null,members:[{id:"a",nickname:"أنا",owner:true},{id:"b",nickname:"رفيق",owner:false}],messages:[{id,member:"a",nickname:"أنا",kind:"text",body:roomGameStart("cities",42),createdAt:new Date(Date.now()-age).toISOString()}]};
}
function backend(snapshot:RoomSnapshot){
 vi.mocked(roomRpc).mockImplementation(async(action,data)=>{
  if(action==="list")return [{id:"room",title:snapshot.title,kind:"friends",joined:true,owner:true}] as never;
  if(action==="send"){snapshot.messages.push({id:"00000000-0000-0000-0000-000000000002",member:"a",nickname:"أنا",body:String(data?.body),kind:"text",createdAt:new Date().toISOString()});return {ok:true} as never;}
  return {...snapshot,messages:[...snapshot.messages]} as never;
 });
}
async function enter(){render(<SolfRooms onExit={vi.fn()}/>);fireEvent.click(screen.getByRole("tab",{name:"الأصحاب"}));fireEvent.click(await screen.findByRole("button",{name:/غرفة الأصحاب/}));await screen.findByRole("progressbar");}
describe("Timed room game UI",()=>{
 it("hides answer events from chat and reveals no correctness while the timer runs",async()=>{
  const snapshot=fixture();backend(snapshot);await enter();
  const stage=roomGameState(snapshot)!;const wrong=stage.round.options.findIndex((_,i)=>i!==stage.round.correct);
  fireEvent.click(screen.getByRole("button",{name:stage.round.options[wrong]}));
  await waitFor(()=>expect(screen.getByText(/تم تسجيل اختيارك/)).toBeInTheDocument());
  expect(screen.queryByText(/الإجابة الصحيحة:/)).not.toBeInTheDocument();
  expect(screen.getByRole("button",{name:stage.round.options[wrong]})).toBeDisabled();
  const chat=screen.getByLabelText("رسائل القروب");
  expect(within(chat).queryByText(stage.round.options[wrong])).not.toBeInTheDocument();
  expect(parseRoomGame(snapshot.messages.at(-1)!)?.kind).toBe("answer");
  fireEvent.click(screen.getByRole("button",{name:"تصغير اللعبة"}));
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  expect(screen.getByRole("textbox",{name:"رسالتك"})).toBeInTheDocument();
 });
 it("reveals the correct answer only for an expired round",async()=>{
  const snapshot=fixture(25000);backend(snapshot);await enter();
  expect(screen.getByText(/الإجابة الصحيحة:/)).toBeInTheDocument();
  expect(screen.getByRole("button",{name:"تحدٍ جديد"})).toBeEnabled();
 });
});
