import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CloudOff, FileText, Globe, Megaphone, Wrench, Lightbulb, LockKeyhole, LoaderCircle, MessageCircle, Moon, ShieldCheck, Sparkles, Sun, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase, requireAnonymousUser } from "@/lib/duo-supabase";
import { DUO_CITIES, type DuoChat, type DuoCity } from "@/lib/duo";
import { duoAccess, duoOwnerLogin, duoOwnerLogout, joinDuoQueue } from "@/lib/duo-api";
import { gentleNotification } from "@/lib/notify";
import { DuoDeck } from "@/components/DuoDeck";
import { DuoChatRoom } from "@/components/DuoChatRoom";
import { DuoOwnerPanel } from "@/components/DuoOwnerPanel";
import { PREFERENCE_OPTIONS, SUGGESTION_MAX, type DuoSettings, type MatchPreference } from "@/lib/duo-upgrades";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "دُو — محادثة مجهولة" },
    { name: "description", content: "دُو، مساحة بسيطة للدردشة المجهولة بين شخصين في دول الخليج." },
    { property: "og:title", content: "دُو — محادثة مجهولة" },
    { property: "og:description", content: "شخص جديد. حديث مجهول. مساحة لكما." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Index,
});

type View = "landing" | "searching" | "chat" | "blocked" | "error" | "maintenance";
type Modal = "owner" | "privacy" | "terms" | "setup" | "suggest" | null;
type OwnerStatus = "idle" | "checking" | "denied" | "verified" | "unavailable";
type SuggestStatus = "idle" | "sending" | "sent" | "failed";
type CoarseLocation = { latitude: number; longitude: number } | null;
const WAVE_OPTIONS = [
  { id: "green", label: "أخضر" },
  { id: "blue", label: "أزرق ليلي" },
  { id: "purple", label: "بنفسجي" },
  { id: "orange", label: "برتقالي" },
  { id: "rose", label: "توتي" },
  { id: "teal", label: "فيروزي" },
] as const;
const WAVE_STORAGE_KEY = "duo_wave";
type Wave = (typeof WAVE_OPTIONS)[number]["id"];
type LegalPoint = { title: string; text: string };
const PRIVACY_POINTS: LegalPoint[] = [
  { title: "بدون حساب", text: "تدخل بجلسة مجهولة بدون بريد أو رقم جوال." },
  { title: "رسائل مؤقتة", text: "تُحذف الرسائل نهائياً فور انتهاء المحادثة، ولا أحد يقدر يرجع لها." },
  { title: "موقع تقريبي فقط", text: "إذا اخترت القريب أو البعيد نطلب موقعك ونشارك إحداثيات مقربة مع الطرف الآخر لحساب المسافة." },
  { title: "اسمك اختيارك", text: "الاسم المستعار اختياري، ويظهر للطرف الآخر خلال المحادثة فقط." },
  { title: "داخل الخليج", text: "دُو متاح داخل دول الخليج فقط، ونعرف الدولة من الاتصال بدون حفظ عنوانك." },
];
const TERMS_POINTS: LegalPoint[] = [
  { title: "الاحترام أولاً", text: "تحدث بلطف واحترم الطرف الآخر." },
  { title: "لا بيانات شخصية", text: "لا تشارك رقمك أو حساباتك أو بيانات غيرك." },
  { title: "محتوى ممنوع", text: "الإساءة والتحرش والمحتوى غير القانوني ممنوعة." },
  { title: "بلّغ واحظر", text: "تقدر تبلّغ عن أي إساءة وتحظر صاحبها فوراً من داخل المحادثة." },
  { title: "أنت المتحكم", text: "تقدر تنهي أي محادثة أو لعبة في أي لحظة." },
];

function getCoarseLocation(): Promise<CoarseLocation> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), 4500);
    navigator.geolocation.getCurrentPosition((position) => {
      window.clearTimeout(timer);
      resolve({ latitude: Math.round(position.coords.latitude * 100) / 100, longitude: Math.round(position.coords.longitude * 100) / 100 });
    }, () => { window.clearTimeout(timer); resolve(null); }, { timeout: 4000, maximumAge: 300000, enableHighAccuracy: false });
  });
}

function Index() {
  const [dark, setDark] = useState(false);
  const [ready, setReady] = useState(false);
  const [wave, setWave] = useState<Wave>("purple");
  const [view, setView] = useState<View>("landing");
  const [modal, setModal] = useState<Modal>(null);
  const [ownerStatus, setOwnerStatus] = useState<OwnerStatus>("idle");
  const [ownerToken, setOwnerToken] = useState("");
  const [ownerCity, setOwnerCity] = useState<(typeof DUO_CITIES)[number] | null>(null);
  const [passcode, setPasscode] = useState("");
  const [userId, setUserId] = useState("");
  const [chat, setChat] = useState<DuoChat | null>(null);
  const [presence, setPresence] = useState<"connecting" | "online" | "offline">("connecting");
  const [onlineCount, setOnlineCount] = useState(0);
  const [chattingCount, setChattingCount] = useState(0);
  const [nickname, setNickname] = useState("");
  const [preference, setPreference] = useState<MatchPreference>("all");
  const [settings, setSettings] = useState<DuoSettings>({ announcement: "", maintenance: false });
  const [suggestion, setSuggestion] = useState("");
  const [suggestStatus, setSuggestStatus] = useState<SuggestStatus>("idle");
  const search = useRef(0);
  const opening = useRef("");
  const [colorsOpen, setColorsOpen] = useState(false);
  const logoTaps = useRef(0);
  const presenceChannel = useRef<RealtimeChannel | null>(null);
  const matchChannel = useRef<RealtimeChannel | null>(null);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    setDark(preference.matches);
    const saved = WAVE_OPTIONS.find((option) => option.id === window.localStorage.getItem(WAVE_STORAGE_KEY));
    if (saved) setWave(saved.id);
    setReady(true);
  }, []);

  // The colour button is one stack: the first tap spreads the four colours, picking one gathers them again.
  function chooseWave(next: Wave) {
    if (!colorsOpen) { setColorsOpen(true); return; }
    setColorsOpen(false);
    setWave(next);
    try { window.localStorage.setItem(WAVE_STORAGE_KEY, next); } catch { /* private mode: the choice lasts for this visit only */ }
  }

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    const colors = {
      purple: ["#f2effc","#151124"], green: ["#edf8f0","#0c1d18"],
      blue: ["#edf3ff","#0d172d"], orange: ["#fff3e9","#22170e"],
      rose: ["#fff0f5","#24121d"], teal: ["#e8f7f8","#0b1c22"],
    };
    const edge = colors[wave][dark ? 1 : 0]!;
    root.style.setProperty("--edge", edge);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content",edge);
  }, [dark,wave]);

  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let frame = 0, width = 0, fullHeight = 0, lastHeight = 0, lastTop = -1;
    const apply = () => {
      frame = 0;
      if (viewport && viewport.scale !== 1) return;
      const height = Math.ceil(viewport?.height ?? window.innerHeight);
      if (!height) return;
      if (width !== window.innerWidth) { width = window.innerWidth; fullHeight = 0; }
      fullHeight = Math.max(fullHeight, height, window.innerHeight);
      const keyboard = fullHeight - height > 115 && document.activeElement?.matches('input, textarea');
      const top = keyboard ? Math.max(0, Math.round(viewport?.offsetTop ?? 0)) : 0;
      if (height !== lastHeight) { lastHeight = height; root.style.setProperty("--app-height", height + "px"); }
      if (top !== lastTop) { lastTop = top; root.style.setProperty("--app-top", top + "px"); }
      root.classList.toggle("kb-open", Boolean(keyboard));
    };
    const sync = () => { if (!frame) frame = requestAnimationFrame(apply); };
    apply();
    const events: [EventTarget, string][] = [[window,"resize"],[window,"pageshow"],[document,"focusin"],[document,"focusout"]];
    if (viewport) events.push([viewport,"resize"],[viewport,"scroll"]);
    events.forEach(([target,name]) => target.addEventListener(name,sync,{passive:true}));
    return () => {
      cancelAnimationFrame(frame);
      events.forEach(([target,name]) => target.removeEventListener(name,sync));
      root.classList.remove("kb-open");
      root.style.removeProperty("--app-height");
      root.style.removeProperty("--app-top");
    };
  }, []);

  useEffect(() => {
    if (import.meta.env.MODE === "test") return;
    let active = true;
    let settingsChannel: RealtimeChannel | null = null;
    async function loadSettings() {
      const { data } = await supabase.from("duo_settings").select("announcement,maintenance").eq("id", 1).maybeSingle();
      if (active && data) setSettings(data as DuoSettings);
    }
    async function connectPresence() {
      try {
        const user = await requireAnonymousUser();
        if (!active) return;
        const allowed=await duoAccess();
        if(!active) return;
        if(!allowed) {setView("blocked");setPresence("offline");return;}
        setUserId(user.id);
        void loadSettings();
        settingsChannel = supabase.channel(`duo-settings-${user.id}-${Date.now()}`)
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "duo_settings", filter: "id=eq.1" }, (payload) => setSettings(payload.new as DuoSettings))
          .subscribe();
        const channel = supabase.channel("duo-presence", { config: { presence: { key: user.id } } });
        presenceChannel.current = channel;
        channel.on("presence", { event: "sync" }, () => {
          if(!active) return;
          const states = Object.values(channel.presenceState());
          setOnlineCount(states.length);
          setChattingCount(states.filter((devices) => devices.some((device) => (device as {chatting?:boolean}).chatting)).length);
        }).subscribe((status) => {
          if(!active) return;
          if (status === "SUBSCRIBED") { setPresence("online"); void channel.track({ chatting: false }); }
          else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setPresence("offline");
        });
      } catch { if (active) setPresence("offline"); }
    }
    void connectPresence();
    return () => {
      active = false;
      if (settingsChannel) void supabase.removeChannel(settingsChannel);
      if (presenceChannel.current) void supabase.removeChannel(presenceChannel.current);
      if (matchChannel.current) void supabase.removeChannel(matchChannel.current);
    };
  }, []);

  function tapLogo() {
    logoTaps.current += 1;
    if (logoTaps.current >= 5) {
      logoTaps.current = 0;
      setOwnerStatus(ownerToken ? "verified" : "idle");
      setPasscode("");
      setModal("owner");
    }
  }

  async function openChat(chatId: string, attempt: number) {
    if (search.current !== attempt || opening.current) return;
    opening.current = chatId;
    const { data, error } = await supabase.from("duo_chats").select("*").eq("id", chatId).single();
    if (search.current !== attempt) return;
    opening.current = "";
    if (error || !data || data.ended_at) { setView("error"); return; }
    search.current++;
    if (matchChannel.current) { void supabase.removeChannel(matchChannel.current); matchChannel.current = null; }
    setChat(data as DuoChat);
    setView("chat");
    gentleNotification();
    if (presenceChannel.current) void presenceChannel.current.track({ chatting: true });
  }

  function openSetup() {
    if (settings.maintenance) { setView("maintenance"); return; }
    setModal("setup");
  }

  async function beginChat() {
    if (settings.maintenance) { setChat(null); setView("maintenance"); return; }
    const attempt = ++search.current;
    opening.current = "";
    void presenceChannel.current?.track({chatting:false});
    setView("searching");
    try {
      const user = await requireAnonymousUser();
      setUserId(user.id);
      if (search.current !== attempt) return;
      if (!userId && !(await duoAccess())) {if(search.current===attempt)setView("blocked");return;}
      if(search.current!==attempt)return;
      const location = ownerCity ?? (preference !== "all" ? await getCoarseLocation() : null);
      if (search.current !== attempt) return;
      const channel = supabase.channel(`duo-matching-${user.id}-${Date.now()}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "duo_chats" }, (payload) => {
          const created = payload.new as DuoChat;
          if (created.user_one === user.id || created.user_two === user.id) void openChat(created.id, attempt);
        });
      matchChannel.current = channel;
      channel.subscribe();
      const result = await joinDuoQueue({
        latitude: location?.latitude ?? null,
        longitude: location?.longitude ?? null,
        nickname: nickname.trim(),
        preference,
      });
      if (search.current !== attempt) return;
      if (result.status === "matched") await openChat(result.chatId, attempt);
      else if (result.status !== "waiting") {
        if (matchChannel.current) { void supabase.removeChannel(matchChannel.current); matchChannel.current = null; }
        setView(result.status);
      }
    } catch {
      if (search.current !== attempt) return;
      if (matchChannel.current) { void supabase.removeChannel(matchChannel.current); matchChannel.current = null; }
      setView("error");
    }
  }

  // Keep the waiting entry fresh: entries idle for 35 seconds are dropped by the matcher.
  useEffect(() => {
    if (view !== "searching") return;
    const attempt = search.current;
    const timer = window.setInterval(() => {
      void supabase.rpc("duo_queue_heartbeat").then(({ data,error }) => {
        if(search.current !== attempt) return;
        if (error?.message.includes("duo_country_blocked")) { search.current++; setView("blocked"); }
        else if (data) void openChat(data as string,attempt);
      });
    }, 10000);
    return () => window.clearInterval(timer);
  }, [view]);

  // Maintenance switched on by the owner sends everyone back to the notice.
  useEffect(() => {
    if (!settings.maintenance) { setView((current) => current === "maintenance" ? "landing" : current); return; }
    search.current++;
    setChat(null);
    setModal((current) => current === "owner" ? current : null);
    setView("maintenance");
  }, [settings.maintenance]);

  async function cancelSearch() {
    search.current++;
    void supabase.rpc("duo_leave_queue").then(() => {});
    if (matchChannel.current) { void supabase.removeChannel(matchChannel.current); matchChannel.current = null; }
    setView("landing");
  }

  function leaveChat() {
    setChat(null);
    setView("landing");
    if (presenceChannel.current) void presenceChannel.current.track({ chatting: false });
  }

  async function submitOwner(event: React.FormEvent) {
    event.preventDefault();
    setOwnerStatus("checking");
    try {
      await requireAnonymousUser();
      const result = await duoOwnerLogin(passcode);
      setOwnerStatus(result);
      if (result === "verified") { setOwnerToken("active"); setPasscode(""); }
    } catch { setOwnerStatus("unavailable"); }
  }

  function chooseOwnerCity(name: DuoCity) {
    setOwnerCity(DUO_CITIES.find((item) => item.name === name) ?? null);
  }

  function ownerLogout() {
    void duoOwnerLogout();
    setOwnerToken("");
    setOwnerStatus("idle");
    setModal(null);
  }

  async function submitSuggestion(event: React.FormEvent) {
    event.preventDefault();
    const body = suggestion.trim().slice(0, SUGGESTION_MAX);
    if (!body) return;
    setSuggestStatus("sending");
    try {
      await requireAnonymousUser();
      const { error } = await supabase.from("duo_suggestions").insert({ body });
      if (error) throw error;
      setSuggestion("");
      setSuggestStatus("sent");
    } catch { setSuggestStatus("failed"); }
  }

  function openSuggest() { setSuggestStatus("idle"); setModal("suggest"); }

  const landingVisible = view !== "chat";
  const ownerOpen = modal === "owner" && ownerStatus === "verified" && Boolean(ownerToken);
  return (
    <div className={`duo-app ${dark ? "dark" : ""}`} dir="rtl" data-ready={ready} data-wave={wave}>
      <div className="ambient ambient-one" aria-hidden="true" /><div className="ambient ambient-two" aria-hidden="true" /><div className="ambient ambient-three" aria-hidden="true" />
      {settings.announcement && <div className="duo-banner" role="status"><Megaphone size={15} aria-hidden="true" /><span>{settings.announcement}</span></div>}
      {view !== "chat" && view !== "searching" && <header className="duo-header">
        <button className="header-wordmark" aria-label="دُو" onClick={tapLogo}><span className="wordmark-text">دُو</span><span className="brand-dot" /></button>
        <div className="header-controls menu-pill">
          <div className={`color-stack ${colorsOpen ? "is-open" : ""}`} role="group" aria-label="لون موجة الخلفية">
            {WAVE_OPTIONS.map((option, index) => <button key={option.id} type="button" className={`color-dot color-${option.id} ${wave === option.id ? "active" : ""}`} style={{ "--i": index, "--behind": WAVE_OPTIONS.filter((item) => item.id !== wave).findIndex((item) => item.id === option.id) + 1 } as React.CSSProperties} aria-label={option.label} aria-pressed={wave === option.id} title={option.label} onClick={() => chooseWave(option.id)} />)}
          </div>
          <button className="theme-toggle" onClick={() => setDark(!dark)} aria-label={dark ? "الوضع الفاتح" : "الوضع الداكن"}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
        </div>
      </header>}

      {view === "chat" && chat ? <main className="chat-main"><DuoChatRoom key={chat.id} initialChat={chat} userId={userId} onNext={beginChat} onExit={leaveChat} /></main> : <main className={`landing ${view === "searching" ? "no-header" : ""}`}>
        <div className="orbit orbit-one" aria-hidden="true" /><div className="orbit orbit-two" aria-hidden="true" /><div className="orbit-point point-one" aria-hidden="true" /><div className="orbit-point point-two" aria-hidden="true" />
        <section className={`landing-card ${view !== "landing" ? "status-card" : ""}`} aria-label="ابدأ مع دُو">
          <div className="brand-area"><div className="chat-mark" aria-hidden="true"><span /><span /></div><h1><button onClick={tapLogo} aria-label="شعار دُو">دُو</button></h1></div>
          <div className="presence-pill" role="status"><span className={`presence-dot ${presence === "online" ? "is-live" : ""}`} /><span>{presence === "online" ? "متصل الآن" : presence === "offline" ? "الخدمة غير متاحة" : "بانتظار الاتصال"}</span>{presence === "online" && <><span className="presence-divider">•</span><span className="presence-secondary">{chattingCount} يدردشون حالياً</span></>}</div>
          {onlineCount > 0 && <span className="sr-only">{onlineCount} متصلون</span>}

          {view === "searching" && <div className="search-state"><LoaderCircle className="spin animate-spin" size={33} /><h2>ندور لك أحد صاحي الحين...</h2><p>ابقَ هنا، ستبدأ المحادثة فور توفر شخص.</p><button className="secondary-button" onClick={() => void cancelSearch()}>إلغاء البحث</button></div>}
          {view === "blocked" && <div className="search-state"><span className="state-symbol"><Globe size={22} /></span><h2>دُو لأهل الخليج</h2><p>لازم نقدر نتحقق إن اتصالك من إحدى دول الخليج الست.</p><button className="secondary-button" onClick={() => setView("landing")}>العودة</button></div>}
          {view === "maintenance" && <div className="search-state"><span className="state-symbol"><Wrench size={22} /></span><h2>دُو في صيانة قصيرة</h2><p>نرجع لك قريباً. المحادثات متوقفة مؤقتاً.</p></div>}
          {view === "error" && <div className="search-state"><span className="state-symbol"><CloudOff size={22} /></span><h2>تعذر الاتصال بالخدمة</h2><p>لم تدخل قائمة الانتظار. تحقق من اتصالك وحاول مجدداً.</p><button className="start-button" onClick={() => void beginChat()}>حاول مرة أخرى</button><button className="secondary-button" onClick={() => setView("landing")}>العودة</button></div>}
          {view === "landing" && <>
            <DuoDeck />
            <div className="card-divider" />
            {ownerCity && <div className="owner-location"><LockKeyhole size={13} /> موقع المالك التقريبي: {ownerCity.name}<button onClick={() => setOwnerCity(null)} aria-label="إزالة موقع المالك"><X size={13} /></button></div>}
            <button className="start-button" onClick={openSetup}><MessageCircle size={21} strokeWidth={1.7} /><span>ابدأ الدردشة</span><ArrowLeft size={20} strokeWidth={1.8} /></button>
          </>}
        </section>
        <footer className="legal-bar" aria-label="معلومات دُو">
          <nav className="legal-links" aria-label="روابط دُو"><button onClick={() => setModal("privacy")}><ShieldCheck size={14} aria-hidden="true" />الخصوصية</button><button onClick={() => setModal("terms")}><FileText size={14} aria-hidden="true" />السياسة</button><button onClick={openSuggest}><Lightbulb size={14} aria-hidden="true" />اقتراحات</button></nav>
        </footer>
      </main>}

      <Dialog.Root open={modal !== null} onOpenChange={(open) => { if (!open) setModal(null); }}>
        <Dialog.Portal><Dialog.Overlay className="modal-overlay" /><Dialog.Content className={`duo-dialog glass-dialog ${ownerOpen ? "owner-dialog" : ""} ${dark ? "dark" : ""}`} dir="rtl" data-wave={wave}>
          <Dialog.Close className="dialog-close" aria-label="إغلاق"><X size={18} /></Dialog.Close>
          {modal === "owner" && (ownerOpen ? <>
            <Dialog.Title className="dialog-title">لوحة المالك</Dialog.Title>
            <Dialog.Description className="sr-only">متابعة الأعداد والبلاغات والظروف والاقتراحات وإعدادات التطبيق.</Dialog.Description>
            <DuoOwnerPanel token={ownerToken} onlineCount={presence === "online" ? onlineCount : null} chattingCount={presence === "online" ? chattingCount : null} selectedCity={ownerCity?.name ?? null} onCity={chooseOwnerCity} onClearCity={() => setOwnerCity(null)} onLogout={ownerLogout} />
          </> : <>
            <div className="dialog-symbol"><LockKeyhole size={24} /></div><Dialog.Title className="dialog-title">دخول المالك</Dialog.Title>
            <Dialog.Description className="dialog-description">أدخل رمز الدخول لفتح لوحة المالك.</Dialog.Description>
            <form onSubmit={(event) => void submitOwner(event)}>
              <input className="passcode-input" type="password" autoComplete="off" aria-label="رمز الدخول" placeholder="رمز الدخول" required minLength={8} maxLength={128} value={passcode} onChange={(event) => setPasscode(event.target.value)} />
              {ownerStatus === "denied" && <p className="owner-notice" role="alert">رمز الدخول غير صحيح.</p>}
              {ownerStatus === "unavailable" && <p className="owner-notice" role="alert">تعذر التحقق الآن. تأكد من اتصالك وحاول مجدداً.</p>}
              <button type="submit" className="dialog-button" disabled={ownerStatus === "checking"}>{ownerStatus === "checking" ? "جارٍ التحقق…" : "دخول"}</button>
            </form>
          </>)}
          {(modal === "privacy" || modal === "terms") && <>
            <div className="dialog-symbol">{modal === "privacy" ? <ShieldCheck size={24} /> : <FileText size={24} />}</div>
            <Dialog.Title className="dialog-title">{modal === "privacy" ? "الخصوصية" : "السياسة"}</Dialog.Title>
            <Dialog.Description className="dialog-description">{modal === "privacy" ? "محادثة مجهولة ومؤقتة بين شخصين في الخليج." : "دُو مساحة محترمة للمحادثة المجهولة في الخليج."}</Dialog.Description>
            <ol className="legal-list">{(modal === "privacy" ? PRIVACY_POINTS : TERMS_POINTS).map((point, index) => <li key={point.title}><span aria-hidden="true">{index + 1}</span><div><strong>{point.title}</strong><p>{point.text}</p></div></li>)}</ol>
            <button className="dialog-button" onClick={() => setModal(null)}>فهمت</button>
          </>}
          {modal === "setup" && <>
            <div className="dialog-symbol"><Sparkles size={24} /></div>
            <Dialog.Title className="dialog-title">قبل ما نبدأ</Dialog.Title>
            <Dialog.Description className="dialog-description">خلك على «الكل» للبدء بدون طلب موقعك.</Dialog.Description>
            <form className="setup-form" onSubmit={(event) => { event.preventDefault(); setModal(null); void beginChat(); }}>
              <label className="field-label" htmlFor="duo-nickname">تحب تحط اسمك؟ (اختياري)</label>
              <input id="duo-nickname" className="glass-input" maxLength={20} autoComplete="off" placeholder="متصل مجهول" value={nickname} onChange={(event) => setNickname(event.target.value)} />
              <span className="field-label" id="duo-preference-label">مع من تحب تتكلم؟</span>
              <div className="preference-pills" role="group" aria-labelledby="duo-preference-label">
                {PREFERENCE_OPTIONS.map((option) => <button key={option.id} type="button" className={preference === option.id ? "selected" : ""} aria-pressed={preference === option.id} onClick={() => setPreference(option.id)}>{option.label}</button>)}
              </div>
              <button type="submit" className="dialog-button">يلا نبدأ</button>
            </form>
          </>}
          {modal === "suggest" && <>
            <div className="dialog-symbol"><Lightbulb size={24} /></div>
            <Dialog.Title className="dialog-title">اقتراحات</Dialog.Title>
            <Dialog.Description className="dialog-description">عندك فكرة تحلّي دُو؟ اكتبها وتوصل للمؤسس مباشرة.</Dialog.Description>
            {suggestStatus === "sent" ? <p className="suggest-thanks" role="status">شكراً! وصل اقتراحك لمؤسس دُو</p> : <form className="setup-form" onSubmit={(event) => void submitSuggestion(event)}>
              <textarea className="glass-input glass-textarea" aria-label="اقتراحك" placeholder="اكتب اقتراحك هنا…" maxLength={SUGGESTION_MAX} value={suggestion} onChange={(event) => setSuggestion(event.target.value)} />
              <div className="field-foot"><small>{suggestion.length}/{SUGGESTION_MAX}</small></div>
              {suggestStatus === "failed" && <p className="owner-notice" role="alert">تعذر إرسال الاقتراح. حاول مرة ثانية.</p>}
              <button type="submit" className="dialog-button" disabled={suggestStatus === "sending" || !suggestion.trim()}>{suggestStatus === "sending" ? "جارٍ الإرسال…" : "إرسال الاقتراح"}</button>
            </form>}
          </>}
        </Dialog.Content></Dialog.Portal>
      </Dialog.Root>
      {!landingVisible && <span className="sr-only">محادثة مباشرة</span>}
    </div>
  );
}
