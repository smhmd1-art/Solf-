import { useEffect, useRef, useState } from "react";
import { REACTIONS, type Reaction } from "@/lib/duo-upgrades";

// How far the letter slides up out of the pocket, and where its bottom edge rests while closed.
const RISE = 84;
const PAPER_BOTTOM = 188;

export function DuoPostalEnvelope({ text, own, myReaction, canReact, onReact }: {
  text: string;
  own: boolean;
  myReaction: string | undefined;
  canReact: boolean;
  onReact: (emoji: Reaction) => void;
}) {
  const [open, setOpen] = useState(false);
  const [space, setSpace] = useState(0);
  const paperRef = useRef<HTMLDivElement>(null);

  // Make room above the envelope for exactly as much letter as sticks out, so it never covers the message above.
  useEffect(() => {
    const height = paperRef.current?.offsetHeight ?? 0;
    setSpace(open ? Math.max(0, height + RISE - PAPER_BOTTOM + 10) : 0);
  }, [open, text]);

  return <div className={`postal ${open ? "is-open" : ""}`} style={{ marginTop: space }} onClick={() => setOpen(!open)}>
    <div className="postal-body" />
    <div className="postal-flap" aria-hidden="true"><span className="postal-flap-shape" /><span className="postal-seal" /></div>
    <div className="postal-paper" ref={paperRef} onClick={(event) => event.stopPropagation()} aria-hidden={!open}>
      <div className="postal-paper-head"><span>{own ? "رسالتك" : "رسالة خاصة"} • دُو.</span><i aria-hidden="true" /></div>
      <p>{text}</p>
      <div className="postal-paper-foot">
        <small>انفتحت ✓</small>
        {canReact && <div className="postal-reactions" role="group" aria-label="تفاعل مع الظرف">{REACTIONS.map((emoji) => <button key={emoji} type="button" tabIndex={open ? 0 : -1} className={myReaction === emoji ? "selected" : ""} aria-pressed={myReaction === emoji} onClick={() => onReact(emoji)}>{emoji}</button>)}</div>}
      </div>
    </div>
    <div className="postal-pocket">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="0,0 50,46 100,0" /><polyline points="0,100 50,46 100,100" /></svg>
      <span className="postal-stamp" aria-hidden="true">طابع<b>دُو.</b></span>
      <button type="button" className="postal-label" aria-expanded={open} onClick={(event) => { event.stopPropagation(); setOpen(!open); }}>{open ? "اضغط لإغلاق الظرف" : "ظرف بريدي • اضغط لفتحه"}</button>
    </div>
  </div>;
}
