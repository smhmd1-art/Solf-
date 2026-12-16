import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { duoOwnerAction } from "@/lib/duo-api";
import { DUO_CITIES, type DuoCity } from "@/lib/duo";
import type { OwnerSnapshot } from "@/lib/duo-upgrades";

const TABS = ["الاقتراحات", "إشعار للجميع", "تغيير الموقع", "الصيانة"] as const;
type OwnerActionName = "read" | "announcement" | "maintenance" | "delete_suggestion";

export function DuoOwnerPanel({ token, onlineCount, selectedCity, onCity, onClearCity, onLogout }: {
  token: string;
  onlineCount: number | null;
  selectedCity: DuoCity | null;
  onCity: (name: DuoCity) => void;
  onClearCity: () => void;
  onLogout: () => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("الاقتراحات");
  const [snapshot, setSnapshot] = useState<OwnerSnapshot | null>(null);
  const [notice, setNotice] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(name: OwnerActionName, value = "") {
    if (name !== "read") setBusy(true);
    try {
      const result = await duoOwnerAction(name, value);
      if (!result) { setNotice("تعذر تنفيذ الطلب. تأكد من تشغيل سكربت قاعدة البيانات، أو أعد دخول المالك."); return; }
      setSnapshot(result);
      setNotice(name === "read" ? "" : "تم حفظ التغيير.");
    } catch { setNotice("تعذر الاتصال أو انتهت جلسة المالك. أعد الدخول وحاول مجدداً."); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    let active = true;
    const refresh = () => { if (active) void run("read"); };
    refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [token]);

  const maintenance = snapshot?.settings.maintenance ?? false;
  return <div className="owner-panel">
    <div className="owner-panel-top"><span className="owner-badge">جلسة آمنة · ساعة واحدة</span><button className="text-button" onClick={onLogout}>خروج المالك</button></div>
    <div className="owner-stats"><div><strong>{onlineCount ?? "—"}</strong><span>متصل الآن</span></div><div><strong>{snapshot?.active_chats ?? "—"}</strong><span>محادثات نشطة</span></div><div><strong>{snapshot?.queued ?? "—"}</strong><span>في الانتظار</span></div></div>
    <div className="owner-tabs" role="tablist" aria-label="أقسام لوحة المالك">{TABS.map((name) => <button role="tab" aria-selected={tab === name} key={name} onClick={() => { setTab(name); setNotice(""); }}>{name}</button>)}</div>
    <div className="owner-tab-body" role="tabpanel" aria-label={tab}>
      {tab === "الاقتراحات" && <>
        {!snapshot && <p className="dialog-note">جارٍ التحميل…</p>}
        {snapshot?.suggestions?.length === 0 && <p className="dialog-note">لا توجد اقتراحات بعد.</p>}
        {snapshot?.suggestions?.map((item) => <article className="owner-suggestion" key={item.id}>
          <p>{item.body}</p>
          <div><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString("ar", { day: "numeric", month: "short" })}</time><button className="text-button danger" disabled={busy} aria-label="حذف الاقتراح" onClick={() => void run("delete_suggestion", item.id)}><Trash2 size={14} /> حذف</button></div>
        </article>)}
      </>}
      {tab === "إشعار للجميع" && <>
        <p className="dialog-note">الإشعار الحالي: {snapshot?.settings.announcement || "لا يوجد إشعار"}</p>
        <textarea className="glass-input glass-textarea" maxLength={240} aria-label="نص الإشعار العام" placeholder="رسالة قصيرة تظهر أعلى كل الشاشات…" value={announcement} onChange={(event) => setAnnouncement(event.target.value)} />
        <div className="panel-actions"><button className="dialog-button" disabled={busy || !snapshot || !announcement.trim()} onClick={() => void run("announcement", announcement).then(() => setAnnouncement(""))}>نشر الإشعار</button><button className="secondary-button" disabled={busy || !snapshot} onClick={() => void run("announcement", "")}>مسح الإشعار</button></div>
      </>}
      {tab === "تغيير الموقع" && <>
        <p className="dialog-note">يُستخدم موقع المدينة التقريبي بدل موقعك الحقيقي في محادثاتك القادمة.</p>
        <div className="owner-cities">{DUO_CITIES.map((city) => <button key={city.name} aria-pressed={selectedCity === city.name} className={selectedCity === city.name ? "selected" : ""} onClick={() => onCity(city.name)}>{city.name}</button>)}</div>
        {selectedCity && <button className="secondary-button" onClick={onClearCity}>الرجوع لموقعي الحقيقي</button>}
      </>}
      {tab === "الصيانة" && <>
        <p className="dialog-note">تفعيل الصيانة ينهي المحادثات الحالية ويوقف الدخول للجميع حتى إيقافها.</p>
        <p className="dialog-note">الحالة الآن: <strong>{snapshot ? (maintenance ? "الصيانة مفعّلة" : "الخدمة تعمل") : "—"}</strong></p>
        <button className="dialog-button" disabled={busy || !snapshot} onClick={() => { if (!maintenance && !window.confirm("تفعيل الصيانة وإنهاء المحادثات الحالية؟")) return; void run("maintenance", String(!maintenance)); }}>{maintenance ? "إيقاف الصيانة" : "تفعيل الصيانة"}</button>
      </>}
    </div>
    {notice && <p className="owner-notice" role="status">{notice}</p>}
  </div>;
}
