import { useEffect, useId, useRef, useState, type ReactNode, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import "./solf-menus.css";

type Props = { title: string; onClose: () => void; children: ReactNode; className?: string; closeLabel?: string; headerExtra?: ReactNode };
const selector = 'button:not([disabled]):not([hidden]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]';

export function SolfSheet({ title, onClose, children, className = "", closeLabel = "إغلاق القائمة", headerExtra }: Props) {
  const id = useId();
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const latestClose = useRef(onClose);
  latestClose.current = onClose;
  function requestClose() {
    if (closeTimer.current !== null) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { latestClose.current(); return; }
    setClosing(true);
    closeTimer.current = window.setTimeout(() => latestClose.current(), 220);
  }
  useEffect(() => () => { if (closeTimer.current !== null) window.clearTimeout(closeTimer.current); }, []);
  const panel = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  const [drag, setDrag] = useState(0);
  useEffect(() => {
    const previous = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      requestClose();
    } else if (event.key === "Tab") {
      const items = Array.from(panel.current?.querySelectorAll<HTMLElement>(selector) ?? []).filter(item => !item.closest("[hidden]"));
      const first = items[0], last = items.at(-1);
      if (!first || !last) { event.preventDefault(); return; }
      const current = document.activeElement;
      if (event.shiftKey && (current === first || current === panel.current)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (current === last || current === panel.current)) {
        event.preventDefault(); first.focus();
      }
    }
  }
  return <div className={`games-sheet ${className}${closing ? " is-closing" : ""}`} role="dialog" aria-modal="true" aria-labelledby={id} onClick={requestClose} onKeyDown={handleKey}>
    <div className="games-panel" ref={panel} tabIndex={-1} onClick={event => event.stopPropagation()} inert={closing} style={{translate: drag > 0 ? `0 ${drag}px` : undefined}}>
      <div className="solf-sheet-grab" aria-hidden="true" onPointerDown={event=>{if(event.pointerType==="mouse") return;dragStart.current=event.clientY;event.currentTarget.setPointerCapture(event.pointerId);}} onPointerMove={event=>{if(dragStart.current!==null)setDrag(Math.max(0,event.clientY-dragStart.current));}} onPointerUp={event=>{const start=dragStart.current;dragStart.current=null;setDrag(0);if(start!==null && event.clientY-start>65)requestClose();}} onPointerCancel={()=>{dragStart.current=null;setDrag(0);}}><span/></div>
      <div className="games-head"><strong id={id}>{title}</strong>{headerExtra}<button type="button" className="round-close" aria-label={closeLabel} onClick={requestClose}><X size={18}/></button></div>
      {children}
    </div>
  </div>;
}
