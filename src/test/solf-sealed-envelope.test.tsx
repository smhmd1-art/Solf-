import {act,fireEvent,render,screen} from "@testing-library/react";
import {afterEach,describe,expect,it,vi} from "vitest";
import {DuoPostalEnvelope} from "@/components/SolfPostalEnvelope";
vi.mock("@/lib/solf-sound",()=>({playPaper:vi.fn()}));
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
describe("Solf sealed envelopes and readable flight animation",()=>{
 it("shows a playful blocked action without loading any content",()=>{
  const blocked=vi.fn(),load=vi.fn(async()=>"private");
  render(<DuoPostalEnvelope text="" sealed={true} loadText={load} onBlocked={blocked}/>);
  fireEvent.click(screen.getByRole("button",{name:"ظرف خاص • مغلق"}));
  expect(blocked).toHaveBeenCalledOnce();expect(load).not.toHaveBeenCalled();expect(screen.queryByText("private")).not.toBeInTheDocument();
 });
 it("keeps the plane visible before docking",()=>{
  vi.useFakeTimers();vi.stubGlobal("matchMedia",vi.fn(()=>({matches:false})));
  const {container}=render(<DuoPostalEnvelope text="هلا"/>);
  fireEvent.click(screen.getByRole("button",{name:"ظرف بريدي • اضغط لفتحه"}));
  fireEvent.click(screen.getByRole("button",{name:"اضغط لإغلاق الظرف"}));
  act(()=>vi.advanceTimersByTime(850));expect(container.querySelector(".postal-flight")).toBeInTheDocument();
  act(()=>vi.advanceTimersByTime(900));expect(container.querySelector(".postal-flight")).toBeInTheDocument();
  act(()=>vi.advanceTimersByTime(300));expect(screen.getByRole("button",{name:/ظرف مقروء/})).toBeInTheDocument();
 });
});
