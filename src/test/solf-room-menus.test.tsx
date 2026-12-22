import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SolfRooms } from "@/components/SolfRooms";
vi.mock("@/lib/solf-rooms",async importOriginal=>{
 const original=await importOriginal<typeof import("@/lib/solf-rooms")>();
 return {...original,roomRpc:vi.fn(async(action:string)=>action==="list"?[{id:"public-1",title:"مجلس السوالف",kind:"public",joined:false,owner:false}]:[])};
});
describe("Solf room menus",()=>{
 it("provides an explicit route back to the home screen",async()=>{
  const onExit=vi.fn();
  render(<SolfRooms onExit={onExit}/>);
  await screen.findByRole("button",{name:/مجلس السوالف/});
  fireEvent.click(screen.getByRole("button",{name:"الرجوع للرئيسية"}));
  expect(onExit).toHaveBeenCalledOnce();
 });
 it("uses the same game-card and bottom-sheet classes as the existing Solf menus",async()=>{
  render(<SolfRooms onExit={vi.fn()}/>);
  const room=await screen.findByRole("button",{name:/مجلس السوالف/});
  expect(room).toHaveClass("duo-card","game-tile");
  fireEvent.click(room);
  expect(screen.getByRole("dialog")).toHaveClass("games-sheet");
  expect(screen.getByRole("textbox",{name:"اسمك المستعار"})).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"إغلاق القائمة"}));
  expect(screen.getByRole("dialog")).toHaveClass("is-closing");
  await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
 });
 it("filters rooms without changing the selected section",async()=>{
  render(<SolfRooms onExit={vi.fn()}/>);
  await screen.findByRole("button",{name:/مجلس السوالف/});
  fireEvent.change(screen.getByRole("searchbox",{name:"ابحث عن قروب"}),{target:{value:"غير موجود"}});
  expect(screen.queryByRole("button",{name:/مجلس السوالف/})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"مسح البحث"}));
  expect(screen.getByRole("button",{name:/مجلس السوالف/})).toBeInTheDocument();
 });
 it("offers dedicated friends room creation and invitation entry",()=>{
  render(<SolfRooms onExit={vi.fn()}/>);
  fireEvent.click(screen.getByRole("tab",{name:"الأصحاب"}));
  fireEvent.click(screen.getByRole("button",{name:/غرفة أصحاب جديدة/}));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByRole("textbox",{name:"اسم الغرفة (اختياري)"})).toBeInTheDocument();
 });
});
