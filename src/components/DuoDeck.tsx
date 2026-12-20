import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Dices, Mail, MessagesSquare, RefreshCw, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { SALFA_PROMPTS } from "@/data/gulfData";
import { DuoPostalEnvelope } from "./DuoPostalEnvelope";

const experiences = [
  { title: "ظرف", icon: Mail, key: "mail", hint:"اضغط على الختم واقرأ الرسالة." },
  { title: "سالفة", icon: MessagesSquare, key:"talk", hint:"جرّب سؤال تفتح فيه السالفة." },
  { title: "تحدّي", icon: Dices, key:"play", hint:"وين الشكل المختلف؟" },
] as const;

function Trial({ index }: { index: number }) {
  const [prompt, setPrompt] = useState(() => Math.floor(Math.random()*SALFA_PROMPTS.length));
  const [odd, setOdd] = useState(() => Math.floor(Math.random()*9));
  const [picked, setPicked] = useState(-1);
  if (index === 0) return <div className="trial-letter"><DuoPostalEnvelope text="فيه أحد للحين يبتسم كل ما تذكّر سالفة قلتها له. يمكن اليوم تبدأ سالفة ثانية." /></div>;
  if (index === 1) return <><p className="trial-prompt">{SALFA_PROMPTS[prompt]}</p><button className="secondary-button" onClick={()=>setPrompt((prompt+1)%SALFA_PROMPTS.length)}><RefreshCw size={16}/> سؤال ثاني</button></>;
  return <>
    <div className="trial-grid">{Array.from({length:9},(_,i)=><button key={i} aria-label={`خانة ${i+1}`} className={picked===i ? (i===odd?"right":"wrong"):""} disabled={picked===odd} onClick={()=>setPicked(i)}>{i===odd?"◔":"◕"}</button>)}</div>
    <div role="status">{picked===odd?<button className="secondary-button" onClick={()=>{setPicked(-1);setOdd((odd+1+Math.floor(Math.random()*8))%9)}}>صح عليك! جرّب مرّة ثانية</button>:picked !== -1?"قريب، جرّب غيرها":" "}</div>
  </>;
}

// A native scroll container gives touch momentum, scroll snapping and wheel support.
// Only the three transforms change during the gesture. No dragging listeners on the page.
export function DuoDeck() {
  const scroll = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [trial, setTrial] = useState<number|null>(null);
  const item = trial===null ? null : experiences[trial];
  useEffect(()=>{
    const area = scroll.current!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame=0, expanded=false;
    const paint = () => {
      frame=0;
      const p = Math.min(1,Math.max(0,area.scrollTop / Math.max(1, area.scrollHeight-area.clientHeight)));
      const next = p>.48;
      area.style.setProperty("--spread",String(motion.matches? Number(next) : p));
      if (next!==expanded) {expanded=next; setOpen(next);}
    };
    const schedule=()=>{if(!frame) frame=requestAnimationFrame(paint);};
    paint();
    area.addEventListener("scroll",schedule,{passive:true});
    window.addEventListener("resize",schedule);
    return ()=>{cancelAnimationFrame(frame);area.removeEventListener("scroll",schedule);window.removeEventListener("resize",schedule);};
  },[]);
  function toggle() {
    const el=scroll.current!;
    el.scrollTo({top:open?0:el.scrollHeight,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }
  return <>
    <div className="showcase" ref={scroll} aria-label="تجارب دُو">
      <div className="showcase-pin">
        <div className="samples">
          {experiences.map(({key,title,icon:Icon},index)=><button key={key} className={"sample "+key} tabIndex={open||index===1?0:-1} aria-hidden={!open&&index!==1} aria-label={open?"جرّب "+title:"افتح التجارب"} onClick={()=>open?setTrial(index):toggle()}>
            <span><Icon size={17}/>{title}</span>
            <div aria-hidden="true" className="sample-art">{index===1?<><i>هلا!</i><i>يا مرحبا</i></>:index===0?<i><b>دُو</b></i>:<><i>⚄</i><i>⚁</i></>}</div>
          </button>)}
        </div>
        <button className="showcase-toggle" aria-expanded={open} onClick={toggle}>{open?<><ChevronUp size={16}/> اضغط بطاقة وجرّبها</>:<><ChevronDown size={16}/> اسحب لفوق وجرّب</>}</button>
      </div>
      <div className="scroll-distance" aria-hidden="true"/>
    </div>
    <Dialog.Root open={trial!==null} onOpenChange={v=>{if(!v)setTrial(null)}}>
      <Dialog.Portal><Dialog.Overlay className="modal-overlay"/><Dialog.Content dir="rtl" className="duo-dialog glass-dialog trial-dialog">
        <Dialog.Close className="dialog-close" aria-label="إغلاق"><X size={18}/></Dialog.Close>
        <Dialog.Title className="dialog-title">تجربة {item?.title}</Dialog.Title>
        <Dialog.Description className="dialog-description">{item?.hint}</Dialog.Description>
        {trial!==null && <Trial index={trial}/>}
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </>;
}
