import { useEffect, useId, useRef, useState } from "react";
import { playPaper } from "@/lib/duo-sound";

// How far the letter slides up out of the pocket, and where its bottom edge rests while closed.
const RISE = 110;
const PAPER_BOTTOM = 188;
const FLAP_CLEARANCE = 126;

// The envelope carries no reaction buttons or badges: reactions belong to ordinary text bubbles only.
export function DuoPostalEnvelope({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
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
  }, [open, text]);
  useEffect(() => () => { if (closeTimer.current !== null) window.clearTimeout(closeTimer.current); }, []);

  function toggle() {
    if (closeTimer.current !== null) { window.clearTimeout(closeTimer.current); closeTimer.current = null; }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!open) {
      measure();
      playPaper(reduced ? 0 : 0.52);
      setOpen(true);
    } else {
      playPaper();
      setOpen(false);
      if (reduced) setSpace(0);
      else closeTimer.current = window.setTimeout(() => { setSpace(0); closeTimer.current = null; }, 800);
    }
  }

  return <div className={`postal ${open ? "is-open" : ""}`} style={{ marginTop: space }} onClick={toggle}>
    <div className="postal-body" />
    <div className="postal-flap" aria-hidden="true"><span className="postal-flap-shape" /><span className="postal-seal" /></div>
    <div className="postal-paper" ref={paperRef} aria-hidden={!open} onClick={(event) => event.stopPropagation()}>
      <div className="postal-paper-head">رسالة خاصة • سولف.</div>
      <p>{text}</p>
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
      <button type="button" className="postal-label" aria-expanded={open} onClick={(event) => { event.stopPropagation(); toggle(); }}>{open ? "اضغط لإغلاق الظرف" : "ظرف بريدي • اضغط لفتحه"}</button>
    </div>
  </div>;
}
