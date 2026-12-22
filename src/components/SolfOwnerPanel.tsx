import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Download, EyeOff, LockKeyhole, Pause, Play, RefreshCw, Trash2, Users, Wrench } from "lucide-react";
import { duoOwnerAction, type OwnerActionName } from "@/lib/solf-api";
import { DUO_CITIES, type DuoCity } from "@/lib/solf";
import { COUNTRY_LABELS, type OwnerSnapshot } from "@/lib/solf-upgrades";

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
  const [auto, setAuto] = useState(true);
  const [query, setQuery] = useState("");
  const [reportFilter, setReportFilter] = useState<"all"|"open"|"closed">("open");
  const inFlight = useRef(false);
  const [history, setHistory] = useState<number[]>([]);

  async function run(name: OwnerActionName, value = "") {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    try {
      const result = await duoOwnerAction(name, value);
      if (!result) { setNotice("تعذر تنفيذ الطلب. أعد دخول المالك وحاول مجدداً."); return false; }
      setSnapshot(result);
      setUpdatedAt(new Date());
      setHistory((items) => [...items, result.active_chats + result.queued].slice(-30));
      if (name !== "read") setNotice("تم حفظ التغيير.");
      return true;
    } catch { setNotice("تعذر الاتصال أو انتهت جلسة المالك. أعد الدخول وحاول مجدداً."); return false; }
    finally { inFlight.current = false; setBusy(false); }
  }

  useEffect(() => {
    let active = true;
    const refresh = () => { if (active) void run("read"); };
    refresh();
    const timer = auto ? window.setInterval(refresh, 10000) : 0;
    return () => { active = false; window.clearInterval(timer); };
  }, [token, auto]);

  const maintenance = snapshot?.settings.maintenance ?? false;
  const groupEnabled = snapshot?.settings.group_enabled ?? true;
  const openReports = snapshot?.open_reports ?? snapshot?.reports?.filter(item => !item.reviewed_at).length;
  const weekly = snapshot?.weekly ?? [];
  const topWeek = Math.max(1,...weekly.map(item => item.total));
  const counts: Partial<Record<Tab, number | undefined>> = { "البلاغات": openReports, "الظروف": snapshot?.envelopes?.length, "الاقتراحات": snapshot?.suggestions?.length };
  const show = (value: number | null | undefined) => value ?? "—";
  const peak = Math.max(1, ...history);
  const points = history.map((value, index) => `${history.length > 1 ? (index * 100) / (history.length - 1) : 0},${26 - (value / peak) * 24}`).join(" ");
  const needle = query.trim();
  const match = (text: string) => !needle || text.includes(needle);
  const reports = snapshot?.reports?.filter(item => match(item.reason) && (reportFilter === "all" || (reportFilter === "closed" ? Boolean(item.reviewed_at) : !item.reviewed_at))) ?? [];
  const envelopes = snapshot?.envelopes?.filter((item) => match(item.body)) ?? [];
  const suggestions = snapshot?.suggestions?.filter((item) => match(item.body)) ?? [];
  const tally = (values: string[]) => Object.entries(values.reduce<Record<string, number>>((all, value) => { all[value] = (all[value] ?? 0) + 1; return all; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const isList = tab === "البلاغات" || tab === "الظروف" || tab === "الاقتراحات";
  function exportTab() {
    const lines = tab === "البلاغات" ? reports.map((item) => `${when(item.created_at)} — ${item.reason || "بدون سبب"}`) : tab === "الظروف" ? envelopes.map((item) => `${when(item.created_at)} — ${item.country_code} — ${item.body}`) : suggestions.map((item) => `${when(item.created_at)} — ${item.body}`);
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = `solf-${tab}.txt`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <div className="owner-panel">
    <div className="owner-panel-top">
      <span className="owner-live"><i className={snapshot ? "is-live" : ""} />{updatedAt ? `آخر تحديث ${updatedAt.toLocaleTimeString("ar", { hour: "numeric", minute: "2-digit", second: "2-digit" })}` : "جارٍ التحميل…"}</span>
      <span className="owner-top-actions"><button className="text-button" aria-pressed={!auto} onClick={() => setAuto(!auto)}>{auto ? <Pause size={14} /> : <Play size={14} />} {auto ? "إيقاف التحديث" : "تحديث تلقائي"}</button><button className="text-button" aria-label="تحديث الآن" onClick={() => void run("read")}><RefreshCw size={14} /> تحديث</button><button className="text-button" onClick={onLogout}><LockKeyhole size={14}/> قفل اللوحة</button></span>
    </div>
    <div className="owner-stats">
      <div><strong>{show(onlineCount)}</strong><span>متصل الآن</span></div>
      <div><strong>{show(snapshot?.active_chats)}</strong><span>محادثات نشطة</span></div>
      <div><strong>{show(snapshot?.queued)}</strong><span>في الانتظار</span></div>
      <div><strong>{show(openReports)}</strong><span>بلاغات مفتوحة</span></div>
    </div>
    <div className="owner-tabs" role="tablist" aria-label="أقسام لوحة المالك">{TABS.map((name) => <button role="tab" aria-selected={tab === name} key={name} onClick={() => { setTab(name); setNotice(""); setQuery(""); }}>{name}{counts[name] ? <em>{counts[name]}</em> : null}</button>)}</div>
    <div className="owner-tab-body" role="tabpanel" aria-label={tab}>
      {isList && <div className="owner-tools"><input className="glass-input" type="search" aria-label="بحث في القائمة" placeholder="بحث…" value={query} onChange={(event) => setQuery(event.target.value)} /><button className="text-button" onClick={exportTab}><Download size={14} /> تصدير</button></div>}
      {tab === "نظرة عامة" && <>
        <div className="owner-dashboard-split"><div className="owner-metric"><span>محادثات ثنائية</span><strong>{show(snapshot?.active_duo)}</strong></div><div className="owner-metric"><span>غرف جماعية</span><strong>{show(snapshot?.active_groups)}</strong></div><div className="owner-metric"><span>انتظار الجماعية</span><strong>{show(snapshot?.group_queued)}</strong></div></div>
        <div className="owner-trend"><div><strong>النشاط المباشر</strong><span>الذروة {history.length ? peak : "—"} · منذ فتح اللوحة</span></div><svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polyline points={points} /></svg></div>
        {weekly.length > 0 && <section className="owner-section"><h3>المحادثات خلال آخر ٧ أيام</h3><div className="owner-week-chart">{weekly.map(item=><div key={item.day} title={item.day + ": " + item.total}><strong>{item.total}</strong><i style={{height: Math.max(3,item.total / topWeek * 68)}}/><small>{item.day.slice(5)}</small></div>)}</div></section>}
        <div className="panel-actions"><button className={maintenance ? "dialog-button" : "secondary-button"} disabled={busy || !snapshot} onClick={() => { if (!maintenance && !window.confirm("تفعيل الصيانة وإنهاء المحادثات الحالية؟")) return; void run("maintenance", String(!maintenance)); }}>{maintenance ? "إيقاف الصيانة" : "تفعيل الصيانة"}</button><button className="secondary-button" disabled={busy || !snapshot?.settings.announcement} onClick={() => void run("announcement", "")}>مسح الإشعار</button></div>
        <dl className="owner-rows">
          <div><dt>حالة الخدمة</dt><dd className={maintenance ? "is-warn" : "is-ok"}>{snapshot ? (maintenance ? "صيانة" : "تعمل") : "—"}</dd></div>
          <div><dt>يدردشون الآن</dt><dd>{show(chattingCount)}</dd></div>
          <div><dt>ظروف منشورة</dt><dd>{show(snapshot?.envelopes?.length)}</dd></div>
          <div><dt>اقتراحات واردة</dt><dd>{show(snapshot?.suggestions?.length)}</dd></div>
          <div><dt>الإشعار العام</dt><dd>{snapshot?.settings.announcement || "لا يوجد"}</dd></div>
          <div><dt>جلسة المالك</dt><dd>مؤقتة ومحمية</dd></div>
          <div><dt>موقعك للتجربة</dt><dd>{selectedCity ?? "موقعك الحقيقي"}</dd></div>
        </dl>
        <p className="dialog-note">اللوحة تعرض إحصاءات وبلاغات، ولا تعرض المحادثات الخاصة. الدخول محمي بالرمز وجلسة المالك مؤقتة.</p>
      </>}
      {tab === "البلاغات" && <>
        <div className="owner-report-filter" role="group" aria-label="حالة البلاغ">{([["open","مفتوحة"],["closed","تمت المراجعة"],["all","الكل"]] as const).map(([id,name])=><button key={id} aria-pressed={reportFilter===id} onClick={()=>setReportFilter(id)}>{name}</button>)}</div>
        {!snapshot && <p className="dialog-note">جارٍ التحميل…</p>}
        {snapshot?.reports?.length === 0 && <p className="dialog-note">لا توجد بلاغات.</p>}
        {reports.length > 0 && <div className="owner-chips">{tally(reports.map((item) => item.reason || "بدون سبب")).map(([name, count]) => <span key={name}>{name} <em>{count}</em></span>)}</div>}
        {snapshot && reports.length===0 && snapshot.reports.length>0 && <p className="dialog-note">ما فيه بلاغات مطابقة.</p>}
        {reports.map((item) => <article className="owner-suggestion" key={item.id}><p>{item.reason || "بدون سبب"}</p><div><span>{item.reviewed_at?"تمت المراجعة":"مفتوح"} · <time dateTime={item.created_at}>{when(item.created_at)}</time></span><button className="text-button" disabled={busy} onClick={()=>void run(item.reviewed_at?"reopen_report":"resolve_report",item.id)}><CheckCircle2 size={14}/>{item.reviewed_at?"إعادة فتح":"تمت المراجعة"}</button></div></article>)}
      </>}
      {tab === "الظروف" && <>
        {!snapshot && <p className="dialog-note">جارٍ التحميل…</p>}
        {snapshot?.envelopes?.length === 0 && <p className="dialog-note">لا توجد ظروف منشورة.</p>}
        {envelopes.length > 0 && <div className="owner-chips">{tally(envelopes.map((item) => COUNTRY_LABELS[item.country_code] ?? item.country_code)).map(([name, count]) => <span key={name}>{name} <em>{count}</em></span>)}</div>}
        {envelopes.map((item) => <article className="owner-suggestion" key={item.id}>
          <p>{item.body}</p>
          <div><span>{COUNTRY_LABELS[item.country_code] ?? item.country_code} · <time dateTime={item.created_at}>{when(item.created_at)}</time></span><button className="text-button danger" disabled={busy} aria-label="إخفاء الظرف" onClick={() => void run("hide_envelope", item.id)}><EyeOff size={14} /> إخفاء</button></div>
        </article>)}
      </>}
      {tab === "الاقتراحات" && <>
        {!snapshot && <p className="dialog-note">جارٍ التحميل…</p>}
        {snapshot?.suggestions?.length === 0 && <p className="dialog-note">لا توجد اقتراحات بعد.</p>}
        {suggestions.map((item) => <article className="owner-suggestion" key={item.id}>
          <p>{item.body}</p>
          <div><time dateTime={item.created_at}>{when(item.created_at)}</time><button className="text-button danger" disabled={busy} aria-label="حذف الاقتراح" onClick={() => { if(window.confirm("حذف الاقتراح نهائيًا؟")) void run("delete_suggestion", item.id); }}><Trash2 size={14} /> حذف</button></div>
        </article>)}
      </>}
      {tab === "الإعدادات" && <>
        <section className="owner-section">
          <h3>إشعار للجميع</h3>
          <p className="dialog-note">الحالي: {snapshot?.settings.announcement || "لا يوجد إشعار"}</p>
          <textarea className="glass-input glass-textarea" maxLength={240} aria-label="نص الإشعار العام" placeholder="رسالة قصيرة تظهر أعلى كل الشاشات…" value={announcement} onChange={(event) => setAnnouncement(event.target.value)} />
          <div className="panel-actions"><button className="dialog-button" disabled={busy || !snapshot || !announcement.trim()} onClick={() => void run("announcement", announcement).then(ok => { if(ok) setAnnouncement(""); })}>نشر الإشعار</button><button className="secondary-button" disabled={busy || !snapshot} onClick={() => void run("announcement", "")}>مسح الإشعار</button></div>
        </section>
        <section className="owner-section">
          <h3>الصيانة</h3>
          <p className="dialog-note">تفعيلها ينهي المحادثات الحالية ويوقف الدخول للجميع. الحالة الآن: <strong>{snapshot ? (maintenance ? "مفعّلة" : "الخدمة تعمل") : "—"}</strong></p>
          <button className={maintenance ? "dialog-button" : "secondary-button"} disabled={busy || !snapshot} onClick={() => { if (!maintenance && !window.confirm("تفعيل الصيانة وإنهاء المحادثات الحالية؟")) return; void run("maintenance", String(!maintenance)); }}>{maintenance ? "إيقاف الصيانة" : "تفعيل الصيانة"}</button>
        </section>
        <section className="owner-section"><h3><Users size={15}/> المحادثات الجماعية</h3><p className="dialog-note">إيقاف البحث الجديد فقط، بدون قطع الغرف التي تعمل حاليًا.</p><button className="secondary-button" disabled={busy || snapshot?.settings.group_enabled === undefined} onClick={()=>void run("group_enabled",String(!groupEnabled))}>{groupEnabled?"إيقاف دخول الجماعية":"تشغيل دخول الجماعية"}</button></section>
        <section className="owner-section"><h3><Wrench size={15}/> إصلاح الجلسات العالقة</h3><p className="dialog-note">ينهي المحادثات المنقطعة فقط ويزيل قوائم الانتظار التي فقدت الاتصال.</p><button className="secondary-button" disabled={busy || snapshot?.active_groups===undefined} onClick={()=>void run("cleanup")}>إصلاح الآن</button></section>
        <section className="owner-section">
          <h3>موقعك للتجربة</h3>
          <p className="dialog-note">يُستخدم موقع المدينة التقريبي بدل موقعك الحقيقي في المحادثات الثنائية والثلاثية والرباعية والمجلس الجديدة، مع بقاء دولة الاتصال كما هي.</p>
          <div className="owner-cities">{DUO_CITIES.map((city) => <button key={city.name} aria-pressed={selectedCity === city.name} className={selectedCity === city.name ? "selected" : ""} onClick={() => onCity(city.name)}>{city.name}</button>)}</div>
          {selectedCity && <><p className="dialog-note" role="status">تم اختيار {selectedCity} للمحادثة القادمة.</p><button className="secondary-button" onClick={onClearCity}>الرجوع لموقعي الحقيقي</button></>}
        </section>
      </>}
    </div>
    {notice && <p className="owner-notice" role="status">{notice}</p>}
  </div>;
}
