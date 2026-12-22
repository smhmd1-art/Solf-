import { useEffect, useState } from "react";
import { supabase } from "@/lib/solf-supabase";
import { sendDuoEnvelope } from "@/lib/solf-api";
import { COUNTRY_LABELS, type DuoEnvelope as Envelope } from "@/lib/solf-upgrades";
export function DuoEnvelope({ openInitially = false }: { openInitially?: boolean }) {
  const [open, setOpen] = useState(openInitially);
  const [envelope, setEnvelope] = useState<Envelope | null>(null);
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      const { data: rows, error } = await supabase.from("duo_envelopes").select("id,body,country_code,created_at").neq("sender_id", data.session?.user.id ?? "00000000-0000-0000-0000-000000000000").order("created_at", { ascending: false }).limit(1);
      if (!alive) return;
      setEnvelope((rows?.[0] as Envelope | undefined) ?? null);
      setNotice(error ? "تعذر تحميل الظروف حالياً." : "");
    });
    return () => { alive = false; };
  }, [open]);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setNotice("");
    try {
      const result = await sendDuoEnvelope(body);
      if (result.ok) { setBody(""); setNotice("وصل ظرفك للي بعدك ✉️"); }
      else setNotice(result.reason === "country" ? "تعذر تحديد دولة خليجية لاتصالك. لم يُرسل الظرف." : "تعذر إرسال الظرف. حاول مرة ثانية.");
    } catch { setNotice("تعذر إرسال الظرف. حاول مرة ثانية."); }
    finally { setBusy(false); }
  }
  async function report() {
    if (!envelope) return;
    const { error } = await supabase.rpc("duo_report", { p_envelope_id: envelope.id, p_reason: "محتوى ظرف غير مناسب" });
    setNotice(error ? "تعذر إرسال البلاغ." : "وصل بلاغك للإدارة.");
  }
  return <div className={`envelope-widget ${open ? "is-open" : ""}`}>
    {!open ? <button className="envelope-pill" onClick={() => setOpen(true)}>رسالة في ظرف ✉️<small>اقرأ رسالة تركها شخص قبلك</small></button> : <>
      <div className="envelope-letter"><span className="envelope-icon" aria-hidden="true">✉️</span>{envelope ? <><p>{envelope.body}</p><small>مرسلة من {COUNTRY_LABELS[envelope.country_code] ?? "دولة خليجية"}</small><button className="text-button" onClick={() => void report()}>الإبلاغ عن الظرف</button></> : <p>ما فيه ظرف من زائر قبلك للحين. كن أول من يترك كلمة لطيفة.</p>}</div>
      <form onSubmit={(event) => void submit(event)}><textarea aria-label="رسالتك في الظرف" placeholder="اترك رسالة في ظرف للي بعدك ✍️" maxLength={140} value={body} onChange={(event) => setBody(event.target.value)} /><div className="envelope-footer"><small>{body.length}/140</small><button className="dialog-button" disabled={busy || !body.trim()}>{busy ? "جارٍ الإرسال…" : "إرسال الظرف"}</button></div></form>
      <p className="dialog-note">رسالتك عامة لزوار سولف. لا تكتب معلومات شخصية.</p>
    </>}{notice && <p role="status" className="dialog-note">{notice}</p>}
  </div>;
}
