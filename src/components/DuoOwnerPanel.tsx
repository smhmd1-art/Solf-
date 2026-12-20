import { useEffect, useRef, useState } from "react";
import { EyeOff, RefreshCw, Trash2 } from "lucide-react";
import { duoOwnerAction, type OwnerActionName } from "@/lib/duo-api";
import { DUO_CITIES, type DuoCity } from "@/lib/duo";
import { COUNTRY_LABELS, type OwnerSnapshot } from "@/lib/duo-upgrades";

const TABS = ["نظرة عامة", "البلاغات", "الظروف", "الاقتراحات", "الإعدادات"] as const;
type Tab = (typeof TABS)[number];

function when(value: string) {
  return new Date(value).toLocaleString("ar", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function DuoOwnerPanel({ token, onlineCount, chattingCount, selectedCity, onCity, onClearCity, onLogout }: {
  token: string;
  onlineCount: number | null;
  chattingCount: number | null;
  selectedCity: DuoCity | null;
  onCity: (name: DuoCity) => void;
  onClearCity: () => void;
  onLogout: () => void;
}) {
  const [tab, setTab] = useState<Tab>("نظرة عامة");
  const [snapshot, setSnapshot] = useState<OwnerSnapshot | null>(null);
  const [notice, setNotice] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [busy, setBusy] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const [auto,setAuto]=useState(true);
  const [filter,setFilter]=useState("");
  const [reviewed,setReviewed]=useState(false);
  const running=useRef<OwnerActionName|null>(null);
  const serial=useRef(0);
  const [loadError,setLoadError]=useState("");
  async function run(name: OwnerActionName, value = "") {
    if(running.current && (name==="read" || running.current!=="read")) return false;
    const request=++serial.current;
    running.current=name;
    if (name !== "read") {setBusy(true);setNotice("");}
    try {
      const result = await duoOwnerAction(name, value);
      if(request!==serial.current)return false;
      if (!result) throw new Error();
      setSnapshot(result);
      setUpdatedAt(new Date());
      setLoadError("");
      if(name!=="read")setNotice("تم حفظ التغيير.");
      return true;
    } catch {
      if(request===serial.current) {
        if(name==="read")setLoadError("تعذّر التحديث. تأكد من الاتصال وصلاحية جلسة المالك.");
        else setNotice("ما انحفظ التغيير. حاول مرة ثانية.");
      }
      return false;
    } finally { if(request===serial.current){running.current=null;setBusy(false);} }
  }

  useEffect(() => {
    void run("read");
    return ()=>{serial.current++; running.current=null;};
  }, [token]);
  useEffect(()=>{
    if(!auto)return;
    const refresh=()=>{ if(!document.hidden) void run("read"); };
    const timer=window.setInterval(refresh,20000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
  },[auto]);
  const openCount = snapshot?.open_reports ?? snapshot?.reports?.length;
  const week = snapshot?.weekly ?? [];
  const peak = Math.max(1,...week.map(d=>d.total));
  const reports = snapshot?.reports?.filter(r=>Boolean(r.reviewed_at)===reviewed && r.reason.includes(filter.trim())) ?? [];
  const maintenance = snapshot?.settings.maintenance ?? false;
  const counts: Partial<Record<Tab, number | undefined>> = { "البلاغات": openCount, "الظروف": snapshot?.envelopes?.length, "الاقتراحات": snapshot?.suggestions?.length };
  const show = (value: number | null | undefined) => value ?? "—";
  return <div className="owner-panel">
    <div className="owner-panel-top">
      <span className="owner-live"><i className={snapshot ? "is-live" : ""} />{updatedAt ? `آخر تحديث ${updatedAt.toLocaleTimeString("ar", { hour: "numeric", minute: "2-digit", second: "2-digit" })}` : "جارٍ التحميل…"}</span>
      <span className="owner-top-actions"><button className="text-button" aria-label="تحديث الآن" onClick={() => void run("read")}><RefreshCw size={14} /> تحديث</button><button className="text-button" onClick={onLogout}>خروج المالك</button></span>
    </div>
    <div className="owner-auto"><label><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/> تحديث تلقائي كل ٢٠ ثانية</label></div>
    {loadError && <p role="alert" className="owner-notice">{loadError}</p>}
    <div className="owner-stats">
      <div><strong>{show(onlineCount)}</strong><span>متصل الآن</span></div>
      <div><strong>{show(snapshot?.active_chats)}</strong><span>محادثات نشطة</span></div>
      <div><strong>{show(snapshot?.queued)}</strong><span>في الانتظار</span></div>
      <div><strong>{show(openCount)}</strong><span>بلاغات مفتوحة</span></div>
    </div>
    <div className="owner-tabs" role="tablist" aria-label="أقسام لوحة المالك">{TABS.map((name) => <button role="tab" aria-selected={tab === name} key={name} onClick={() => { setTab(name); setNotice(""); }}>{name}{counts[name] ? <em>{counts[name]}</em> : null}</button>)}</div>
    <div className="owner-tab-body" role="tabpanel" aria-label={tab}>
      {tab === "نظرة عامة" && <>
        {week.length>0 && <figure className="activity">
          <figcaption>محادثات آخر ٧ أيام <b>{week.reduce((total,day)=>total+day.total,0)}</b></figcaption>
          <div>{week.map(day=><div key={day.day} aria-label={day.day+" · "+day.total}>
            <b>{day.total}</b><i style={{height:Math.max(2,52*day.total/peak)}}/>
            <span>{new Date(day.day+"T12:00:00Z").toLocaleDateString("ar",{weekday:"short",timeZone:"Asia/Riyadh"})}</span>
          </div>)}</div>
        </figure>}
        <dl className="owner-rows">
          <div><dt>حالة الخدمة</dt><dd className={maintenance ? "is-warn" : "is-ok"}>{snapshot ? (maintenance ? "صيانة" : "تعمل") : "—"}</dd></div>
          <div><dt>يدردشون الآن</dt><dd>{show(chattingCount)}</dd></div>
          <div><dt>ظروف منشورة</dt><dd>{show(snapshot?.envelopes?.length)}</dd></div>
          <div><dt>اقتراحات واردة</dt><dd>{show(snapshot?.suggestions?.length)}</dd></div>
          <div><dt>الإشعار العام</dt><dd>{snapshot?.settings.announcement || "لا يوجد"}</dd></div>
          <div><dt>موقعك للتجربة</dt><dd>{selectedCity ?? "موقعك الحقيقي"}</dd></div>
        </dl>
        <p className="dialog-note">اللوحة ما تعرض محتوى الدردشات. الرسائل تُحذف عند انتهاء المحادثة. جلسة المالك تنتهي بعد ساعة.</p>
      </>}
      {tab === "البلاغات" && <>
        <div className="report-tabs"><button aria-pressed={!reviewed} onClick={()=>setReviewed(false)}>مفتوحة</button><button aria-pressed={reviewed} onClick={()=>setReviewed(true)}>تمت مراجعتها</button></div>
        <input className="glass-input" type="search" aria-label="بحث في البلاغات" placeholder="ابحث في آخر ٥٠ بلاغ بالقسم" value={filter} onChange={e=>setFilter(e.target.value)}/>
        {!snapshot && !loadError && <p className="dialog-note">جارٍ التحميل…</p>}
        {snapshot && reports.length === 0 && <p className="dialog-note">{filter?"ما فيه نتائج مطابقة.":"ما فيه بلاغات في هذا القسم."}</p>}
        {reports.map(item=><article key={item.id} className="owner-suggestion">
          <p>{item.reason}</p><div><time dateTime={item.created_at}>{when(item.created_at)}</time>
          <button disabled={busy} className="text-button" onClick={()=>void run(reviewed?"reopen_report":"resolve_report",item.id)}>{reviewed?"إعادة فتح":"تمت المراجعة"}</button></div>
        </article>)}
      </>}
      {tab === "الظروف" && <>
        {!snapshot && <p className="dialog-note">جارٍ التحميل…</p>}
        {snapshot?.envelopes?.length === 0 && <p className="dialog-note">لا توجد ظروف منشورة.</p>}
        {snapshot?.envelopes?.map((item) => <article className="owner-suggestion" key={item.id}>
          <p>{item.body}</p>
          <div><span>{COUNTRY_LABELS[item.country_code] ?? item.country_code} · <time dateTime={item.created_at}>{when(item.created_at)}</time></span><button className="text-button danger" disabled={busy} aria-label="إخفاء الظرف" onClick={() => {if (window.confirm("إخفاء هذا الظرف عن الجميع؟")) void run("hide_envelope", item.id);}}><EyeOff size={14} /> إخفاء</button></div>
        </article>)}
      </>}
      {tab === "الاقتراحات" && <>
        {!snapshot && <p className="dialog-note">جارٍ التحميل…</p>}
        {snapshot?.suggestions?.length === 0 && <p className="dialog-note">لا توجد اقتراحات بعد.</p>}
        {snapshot?.suggestions?.map((item) => <article className="owner-suggestion" key={item.id}>
          <p>{item.body}</p>
          <div><time dateTime={item.created_at}>{when(item.created_at)}</time><button className="text-button danger" disabled={busy} aria-label="حذف الاقتراح" onClick={() => {if (window.confirm("حذف الاقتراح نهائيًا؟")) void run("delete_suggestion", item.id);}}><Trash2 size={14} /> حذف</button></div>
        </article>)}
      </>}
      {tab === "الإعدادات" && <>
        <section className="owner-section">
          <h3>إشعار للجميع</h3>
          <p className="dialog-note">الحالي: {snapshot?.settings.announcement || "لا يوجد إشعار"}</p>
          <textarea className="glass-input glass-textarea" maxLength={240} disabled={busy} aria-label="نص الإشعار العام" placeholder="رسالة قصيرة تظهر أعلى كل الشاشات…" value={announcement} onChange={(event) => setAnnouncement(event.target.value)} />
          <div className="panel-actions"><button className="dialog-button" disabled={busy || !snapshot || !announcement.trim()} onClick={() => void run("announcement", announcement).then(saved=>{if(saved)setAnnouncement("");})}>نشر الإشعار</button><button className="secondary-button" disabled={busy || !snapshot} onClick={() => void run("announcement", "")}>مسح الإشعار</button></div>
        </section>
        <section className="owner-section">
          <h3>الصيانة</h3>
          <p className="dialog-note">تفعيلها ينهي المحادثات الحالية ويوقف الدخول للجميع. الحالة الآن: <strong>{snapshot ? (maintenance ? "مفعّلة" : "الخدمة تعمل") : "—"}</strong></p>
          <button className={maintenance ? "dialog-button" : "secondary-button"} disabled={busy || !snapshot} onClick={() => { if (!maintenance && !window.confirm("تفعيل الصيانة وإنهاء المحادثات الحالية؟")) return; void run("maintenance", String(!maintenance)); }}>{maintenance ? "إيقاف الصيانة" : "تفعيل الصيانة"}</button>
        </section>
        <section className="owner-section">
          <h3>موقعك للتجربة</h3>
          <p className="dialog-note">يُستخدم موقع المدينة التقريبي بدل موقعك الحقيقي في محادثاتك القادمة.</p>
          <div className="owner-cities">{DUO_CITIES.map((city) => <button key={city.name} aria-pressed={selectedCity === city.name} className={selectedCity === city.name ? "selected" : ""} onClick={() => onCity(city.name)}>{city.name}</button>)}</div>
          {selectedCity && <button className="secondary-button" onClick={onClearCity}>الرجوع لموقعي الحقيقي</button>}
        </section>
      </>}
    </div>
    {notice && <p className="owner-notice" role="status">{notice}</p>}
  </div>;
}
