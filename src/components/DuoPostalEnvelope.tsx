import { useState } from "react";
import { playPaper } from "@/lib/duo-sound";

export function DuoPostalEnvelope({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  function toggle() {
    if (!open) playPaper();
    setOpen(!open);
  }
  return <div className={`solef-letter ${open ? "letter-open" : ""}`}>
    <div className="letter-reveal" aria-hidden={!open}>
      <div className="letter-reveal-inner"><div className="letter-sheet"><div className="letter-sheet-heading">رسالة لك <span>سولف</span></div><p>{text}</p></div></div>
    </div>
    <button type="button" className="letter-case" aria-expanded={open} aria-label={open ? "إغلاق الظرف" : "فتح الظرف"} onClick={toggle}>
      <span className="letter-back" aria-hidden="true" />
      <span className="letter-flap" aria-hidden="true" />
      <span className="letter-front" aria-hidden="true" />
      <span className="letter-clasp" aria-hidden="true">س</span>
      <span className="letter-caption">{open ? "إغلاق الرسالة" : "رسالة مختومة"}<small>{open ? "−" : "افتحها ↖"}</small></span>
    </button>
  </div>;
}
