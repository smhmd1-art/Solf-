import { useEffect, useId, useRef, useState } from "react";
import { playPaper } from "@/lib/solf-sound";

// How far the letter slides up out of the pocket, and where its bottom edge rests while closed.
const RISE = 110;
const PAPER_BOTTOM = 188;
const FLAP_CLEARANCE = 126;

// The envelope carries no reaction buttons or badges: reactions belong to ordinary text bubbles only.
export function DuoPostalEnvelope({ text, loadText, locked = false, sealed = false, onBlocked, onError }: { text: string; loadText?: () => Promise<string>; locked?: boolean; sealed?: boolean; onBlocked?: () => void; onError?: () => void }) {
  const [open, setOpen] = useState(false);
  const [archived,setArchived] = useState(false);
  const [flying,setFlying] = useState(false);
  const [closing,setClosing] = useState(false);
  const [loadedText,setLoadedText] = useState<string|null>(null);
  const [loading,setLoading] = useState(false);
  const opening=useRef(false);
  const [space, setSpace] = useState(0);
  const paperRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | null>(null);
  const foldId = useId().replace(/:/g, "");

  function measure() {
    const height = paperRef.current?.offsetHeight ?? 0;
    setSpace(Math.max(FLAP_CLEARANCE, height + RISE - PAPER_BOTTOM + 15));
  }

  // Only observe the open letter. Hold its space until the closing animation finishes.
  useEffect(() => {
    if (!open) return;
    measure();
    if (typeof ResizeObserver === "undefined" || !paperRef.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(paperRef.current);
    return () => observer.disconnect();
  }, [open, text, loadedText]);
  useEffect(() => () => { if (closeTimer.current !== null) window.clearTimeout(closeTimer.current); }, []);

  async function toggle() {
    if (sealed) {onBlocked?.();return;}
    if (locked || flying || closing || opening.current) return;
    if (closeTimer.current !== null) { window.clearTimeout(closeTimer.current); closeTimer.current = null; }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!open) {
      if(loadText){opening.current=true;setLoading(true);try{setLoadedText(await loadText());}catch{onError?.();return;}finally{opening.current=false;setLoading(false);}}
      setArchived(false);measure();playPaper(reduced ? 0 : 0.52);setOpen(true);
    } else {
      playPaper();setOpen(false);
      if (reduced) {setSpace(0);setArchived(true);}
      else {setClosing(true);closeTimer.current = window.setTimeout(() => {setFlying(true);closeTimer.current=window.setTimeout(()=>{setSpace(0);setFlying(false);setClosing(false);setArchived(true);closeTimer.current=null;},1200);},850);}
    }
  }

  if(archived)return <button type="button" className="postal-archived" disabled={loading} onClick={()=>void toggle()}><span aria-hidden="true">✈</span>{loading?"جارٍ الفتح…":"ظرف مقروء • افتحه مرة ثانية"}</button>;
  return <div className={`postal ${open ? "is-open" : ""} ${flying?"is-flying":""} ${locked?"is-locked":""} ${closing?"is-closing":""}`} style={{ marginTop: space }} onClick={()=>void toggle()}>
    {flying&&<span className="postal-flight" aria-hidden="true"><i/><b/></span>}
    <div className="postal-foldable"><div className="postal-body" />
    <div className="postal-flap" aria-hidden="true"><span className="postal-flap-shape" /><span className="postal-seal" /></div>
    <div className="postal-paper" ref={paperRef} aria-hidden={!open} onClick={(event) => event.stopPropagation()}>
      <div className="postal-paper-head">رسالة خاصة • سولف.</div>
      <p>{locked||sealed?"":loadedText??text}</p>
    </div>
    <div className="postal-pocket">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={`${foldId}-right`} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#F6EFDF" /><stop offset="1" stopColor="#E6DCC6" /></linearGradient>
          <linearGradient id={`${foldId}-left`} x1="1" x2="0" y1="0" y2="0"><stop offset="0" stopColor="#F6EFDF" /><stop offset="1" stopColor="#E6DCC6" /></linearGradient>
          <linearGradient id={`${foldId}-bottom`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#F1E9D7" /><stop offset="1" stopColor="#DFD4BB" /></linearGradient>
        </defs>
        <polygon className="fold-side fold-left" style={{ fill: `url(#${foldId}-left)` }} points="0,0 50,46 0,100" /><polygon className="fold-side fold-right" style={{ fill: `url(#${foldId}-right)` }} points="100,0 50,46 100,100" />
        <polygon className="fold-bottom" style={{ fill: `url(#${foldId}-bottom)` }} points="0,100 50,46 100,100" />
        <polyline points="0,0 50,46 100,0" /><polyline points="0,100 50,46 100,100" />
      </svg>
      <span className="postal-airmail" aria-hidden="true" />
      <button type="button" className="postal-label" aria-expanded={open} disabled={locked||loading||flying||closing} onClick={(event) => { event.stopPropagation(); void toggle(); }}>{locked?"ظرف خاص • تم الإرسال":sealed?"ظرف خاص • مغلق":closing?"":loading?"جارٍ فتح الظرف…":open ? "اضغط لإغلاق الظرف" : "ظرف بريدي • اضغط لفتحه"}</button>
    </div></div>
  </div>;
}
