import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowUp, ShieldAlert, Users, X } from "lucide-react";
import { requireAnonymousUser, supabase } from "@/lib/duo-supabase";
import { COUNTRY_LABELS } from "@/lib/duo-upgrades";
import { gentleNotification } from "@/lib/notify";

type Member = { slot: number; nickname: string; country: string | null; active: boolean };
type GroupMessage = { id: string; sender_slot: number; body: string; created_at: string };
type Matched = { status: "matched"; capacity?: number; roomId: string; mySlot: number; members: Member[]; messages: GroupMessage[] };
type GroupState = Matched | { status: "waiting" | "ended" };
const COLORS = ["#38a8b0", "#c18cfa", "#e8a85d", "#ef7f9a"];
const color = (slot: number) => COLORS[slot - 1] ?? COLORS[0];
const label = (member?: Member) => member?.nickname?.trim() || (member ? "شخص " + member.slot : "مشارك");
const country = (member?: Member) => member?.country ? COUNTRY_LABELS[member.country] || "غير محددة" : "غير محددة";
type WaitingView = { title: string; description: string; waiting: boolean; error?: string; cancel: () => void; retry?: () => void };
export function DuoGroupRoom({ size, nickname, onExit, onPresence, renderWaiting }: { size: 3 | 4; nickname: string; onExit: () => void; onPresence: (chatting: boolean) => void; renderWaiting: (options: WaitingView) => ReactNode }) {
 const roomName = size === 3 ? "الثلاثية" : "الرباعية";
 const roomLabel = size === 3 ? "محادثة ثلاثية" : "محادثة رباعية";
 const [state,setState] = useState<GroupState>({status:"waiting"});
 const [ready,setReady] = useState(false);
 const [starting,setStarting] = useState(true);
 const [error,setError] = useState("");
 const [text,setText] = useState("");
 const [sending,setSending] = useState(false);
 const [reportOpen,setReportOpen] = useState(false);
 const room = useRef<string|null>(null);
 const active = useRef(false);
 const joining = useRef(false);
 const closing = useRef(false);
 const generation = useRef(0);
 const refreshing = useRef(false);
 const box = useRef<HTMLDivElement>(null);
 const bottom = useRef(true);
 const seen = useRef(new Set<string>());
 const presenceRef = useRef(onPresence); presenceRef.current = onPresence;
 const exitRef = useRef(onExit); exitRef.current = onExit;
 const refresh = useCallback(async () => {
  if (!active.current || closing.current || refreshing.current) return;
  refreshing.current = true;
  const currentGeneration = generation.current;
  try {
   const {data,error:failure} = await supabase.rpc("duo_group_state",{p_room:room.current});
   if (!active.current || closing.current || currentGeneration!==generation.current) return;
   if (failure) { setError("تعذر الاتصال بالغرفة. نحاول الاتصال من جديد."); return; }
   const result = data as GroupState;
   if (!result?.status) return;
   setError("");
   if (result.status==="matched") {
    room.current=result.roomId;
    let incoming = false;
    for(const message of result.messages) {
     if(!seen.current.has(message.id) && message.sender_slot!==result.mySlot) incoming=true;
     seen.current.add(message.id);
    }
    if(incoming) gentleNotification();
   }
   setState(result);
   presenceRef.current(result.status==="matched");
  } finally { refreshing.current=false; }
 },[]);
 const join = useCallback(async() => {
  if(joining.current || closing.current) return;
  joining.current=true;
  const currentGeneration=++generation.current;
  setReady(false);setStarting(true);setError("");setState({status:"waiting"});
  room.current=null;seen.current.clear();
  try {
   await requireAnonymousUser();
   if(!active.current || closing.current || currentGeneration!==generation.current) return;
   const {data,error:failure}=await supabase.rpc("duo_group_join_v2",{p_nickname:nickname.trim().slice(0,20),p_size:size});
   if(closing.current || !active.current || generation.current!==currentGeneration) {
    await supabase.rpc("duo_group_leave",{p_room:data??null});return;
   }
   if(failure) {
    setError(failure.message.includes("duo_country_blocked") ? "المحادثة متاحة للجلسات الخليجية فقط." : failure.message.includes("Group disabled") ? "المحادثات الجماعية متوقفة مؤقتًا." : failure.message.includes("Maintenance") ? "سولف في صيانة مؤقتة." : "تعذر بدء البحث، حاول مرة أخرى.");
    return;
   }
   room.current=typeof data==="string"?data:null;
   setReady(true);
   await refresh();
  } catch { if(active.current&&!closing.current) setError("تعذر الاتصال. حاول مرة أخرى."); }
  finally { joining.current=false; if(active.current&&!closing.current) setStarting(false); }
 },[nickname,refresh,size]);
 useEffect(()=>{
  active.current=true; closing.current=false; void join();
  const handlePageHide = (e:PageTransitionEvent)=>{if(!e.persisted){ void supabase.rpc("duo_group_leave",{p_room:room.current}); }};
  window.addEventListener("pagehide", handlePageHide);
  return()=>{active.current=false;window.removeEventListener("pagehide",handlePageHide);};
 },[join]);
 useEffect(()=>{
  if(!ready || state.status==="ended")return;
  const id=window.setInterval(()=>{if(!document.hidden)void refresh();},state.status==="matched"?1800:3500);
  const visible=()=>{if(!document.hidden)void refresh();};
  document.addEventListener("visibilitychange",visible);
  return()=>{window.clearInterval(id);document.removeEventListener("visibilitychange",visible);};
 },[ready,state.status,refresh]);
 const messageCount=state.status==="matched"?state.messages.length:0;
 const lastMessage=state.status==="matched"?state.messages.at(-1)?.id:undefined;
 useEffect(()=>{if(bottom.current&&box.current)box.current.scrollTop=box.current.scrollHeight;},[messageCount,lastMessage]);
 useEffect(()=>{
  const element=box.current;if(!element||typeof ResizeObserver==="undefined")return;
  const observer=new ResizeObserver(()=>{if(bottom.current)element.scrollTop=element.scrollHeight;});
  observer.observe(element);return()=>observer.disconnect();
 },[state.status]);
 async function leave(){
  if(closing.current)return;
  closing.current=true;generation.current++;
  try{await supabase.rpc("duo_group_leave",{p_room:room.current});} finally {presenceRef.current(false);exitRef.current();}
 }
 async function send(event:React.FormEvent){
  event.preventDefault();if(!room.current||!text.trim()||sending)return;
  const body=text.trim();setSending(true);
  try{
   const{error:failure}=await supabase.rpc("duo_group_send",{p_room:room.current,p_body:body});
   if(failure){setError("تعذر إرسال الرسالة. حاول مرة أخرى.");return;}
   bottom.current=true;setText(current=>current.trim()===body?"":current);await refresh();
  }finally{setSending(false);}
 }
 async function report(slot:number){
  if(!room.current||closing.current)return;
  const {error:failure}=await supabase.rpc("duo_group_report",{p_room:room.current,p_slot:slot});
  if(failure){setError("تعذر إرسال البلاغ. حاول مرة أخرى.");return;}
  closing.current=true;presenceRef.current(false);setReportOpen(false);setState({status:"ended"});setError("تم التبليغ والحظر.");
 }
 if(state.status!=="matched"){
  const waiting = starting || (ready && state.status==="waiting");
  return renderWaiting({
   waiting,
   title: waiting ? "جارٍ البحث عن محادثة…" : state.status==="ended" ? `انتهت ${roomName}` : "تعذر بدء المحادثة",
   description: waiting ? `ابقَ هنا، ستبدأ المحادثة فور اكتمال ${size === 3 ? "ثلاثة" : "أربعة"} أشخاص.` : "يمكنك بدء محادثة جديدة أو العودة للرئيسية.",
   error: error || undefined,
   cancel: () => void leave(),
   retry: waiting ? undefined : () => { closing.current=false;void join(); },
  });
 }
 return <main className="chat-main"><section className="chat-shell group-shell" aria-label={roomLabel}>
  <header className="group-header"><div className="group-title"><strong>{roomLabel}</strong><small>{state.members.filter(m=>m.active).length} من {state.capacity ?? state.members.length} متصلين</small></div>
    <button aria-label="التبليغ والحظر" onClick={()=>setReportOpen(!reportOpen)} aria-expanded={reportOpen}><ShieldAlert size={19} color="#ef6f77"/></button>
    <button aria-label="إنهاء المحادثة" onClick={()=>void leave()}><X size={20}/></button></header>
  <div className="group-members">{state.members.map(member=><div key={member.slot} className={"group-member "+(member.active?"is-active":"")} style={{"--member-color":color(member.slot)} as CSSProperties} title={country(member)}>
    <i className="member-dot"/><strong>{member.slot===state.mySlot?"أنت":label(member)}</strong><span>{country(member)}</span>
  </div>)}</div>
  {reportOpen&&<div className="group-report-panel"><strong>اختر الشخص للتبليغ والحظر</strong><small>سيتم إنهاء مشاركتك في هذه الغرفة.</small>{state.members.filter(m=>m.slot!==state.mySlot).map(member=><button key={member.slot} onClick={()=>void report(member.slot)}>{label(member)} · {country(member)}</button>)}<button onClick={()=>setReportOpen(false)}>إلغاء</button></div>}
  <div ref={box} className="messages" aria-live="polite" onScroll={event=>{const e=event.currentTarget;bottom.current=e.scrollHeight-e.scrollTop-e.clientHeight<80;}}>
   {state.messages.length===0&&<div className="group-wait"><Users size={27}/><p>هلا فيكم! افتحوا أول سالفة.</p></div>}
   {state.messages.map(message=>{const member=state.members.find(m=>m.slot===message.sender_slot);const mine=message.sender_slot===state.mySlot;return <div key={message.id} className={"message-row "+(mine?"own":"peer")} style={{"--member-color":color(message.sender_slot)} as CSSProperties}><div className="message-bubble">{!mine&&<div className="group-message-name">{label(member)} · {country(member)}</div>}<p>{message.body}</p><small style={{opacity:.72,fontSize:10}}>{new Date(message.created_at).toLocaleTimeString("ar-SA",{hour:"2-digit",minute:"2-digit"})}</small></div></div>;})}
  </div>
  {error&&<div className="group-error" role="alert">{error}</div>}
  <form className="message-composer" onSubmit={send}><input value={text} onChange={event=>setText(event.target.value)} maxLength={1000} placeholder="اكتب رسالة..." aria-label="رسالتك" autoComplete="off"/><button className="group-send" type="submit" disabled={sending||!text.trim()} aria-label="إرسال"><ArrowUp size={22}/></button></form>
 </section></main>
}
