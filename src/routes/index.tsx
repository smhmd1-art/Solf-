import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, CloudOff, FileText, Gamepad2, Globe, Mail, Megaphone, Wrench, Lightbulb, LockKeyhole, MessageCircle, Users, Moon, ShieldCheck, Sparkles, Sun, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase, requireAnonymousUser } from "@/lib/solf-supabase";
import { DUO_CITIES, type DuoChat, type DuoCity } from "@/lib/solf";
import { duoOwnerLogin, duoOwnerLogout, joinDuoQueue } from "@/lib/solf-api";
import { gentleNotification } from "@/lib/notify";
import { DuoChatRoom } from "@/components/SolfChatRoom";
import { SolfRooms, SolfStarLink } from "@/components/SolfRooms";
import { inviteCode } from "@/lib/solf-rooms";
import { DuoGroupRoom } from "@/components/SolfGroupRoom";
import { DuoPostalEnvelope } from "@/components/SolfPostalEnvelope";
import { DuoOwnerPanel } from "@/components/SolfOwnerPanel";
import { PREFERENCE_OPTIONS, SUGGESTION_MAX, type DuoSettings, type MatchPreference } from "@/lib/solf-upgrades";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "سولف — محادثة مجهولة" },
    { name: "description", content: "سولف، مساحة للدردشة المجهولة والألعاب والقروبات في دول الخليج." },
    { property: "og:title", content: "سولف — محادثة مجهولة" },
    { property: "og:description", content: "سولف مع شخص من الخليج، بدون اسم ولا حساب." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Index,
});

type View = "rooms" | "landing" | "searching" | "chat" | "group" | "blocked" | "error" | "maintenance";
type Modal = "owner" | "privacy" | "terms" | "setup" | "suggest" | null;
type OwnerStatus = "idle" | "checking" | "denied" | "verified" | "unavailable";
type SuggestStatus = "idle" | "sending" | "sent" | "failed";
type CoarseLocation = { latitude: number; longitude: number } | null;
const WAVE_OPTIONS = [
  { id: "sky", label: "سولف — سماوي" },
  { id: "green", label: "أخضر" },
  { id: "blue", label: "أزرق" },
  { id: "purple", label: "بنفسجي" },
  { id: "orange", label: "برتقالي" },
  { id: "rose", label: "وردي توتي" },
  { id: "teal", label: "فيروزي" },
  { id: "earth", label: "ترابي" },
] as const;
const WAVE_STORAGE_KEY = "duo_wave";
type Wave = (typeof WAVE_OPTIONS)[number]["id"];
type LegalPoint = { title: string; text: string };
const PRIVACY_POINTS: LegalPoint[] = [
  { title: "بدون حساب", text: "هويتك مجهولة تماماً: بدون بريد، بدون رقم، بدون تسجيل." },
  { title: "رسائل مؤقتة", text: "رسائل المطابقة العشوائية مؤقتة. القروبات تحفظ آخر 100 رسالة لكل غرفة، وتبقى عضويتك مرتبطة بجلستك المجهولة حتى بعد إغلاق الصفحة." },
  { title: "موقع تقريبي فقط", text: "تظهر دولة اتصالك الخليجية (أو آخر دولة خليجية تحققت منها جلستك أثناء السفر)، والمسافة التقريبية إذا كانت متاحة. لا نطلب عنوانك أو جنسيتك." },
  { title: "اسمك اختيارك", text: "الاسم المستعار اختياري في المطابقة العشوائية، ومطلوب في القروبات ويظهر لأعضائها." },
  { title: "داخل الخليج", text: "سولف يتيح بدء الاستخدام داخل الخليج. يُحفظ إذن مجهول مرتبط بجلستك لتقدر تكمل استخدامه أثناء السفر، دون حفظ عنوانك أو طلب هويتك." },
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
  const [wave, setWave] = useState<Wave>("sky");
  const [view, setView] = useState<View>("landing");
  const [roomInvite,setRoomInvite] = useState("");
  useEffect(() => { const code = inviteCode(window.location.hash); if(code||window.location.hash==="#groups"){setRoomInvite(code??"");setView("rooms");window.history.replaceState(window.history.state,"",window.location.pathname+window.location.search);} }, []);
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
  const [mode, setMode] = useState<"solf" | "trio" | "group" | "majlis">("solf");
  const [majlisReady, setMajlisReady] = useState(false);
  const [diverseCountries, setDiverseCountries] = useState(true);
  const [groupConnected, setGroupConnected] = useState(false);
  const [preference, setPreference] = useState<MatchPreference>("all");
  const [settings, setSettings] = useState<DuoSettings>({ announcement: "", maintenance: false });
  const [suggestion, setSuggestion] = useState("");
  const [suggestStatus, setSuggestStatus] = useState<SuggestStatus>("idle");
  const [colorsOpen, setColorsOpen] = useState(false);
  const colorMenuRef = useRef<HTMLDivElement>(null);
  const colorTriggerRef = useRef<HTMLButtonElement>(null);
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

  // The palette is anchored to the header; it never changes the header width.
  useEffect(() => {
    if (!colorsOpen) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !colorMenuRef.current?.contains(event.target)) setColorsOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setColorsOpen(false); colorTriggerRef.current?.focus(); }
    };
    colorMenuRef.current?.querySelector<HTMLButtonElement>(".wave-choice[aria-pressed=true]")?.focus({ preventScroll: true });
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [colorsOpen]);

  useEffect(() => { if (view !== "landing") setColorsOpen(false); }, [view]);

  function chooseWave(next: Wave) {
    setColorsOpen(false);
    colorTriggerRef.current?.focus({ preventScroll: true });
    setWave(next);
    try { window.localStorage.setItem(WAVE_STORAGE_KEY, next); } catch { /* private mode: the choice lasts for this visit only */ }
  }

  // Keep the page behind the app in the same theme, so Safari's bars and edges never show another colour.
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute("content", dark ? "#252B36" : "#F8F8FC");
  }, [dark]);

  // iPhone Safari does not resize the page for the keyboard: size the app to the visible area ourselves.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    let frame = 0;
    let last = 0;
    let lastTop = -1;
    let tallest = 0;
    let width = 0;
    let keyboardOpen = false;
    // Once per frame, and only when the height really changed, so typing never stutters.
    const apply = () => {
      frame = 0;
      const height = Math.round(viewport.height);
      if (height !== last) { last = height; document.documentElement.style.setProperty("--app-height", `${height}px`); }
      // iPhone can slide the visible area down instead of scrolling: follow it so the typing bar never hides.
      const top = Math.max(0, Math.round(viewport.offsetTop));
      if (top !== lastTop) { lastTop = top; document.documentElement.style.setProperty("--app-top", `${top}px`); }
      // Leave browser chrome resizing alone; only follow the visual viewport during keyboard use.
      // Keyboard counts as open when the visible area is clearly shorter than the tallest seen at this width.
      if (Math.round(viewport.width) !== width) { width = Math.round(viewport.width); tallest = 0; keyboardOpen = false; }
      tallest = Math.max(tallest, height);
      const focused = document.activeElement;
      const editing = focused instanceof HTMLElement && (focused.matches("input, textarea, [contenteditable=true]") || focused.isContentEditable);
      // Blur can occur before Safari finishes hiding the keyboard. Keep the same sizing mode until the viewport actually recovers.
      const deficit = tallest - height;
      keyboardOpen = keyboardOpen ? deficit > 75 : editing && deficit > 120;
      document.documentElement.classList.toggle("kb-open", keyboardOpen);
    };
    const sync = () => { if (!frame) frame = window.requestAnimationFrame(apply); };
    // iPhone ignores the no-zoom page setting for pinch: stop the gesture so the chat never gets stuck zoomed in.
    const noZoom = (event: Event) => event.preventDefault();
    apply();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    window.addEventListener("focusin", sync);
    window.addEventListener("focusout", sync);
    document.addEventListener("gesturestart", noZoom);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      document.removeEventListener("gesturestart", noZoom);
      document.documentElement.classList.remove("kb-open");
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
      window.removeEventListener("focusin", sync);
      window.removeEventListener("focusout", sync);
      document.documentElement.style.removeProperty("--app-height");
      document.documentElement.style.removeProperty("--app-top");
    };
  }, []);

  useEffect(() => {
    if (import.meta.env.MODE === "test") return;
    let active = true;
    let settingsChannel: RealtimeChannel | null = null;
    async function loadSettings() {
      const { data } = await supabase.from("duo_settings").select("announcement,maintenance,group_enabled").eq("id", 1).maybeSingle();
      if (active && data) setSettings(data as DuoSettings);
    }
    async function connectPresence() {
      try {
        const user = await requireAnonymousUser();
        if (!active) return;
        setUserId(user.id);
        void loadSettings();
        void supabase.rpc("duo_group_six_ready").then(({ data, error }) => { if (active && !error) setMajlisReady(data === true); });
        settingsChannel = supabase.channel(`duo-settings-${user.id}-${Date.now()}`)
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "duo_settings", filter: "id=eq.1" }, (payload) => setSettings(payload.new as DuoSettings))
          .subscribe();
        const channel = supabase.channel("duo-presence", { config: { presence: { key: user.id } } });
        presenceChannel.current = channel;
        channel.on("presence", { event: "sync" }, () => {
          const states = Object.values(channel.presenceState()).flat() as { chatting?: boolean }[];
          setOnlineCount(Object.keys(channel.presenceState()).length);
          setChattingCount(states.filter((item) => item.chatting).length);
        }).subscribe((status) => {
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

  async function openChat(chatId: string) {
    const { data, error } = await supabase.from("duo_chats").select("*").eq("id", chatId).single();
    if (error || !data || data.ended_at) { setView("error"); return; }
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
    if (mode !== "solf") { if (mode === "majlis" && !majlisReady) return; if (settings.group_enabled === false) { setMode("solf"); setView("landing"); return; } setGroupConnected(false); setView("group"); return; }
    setView("searching");
    try {
      const user = await requireAnonymousUser();
      setUserId(user.id);
      const location = ownerCity ?? await getCoarseLocation();
      const channel = supabase.channel(`duo-matching-${user.id}-${Date.now()}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "duo_chats" }, (payload) => {
          const created = payload.new as DuoChat;
          if (created.user_one === user.id || created.user_two === user.id) void openChat(created.id);
        });
      matchChannel.current = channel;
      channel.subscribe();
      const result = await joinDuoQueue({
        latitude: location?.latitude ?? null,
        longitude: location?.longitude ?? null,
        nickname: nickname.trim(),
        preference,
        ownerCity: ownerToken ? ownerCity?.name : undefined,
      });
      if (result.status === "matched") await openChat(result.chatId);
      else if (result.status !== "waiting") {
        if (matchChannel.current) { void supabase.removeChannel(matchChannel.current); matchChannel.current = null; }
        setView(result.status);
      }
    } catch {
      if (matchChannel.current) { void supabase.removeChannel(matchChannel.current); matchChannel.current = null; }
      setView("error");
    }
  }

  // Keep the waiting entry fresh: entries idle for 35 seconds are dropped by the matcher.
  useEffect(() => {
    if (view !== "searching") return;
    const timer = window.setInterval(() => {
      void supabase.rpc("duo_queue_heartbeat").then(({ data }) => { if (data) void openChat(data as string); });
    }, 10000);
    return () => window.clearInterval(timer);
  }, [view]);

  // Maintenance switched on by the owner sends everyone back to the notice.
  useEffect(() => {
    if (!settings.maintenance) { setView((current) => current === "maintenance" ? "landing" : current); return; }
    setChat(null);
    setModal((current) => current === "owner" ? current : null);
    setView("maintenance");
  }, [settings.maintenance]);

  async function cancelSearch() {
    await supabase.rpc("duo_leave_queue");
    if (matchChannel.current) { void supabase.removeChannel(matchChannel.current); matchChannel.current = null; }
    setView("landing");
  }

  function leaveChat() {
    setChat(null);
    setGroupConnected(false);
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
    setOwnerCity(null);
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

  const landingVisible = view !== "chat" && view !== "group" && view !== "rooms";
  const groupSize = mode === "majlis" ? 6 : mode === "trio" ? 3 : 4;
  const legalFooter = () => <footer className="legal-bar" aria-label="معلومات سولف">
    <nav className="legal-links" aria-label="روابط سولف"><button onClick={() => setModal("privacy")}><ShieldCheck size={14} aria-hidden="true" />الخصوصية</button><button onClick={() => setModal("terms")}><FileText size={14} aria-hidden="true" />السياسة</button><button onClick={() => openSuggest()}><Lightbulb size={14} aria-hidden="true" />اقتراحات</button></nav>
    <SolfStarLink />
  </footer>;
  const searchPage = (options: { title: string; description: string; waiting: boolean; error?: string; cancel: () => void; retry?: () => void }) =>
    <main className="landing no-header">
      <div className="orbit orbit-one" aria-hidden="true" /><div className="orbit orbit-two" aria-hidden="true" /><div className="orbit-point point-one" aria-hidden="true" /><div className="orbit-point point-two" aria-hidden="true" />
      <section className="landing-card status-card" aria-label="حالة المحادثة">
        <div className="brand-area"><div className="chat-mark" aria-hidden="true"><span /><span /></div><h1><button onClick={tapLogo} aria-label="شعار سولف">سولف</button></h1></div>
        <div className="presence-pill" role="status"><span className={`presence-dot ${presence === "online" ? "is-live" : ""}`} /><span>{presence === "online" ? "متصل الآن" : presence === "offline" ? "الخدمة غير متاحة" : "بانتظار الاتصال"}</span>{presence === "online" && <><span className="presence-divider">•</span><span className="presence-secondary">{chattingCount} يدردشون حالياً</span></>}</div>
        <div className="search-state" aria-live="polite">
          {options.waiting ? <div className="solf-search-orbit" aria-hidden="true" data-count={mode === "majlis" ? 6 : mode === "group" ? 4 : mode === "trio" ? 3 : 2}><span className="solf-search-center"><Users size={27}/></span>{Array.from({length:mode === "majlis" ? 6 : mode === "group" ? 4 : mode === "trio" ? 3 : 2},(_,i)=><i key={i} style={{"--angle":`${i*360/(mode === "majlis" ? 6 : mode === "group" ? 4 : mode === "trio" ? 3 : 2)}deg`,"--delay":`${i*130}ms`} as React.CSSProperties}/>)}</div> : <span className="state-symbol"><MessageCircle size={24} /></span>}
          <h2>{options.title}</h2><p>{options.description}</p>
          {options.error && <p className="group-error" role="alert">{options.error}</p>}
          {options.retry && <button className="start-button" onClick={options.retry}>حاول مرة أخرى</button>}
          <button className="secondary-button" onClick={options.cancel}>{options.waiting ? "إلغاء البحث" : "العودة للرئيسية"}</button>
        </div>
      </section>
      {legalFooter()}
    </main>;
  const ownerOpen = modal === "owner" && ownerStatus === "verified" && Boolean(ownerToken);
  return (
    <div className={`duo-app ${dark ? "dark" : ""} ${view === "rooms" || view === "chat" || (view === "group" && groupConnected) ? "is-chat-view" : ""}`} dir="rtl" data-ready={ready} data-wave={wave}>
      <div className="ambient ambient-one" aria-hidden="true" /><div className="ambient ambient-two" aria-hidden="true" /><div className="ambient ambient-three" aria-hidden="true" />
      {settings.announcement && <div className="duo-banner" role="status"><Megaphone size={15} aria-hidden="true" /><span>{settings.announcement}</span></div>}
      {view !== "chat" && view !== "group" && view !== "searching" && view !== "rooms" && <header className="duo-header">
        <button className="header-wordmark" aria-label="سولف" onClick={tapLogo}><span className="wordmark-text">سولف</span><span className="brand-dot" /></button>
        <button className="solf-groups-tab" type="button" disabled={settings.group_enabled === false || settings.maintenance} onClick={()=>{setRoomInvite("");setView("rooms");}}><Users size={17}/>القروبات</button>
        <div className="header-controls menu-pill" ref={colorMenuRef}>
          <button type="button" className="wave-trigger" ref={colorTriggerRef} aria-label="لون سولف" aria-expanded={colorsOpen} aria-controls="solf-color-tray" onClick={() => setColorsOpen(open => !open)}><span className={`wave-trigger-swatch wave-choice-${wave}`} aria-hidden="true"/><ChevronDown size={14} className={colorsOpen ? "is-open" : ""}/></button>
          <div className="wave-picker solf-home-palette" id="solf-color-tray" role="group" aria-label="اختر لون سولف" aria-hidden={!colorsOpen} inert={!colorsOpen}>
            <div className="wave-picker-head"><strong>لون سولف</strong><button type="button" className="wave-picker-close" aria-label="إغلاق الألوان" onClick={()=>{setColorsOpen(false);colorTriggerRef.current?.focus();}}><X size={16}/></button></div>
            <div className="wave-picker-grid">{WAVE_OPTIONS.map(option => <button key={option.id} type="button" className={`wave-choice wave-choice-${option.id}`} aria-label={option.label} aria-pressed={wave === option.id} disabled={!colorsOpen} onClick={() => chooseWave(option.id)}><span className="wave-choice-swatch">{wave === option.id && <Check size={14} aria-hidden="true"/>}</span><span>{option.id === "sky" ? "سماوي" : option.label}</span></button>)}</div>
          </div>
          <button type="button" className="theme-toggle" onClick={() => { setColorsOpen(false); setDark(!dark); }} aria-label={dark ? "الوضع الفاتح" : "الوضع الداكن"}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
        </div>
      </header>}

      {view === "rooms" ? <main className="chat-main solf-room-main"><SolfRooms initialInvite={roomInvite} onExit={()=>{setRoomInvite("");setView("landing");}}/></main> : view === "group" ? <DuoGroupRoom key={groupSize} size={groupSize} diverseCountries={mode === "majlis" && diverseCountries} nickname={nickname} ownerCity={ownerToken?ownerCity?.name:undefined} renderWaiting={searchPage} onExit={leaveChat} onPresence={(chatting) => { setGroupConnected(chatting); if (presenceChannel.current) void presenceChannel.current.track({ chatting }); }} /> : view === "searching" ? searchPage({title: "جارٍ البحث عن محادثة…", description: "ابقَ هنا، ستبدأ المحادثة فور توفر شخص آخر.", waiting: true, cancel: () => void cancelSearch()}) : view === "chat" && chat ? <main className="chat-main"><DuoChatRoom key={chat.id} initialChat={chat} userId={userId} onNext={beginChat} onExit={leaveChat} /></main> : <main className={`landing ${view === "landing" ? "home-landing" : ""}`}>
        <div className="orbit orbit-one" aria-hidden="true" /><div className="orbit orbit-two" aria-hidden="true" /><div className="orbit-point point-one" aria-hidden="true" /><div className="orbit-point point-two" aria-hidden="true" />
        <section className={`landing-card ${view !== "landing" ? "status-card" : ""}`} aria-label="ابدأ مع سولف">
          <div className="brand-area"><div className="chat-mark" aria-hidden="true"><span /><span /></div><h1><button onClick={tapLogo} aria-label="شعار سولف">سولف</button></h1></div>
          <div className="presence-pill" role="status"><span className={`presence-dot ${presence === "online" ? "is-live" : ""}`} /><span>{presence === "online" ? "متصل الآن" : presence === "offline" ? "الخدمة غير متاحة" : "بانتظار الاتصال"}</span>{presence === "online" && <><span className="presence-divider">•</span><span className="presence-secondary">{chattingCount} يدردشون حالياً</span></>}</div>
          {onlineCount > 0 && <span className="sr-only">{onlineCount} متصلون</span>}

          {view === "blocked" && <div className="search-state"><span className="state-symbol"><Globe size={22} /></span><h2>سولف.. قريباً في دولتك</h2><p>الدخول الجديد متاح داخل الخليج. إذا كنت مسافراً، استخدم نفس المتصفح والجلسة التي سبق لك استخدامها داخل الخليج.</p><button className="secondary-button" onClick={() => setView("landing")}>العودة</button></div>}
          {view === "maintenance" && <div className="search-state"><span className="state-symbol"><Wrench size={22} /></span><h2>سولف في صيانة قصيرة</h2><p>نرجع لك قريباً. المحادثات متوقفة مؤقتاً.</p></div>}
          {view === "error" && <div className="search-state"><span className="state-symbol"><CloudOff size={22} /></span><h2>تعذر الاتصال بالخدمة</h2><p>لم تدخل قائمة الانتظار. تحقق من اتصالك وحاول مجدداً.</p><button className="start-button" onClick={() => void beginChat()}>حاول مرة أخرى</button><button className="secondary-button" onClick={() => setView("landing")}>العودة</button></div>}
          {view === "landing" && <>
            <p className="home-intro">محادثات عفوية وألعاب تفاعلية.</p>
            <div className="solf-mode-picker solf-mode-grid" role="group" aria-label="نوع المحادثة">
              {([{id:"solf",label:"ثنائية",count:2},{id:"trio",label:"ثلاثية",count:3},{id:"group",label:"رباعية",count:4},{id:"majlis",label:"المجلس",count:6}] as const).map(option => {
                const disabled=option.id!=="solf"&&(settings.group_enabled===false||(option.id==="majlis"&&!majlisReady));
                return <button key={option.id} type="button" aria-label={option.label} aria-pressed={mode===option.id} disabled={disabled} onClick={()=>setMode(option.id)}><span className="solf-mode-icon">{option.id==="solf"?<MessageCircle size={21}/>:<Users size={21}/>}</span><span className="solf-mode-copy"><strong>{option.label}</strong><small>{option.id==="majlis"&&!majlisReady?"قريبًا":option.count+" أشخاص"}</small></span>{mode===option.id&&<Check className="solf-mode-check" size={15}/>}</button>;
              })}
            </div>
            <button className="start-button solf-home-start" onClick={openSetup}><span>{mode==="majlis"?"ادخل المجلس":mode==="group"?"ابدأ الرباعية":mode==="trio"?"ابدأ الثلاثية":"ابدأ الدردشة"}</span><ArrowLeft size={20} strokeWidth={1.8}/></button>
          </>}
        </section>
        {view === "landing" && <HomeFeatures />}
        {legalFooter()}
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
            <Dialog.Description className="dialog-description">{modal === "privacy" ? "محادثات مجهولة ومؤقتة في الخليج." : "سولف مساحة محترمة للمحادثة المجهولة في الخليج."}</Dialog.Description>
            <ol className="legal-list">{(modal === "privacy" ? PRIVACY_POINTS : TERMS_POINTS).map((point, index) => <li key={point.title}><span aria-hidden="true">{index + 1}</span><div><strong>{point.title}</strong><p>{point.text}</p></div></li>)}</ol>
            <button className="dialog-button" onClick={() => setModal(null)}>فهمت</button>
          </>}
          {modal === "setup" && <>
            <div className="dialog-symbol"><Sparkles size={24} /></div>
            <Dialog.Title className="dialog-title">قبل ما نبدأ</Dialog.Title>
            <Dialog.Description className="dialog-description">اختيارات سريعة وتقدر تتخطاها.</Dialog.Description>
            <form className="setup-form" onSubmit={(event) => { event.preventDefault(); setModal(null); void beginChat(); }}>
              <label className="field-label" htmlFor="duo-nickname">تحب تحط اسمك؟ (اختياري)</label>
              <input id="duo-nickname" className="glass-input" maxLength={20} autoComplete="off" placeholder="متصل مجهول" value={nickname} onChange={(event) => setNickname(event.target.value)} />
              {mode === "solf" && <><span className="field-label" id="duo-preference-label">مع من تحب تتكلم؟</span>
              <div className="preference-pills" role="group" aria-labelledby="duo-preference-label">
                {PREFERENCE_OPTIONS.map((option) => <button key={option.id} type="button" className={preference === option.id ? "selected" : ""} aria-pressed={preference === option.id} onClick={() => setPreference(option.id)}>{option.label}</button>)}
              </div>
              </>}
              {mode !== "solf" && <p className="dialog-description group-setup-note">تبدأ المحادثة عند اكتمال {mode === "majlis" ? "ستة" : mode === "trio" ? "ثلاثة" : "أربعة"} أشخاص.</p>}
              {mode === "majlis" && <label className="solf-country-option"><input type="checkbox" checked={diverseCountries} onChange={event=>setDiverseCountries(event.target.checked)}/><span>فضّل تنوّع دول الاتصال الخليجية<small>إذا ما توفر شخص من كل دولة، بنجمع المتاحين.</small></span></label>}
              <button type="submit" className="dialog-button">يلا نبدأ</button>
            </form>
          </>}
          {modal === "suggest" && <>
            <div className="dialog-symbol"><Lightbulb size={24} /></div>
            <Dialog.Title className="dialog-title">اقتراحات</Dialog.Title>
            <Dialog.Description className="dialog-description">عندك فكرة تحلّي سولف؟ اكتب اقتراحك هنا.</Dialog.Description>
            {suggestStatus === "sent" ? <p className="suggest-thanks" role="status">شكراً! وصل اقتراحك.</p> : <form className="setup-form" onSubmit={(event) => void submitSuggestion(event)}>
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

function HomeFeatures() {
  const section = useRef<HTMLElement>(null);
  const [city, setCity] = useState<string | null>(null);
  const [dialect, setDialect] = useState<string | null>(null);
  useEffect(() => {
    if (!section.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) entry.target.classList.add("feature-arrived");
        else entry.target.classList.remove("feature-arrived");
      }
    }, { threshold: 0.12 });
    section.current.querySelectorAll(".home-feature").forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, []);
  return <section className="home-features" ref={section} aria-label="جرّب سولف">
    <h2>جرّب بنفسك</h2>
    <article className="home-feature feature-letter">
      <div className="feature-heading"><span className="feature-icon"><Mail size={20} /></span><div><h3>رسالة داخل ظرف</h3><p>اضغط على الظرف وافتح الرسالة</p></div></div>
      <div className="home-envelope-preview"><DuoPostalEnvelope text="يا هلا بمن نوّر سولف ♥" /></div>
    </article>
    <article className="home-feature">
      <div className="feature-heading"><span className="feature-icon"><Globe size={20} /></span><div><h3>تحدي المدن</h3><p>اختبر معرفتك بمدن الخليج</p></div></div>
      <p className="feature-question">أي مدينة تُعرف بعروس البحر الأحمر؟</p>
      <div className="feature-answers stage-options">{["الرياض", "جدة", "الدمام", "الخبر"].map(answer => <button key={answer} type="button" aria-pressed={city === answer} className={city === answer ? answer === "جدة" ? "correct" : "wrong" : ""} onClick={() => setCity(answer)}>{answer}</button>)}</div>
      <p className="feature-result" aria-live="polite">{city ? city === "جدة" ? "صح عليك!" : "مو هي، جرّب مرة ثانية." : ""}</p>
    </article>
    <article className="home-feature">
      <div className="feature-heading"><span className="feature-icon"><Gamepad2 size={20} /></span><div><h3>تحدي اللهجات</h3><p>كلمات خليجية نستخدمها كل يوم</p></div></div>
      <p className="feature-question">إذا قال لك أحد «أبشر»، وش يقصد؟</p>
      <div className="feature-answers">{["حاضر", "تمهل", "مشغول", "ما فهمت"].map(answer => <button key={answer} type="button" aria-pressed={dialect === answer} className={dialect === answer ? answer === "حاضر" ? "correct" : "wrong" : ""} onClick={() => setDialect(answer)}>{answer}</button>)}</div>
      <p className="feature-result" aria-live="polite">{dialect ? dialect === "حاضر" ? "كفو، إجابة صحيحة!" : "قريبة! حاول مرة ثانية." : ""}</p>
    </article>
  </section>;
}
