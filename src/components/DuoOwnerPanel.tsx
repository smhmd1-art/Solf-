import { useEffect, useRef, useState } from "react";
import { EyeOff, RefreshCw, Trash2, Users, MessageCircle, Clock, ShieldAlert } from "lucide-react";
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
  const inFlight = useRef(false);
  const [refreshing, setRefreshing] = useState(false);

  async function run(name: OwnerActionName, value = "") {
    if (inFlight.current) return;
    inFlight.current = true;
    setRefreshing(true);
    if (name !== "read") setBusy(true);
    try {
      const result = await duoOwnerAction(name, value);
      if (!result) { setNotice("تعذر تنفيذ الطلب. أعد دخول المالك وحاول مجدداً."); return; }
      setSnapshot(result);
      setUpdatedAt(new Date());
      setNotice(name === "read" ? "" : "تم حفظ التغيير.");
    } catch { setNotice("تعذر الاتصال أو انتهت جلسة المالك. أعد الدخول وحاول مجدداً."); }
    finally { setBusy(false); setRefreshing(false); inFlight.current = false; }
  }

  useEffect(() => {
    let active = true;
    const refresh = () => { if (active && !document.hidden) void run("read"); };
    refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [token]);

  const maintenance = snapshot?.settings.maintenance ?? false;
  const counts: Partial<Record<Tab, number | undefined>> = { "البلاغات": snapshot?.reports?.length, "الظروف": snapshot?.envelopes?.length, "الاقتراحات": snapshot?.suggestions?.length };
  const show = (value: number | null | undefined) => value ?? "—";
  return <div className="owner-panel">
    <div className="owner-panel-top">
      <span className="owner-live"><i className={snapshot ? "is-live" : ""} />{updatedAt ? `آخر تحديث ${updatedAt.toLocaleTimeString("ar", { hour: "numeric", minute: "2-digit", second: "2-digit" })}` : "جارٍ التحميل…"}</span>
      <span className="owner-top-actions"><button className="text-button" disabled={refreshing} aria-label="تحديث الآن" onClick={() => void run("read")}><RefreshCw size={14} /> {refreshing ? "يحدّث…" : "تحديث"}</button><button className="text-button" onClick={onLogout}>خروج المالك</button></span>
    </div>
    <div className="owner-service"><span><i className={!snapshot ? "service-unknown" : maintenance ? "service-paused" : ""} />{snapshot ? maintenance ? "الصيانة مفعّلة" : "الخدمة تعمل" : "جارٍ التحقق"}</span><small>حالة النظام</small></div><div className="owner-stats">
      <div><span><Users size={17} /> متصل الآن</span><strong>{show(onlineCount)}</strong></div>
      <div><span><MessageCircle size={17} /> محادثات نشطة</span><strong>{show(snapshot?.active_chats)}</strong></div>
      <div><span><Clock size={17} /> في الانتظار</span><strong>{show(snapshot?.queued)}</strong></div>
      <div><span><ShieldAlert size={17} /> بلاغات</span><strong>{show(snapshot?.reports?.length)}</strong></div>
    </div>
    <div className="owner-tabs" role="tablist" aria-label="أقسام لوحة المالك">{TABS.map((name) => <button role="tab" aria-selected={tab === name} key={name} onClick={() => { setTab(name); setNotice(""); }}>{name}{counts[name] ? <em>{counts[name]}</em> : null}</button>)}</div>
    <div className="owner-tab-body" role="tabpanel" aria-label={tab}>
      {tab === "نظرة عامة" && <>
        <dl className="owner-rows">
          <div><dt>حالة الخدمة</dt><dd className={maintenance ? "is-warn" : "is-ok"}>{snapshot ? (maintenance ? "صيانة" : "تعمل") : "—"}</dd></div>
          <div><dt>يدردشون الآن</dt><dd>{show(chattingCount)}</dd></div>
          <div><dt>ظروف منشورة</dt><dd>{show(snapshot?.envelopes?.length)}</dd></div>
          <div><dt>اقتراحات واردة</dt><dd>{show(snapshot?.suggestions?.length)}</dd></div>
          <div><dt>الإشعار العام</dt><dd>{snapshot?.settings.announcement || "لا يوجد"}</dd></div>
          <div><dt>موقعك للتجربة</dt><dd>{selectedCity ?? "موقعك الحقيقي"}</dd></div>
        </dl>
        <p className="dialog-note">اللوحة تعرض الأعداد والبلاغات، ولا تعرض نصوص المحادثات الخاصة. جلسة المالك تنتهي بعد ساعة.</p>
      </>}
      {tab === "البلاغات" && <>
        {!snapshot && <p className="dialog-note">جارٍ التحميل…</p>}
        {snapshot?.reports?.length === 0 && <p className="dialog-note">لا توجد بلاغات.</p>}
        {snapshot?.reports?.map((item) => <article className="owner-suggestion" key={item.id}><p>{item.reason || "بدون سبب"}</p><div><time dateTime={item.created_at}>{when(item.created_at)}</time></div></article>)}
      </>}
      {tab === "الظروف" && <>
        {!snapshot && <p className="dialog-note">جارٍ التحميل…</p>}
        {snapshot?.envelopes?.length === 0 && <p className="dialog-note">لا توجد ظروف منشورة.</p>}
        {snapshot?.envelopes?.map((item) => <article className="owner-suggestion" key={item.id}>
          <p>{item.body}</p>
          <div><span>{COUNTRY_LABELS[item.country_code] ?? item.country_code} · <time dateTime={item.created_at}>{when(item.created_at)}</time></span><button className="text-button danger" disabled={busy || refreshing} aria-label="إخفاء الظرف" onClick={() => void run("hide_envelope", item.id)}><EyeOff size={14} /> إخفاء</button></div>
        </article>)}
      </>}
      {tab === "الاقتراحات" && <>
        {!snapshot && <p className="dialog-note">جارٍ التحميل…</p>}
        {snapshot?.suggestions?.length === 0 && <p className="dialog-note">لا توجد اقتراحات بعد.</p>}
        {snapshot?.suggestions?.map((item) => <article className="owner-suggestion" key={item.id}>
          <p>{item.body}</p>
          <div><time dateTime={item.created_at}>{when(item.created_at)}</time><button className="text-button danger" disabled={busy} aria-label="حذف الاقتراح" onClick={() => void run("delete_suggestion", item.id)}><Trash2 size={14} /> حذف</button></div>
        </article>)}
      </>}
      {tab === "الإعدادات" && <>
        <section className="owner-section">
          <h3>إشعار للجميع</h3>
          <p className="dialog-note">الحالي: {snapshot?.settings.announcement || "لا يوجد إشعار"}</p>
          <textarea className="glass-input glass-textarea" maxLength={240} aria-label="نص الإشعار العام" placeholder="رسالة قصيرة تظهر أعلى كل الشاشات…" value={announcement} onChange={(event) => setAnnouncement(event.target.value)} />
          <div className="panel-actions"><button className="dialog-button" disabled={busy || !snapshot || !announcement.trim()} onClick={() => void run("announcement", announcement).then(() => setAnnouncement(""))}>نشر الإشعار</button><button className="secondary-button" disabled={busy || !snapshot} onClick={() => void run("announcement", "")}>مسح الإشعار</button></div>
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
