import { useEffect, useId, useRef, type ReactNode, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import "./solf-menus.css";

type Props = { title: string; onClose: () => void; children: ReactNode; className?: string; closeLabel?: string; headerExtra?: ReactNode };
const selector = 'button:not([disabled]):not([hidden]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]';

export function SolfSheet({ title, onClose, children, className = "", closeLabel = "إغلاق القائمة", headerExtra }: Props) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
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
      onClose();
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
  return <div className={`games-sheet ${className}`} role="dialog" aria-modal="true" aria-labelledby={id} onClick={onClose} onKeyDown={handleKey}>
    <div className="games-panel" ref={panel} tabIndex={-1} onClick={event => event.stopPropagation()}>
      <div className="games-head"><strong id={id}>{title}</strong>{headerExtra}<button type="button" className="round-close" aria-label={closeLabel} onClick={onClose}><X size={18}/></button></div>
      {children}
    </div>
  </div>;
}
