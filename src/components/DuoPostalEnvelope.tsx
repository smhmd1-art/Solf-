import { useEffect, useRef, useState } from "react";
import { playPaper } from "@/lib/duo-sound";

// How far the letter slides up out of the pocket, and where its bottom edge rests while closed.
const RISE = 110;
const PAPER_BOTTOM = 192;

// The envelope carries no reaction buttons or badges: reactions belong to ordinary text bubbles only.
export function DuoPostalEnvelope({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [space, setSpace] = useState(0);
  const paperRef = useRef<HTMLDivElement>(null);

  // Make room above the envelope for exactly as much letter as sticks out, so it never covers the message above.
  useEffect(() => {
    const height = paperRef.current?.offsetHeight ?? 0;
    setSpace(open ? Math.max(0, height + RISE - PAPER_BOTTOM + 10) : 0);
  }, [open, text]);

  function toggle() {
    // The rustle lands when the letter starts sliding, not when the flap lifts.
    window.setTimeout(playPaper, open ? 0 : 420);
    setOpen(!open);
  }

  return <div className={`postal ${open ? "is-open" : ""}`} style={{ marginTop: space }} onClick={toggle}>
    <div className="postal-body" />
    <div className="postal-flap" aria-hidden="true"><span className="postal-flap-shape" /><span className="postal-seal" /></div>
    <div className="postal-paper" ref={paperRef} aria-hidden={!open}>
      <div className="postal-paper-head">رسالة خاصة • سولف.</div>
      <p>{text}</p>
    </div>
    <div className="postal-pocket">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="duo-fold-right" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#F6EFDF" /><stop offset="1" stopColor="#E6DCC6" /></linearGradient>
          <linearGradient id="duo-fold-left" x1="1" x2="0" y1="0" y2="0"><stop offset="0" stopColor="#F6EFDF" /><stop offset="1" stopColor="#E6DCC6" /></linearGradient>
          <linearGradient id="duo-fold-bottom" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#F1E9D7" /><stop offset="1" stopColor="#DFD4BB" /></linearGradient>
        </defs>
        <polygon className="fold-side fold-left" points="0,0 50,46 0,100" /><polygon className="fold-side fold-right" points="100,0 50,46 100,100" />
        <polygon className="fold-bottom" points="0,100 50,46 100,100" />
        <polyline points="0,0 50,46 100,0" /><polyline points="0,100 50,46 100,100" />
      </svg>
      <span className="postal-airmail" aria-hidden="true" />
      <button type="button" className="postal-label" aria-expanded={open} onClick={(event) => { event.stopPropagation(); toggle(); }}>{open ? "اضغط لإغلاق الظرف" : "ظرف بريدي • اضغط لفتحه"}</button>
    </div>
  </div>;
}
