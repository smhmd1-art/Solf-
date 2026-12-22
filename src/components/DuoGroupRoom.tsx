import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowUp, ShieldAlert, Users, X, Gamepad2, Mail, Sparkles, UserRound, ChevronLeft } from "lucide-react";
import { requireAnonymousUser, supabase } from "@/lib/duo-supabase";
import { COUNTRY_LABELS } from "@/lib/duo-upgrades";
import { gentleNotification } from "@/lib/notify";
import {SolfSheet} from "@/components/SolfSheet";
import {DuoGamesSheet} from "@/components/DuoGames";
import {DuoPostalEnvelope} from "@/components/DuoPostalEnvelope";
import {isEnvelope,envelopeText,wrapEnvelope} from "@/lib/duo-envelope";
import {GROUP_GAMES,groupGameStart,groupGameAnswer,parseGroupGame,groupGameState} from "@/lib/solf-group-games";
import {SALFA_PROMPTS,pickUnused} from "@/data/gulfData";

type Member = { slot: number; nickname: string; country: string | null; city?: string | null; active: boolean };
type GroupMessage = { id: string; sender_slot: number; body: string; created_at: string };
type Matched = { status: "matched"; capacity?: number; roomId: string; mySlot: number; members: Member[]; messages: GroupMessage[] };
type GroupState = Matched | { status: "waiting" | "ended" };
const COLORS = ["#38a8b0", "#c18cfa", "#e8a85d", "#ef7f9a", "#81a5fa", "#7fcf91"];
const color = (slot: number) => COLORS[slot - 1] ?? COLORS[0];
const label = (member?: Member) => member?.nickname?.trim() || (member ? "شخص " + member.slot : "مشارك");
const country = (member?: Member) => member?.city ? member.city+" · "+(COUNTRY_LABELS[member.country??""]||"غير محددة") : member?.country ? COUNTRY_LABELS[member.country] || "غير محددة" : "غير محددة";
type WaitingView = { title: string; description: string; waiting: boolean; error?: string; cancel: () => void; retry?: () => void };
export function DuoGroupRoom({ size, diverseCountries, nickname, ownerCity, onExit, onPresence, renderWaiting }: { size: 3 | 4 | 6; diverseCountries?: boolean; nickname: string; ownerCity?: string; onExit: () => void; onPresence: (chatting: boolean) => void; renderWaiting: (options: WaitingView) => ReactNode }) {
 const roomName = size === 6 ? "المجلس" : size === 3 ? "الثلاثية" : "الرباعية";
 const roomLabel = size === 6 ? "المجلس" : size === 3 ? "محادثة ثلاثية" : "محادثة رباعية";
 const [state,setState] = useState<GroupState>({status:"waiting"});
 const [ready,setReady] = useState(false);
 const [starting,setStarting] = useState(true);
 const [error,setError] = useState("");
 const [text,setText] = useState("");
 const [sending,setSending] = useState(false);
 const [reportOpen,setReportOpen] = useState(false);
 const [membersOpen,setMembersOpen]=useState(false);
 const [gamesOpen,setGamesOpen]=useState(false);
 const [envelope,setEnvelope]=useState(false);
 const [gameHidden,setGameHidden]=useState<string|null>(null);
 const room = useRef<string|null>(null);
 const active = useRef(false);
 const joining = useRef(false);
 const closing = useRef(false);
 const generation = useRef(0);
 const refreshing = useRef(false);
 const sendingRef = useRef(false);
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
  } catch { if(active.current&&!closing.current&&currentGeneration===generation.current)setError("تعذر الاتصال بالغرفة. نحاول الاتصال من جديد."); } finally { refreshing.current=false; }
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
   const args={p_nickname:nickname.trim().slice(0,20),p_size:size,p_city:ownerCity??null};
   const {data,error:failure}=size===6 ? await supabase.rpc("duo_group_join_v4",{...args,p_diverse:diverseCountries===true}) : await supabase.rpc("duo_group_join_v3",args);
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
 },[nickname,refresh,size,ownerCity,diverseCountries]);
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
 async function sendBody(body:string,clear=false){
  if(!room.current||!body.trim()||sendingRef.current||closing.current)return;
  sendingRef.current=true;setSending(true);setError("");
  try{
   const{error:failure}=await supabase.rpc("duo_group_send",{p_room:room.current,p_body:body});
   if(failure){setError("تعذر إرسال الرسالة. حاول مرة أخرى.");return;}
   bottom.current=true;if(clear){setText("");setEnvelope(false);}await refresh();
  }catch{if(active.current&&!closing.current)setError("تعذر إرسال الرسالة. حاول مرة أخرى.");}finally{sendingRef.current=false;setSending(false);}
 }
 async function send(event:React.FormEvent){event.preventDefault();if(text.trim())await sendBody(envelope?wrapEnvelope(text):text.trim(),true);}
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
   description: waiting ? `ابقَ هنا، ستبدأ المحادثة فور اكتمال ${size === 6 ? "ستة" : size === 3 ? "ثلاثة" : "أربعة"} أشخاص.` : "يمكنك بدء محادثة جديدة أو العودة للرئيسية.",
   error: error || undefined,
   cancel: () => void leave(),
   retry: waiting ? undefined : () => { closing.current=false;void join(); },
  });
 }

 const session=groupGameState(state.messages,size);
 const current=session&&gameHidden!==session.id?session:null;
 const myChoice=current?.answers[state.mySlot];
 const participants=current?state.members.filter(m=>m.active&&(current.game.kind!=="word"||m.slot!==current.host)):[];
 const allAnswered=Boolean(current&&participants.length>0&&participants.every(m=>current.answers[m.slot]!==undefined));
 const choices=current?participants.map(m=>current.answers[m.slot]).filter(a=>a!==undefined):[];
 const hands=new Set(choices);
 const winningHand=hands.size===2?[...hands].find(a=>hands.has((a+2)%3)):undefined;
 const visibleMessages=state.messages.filter(message=>parseGroupGame(message.body,size)?.kind!=="answer");
 return <main className="chat-main"><section className="chat-shell group-shell solf-random-group" aria-label={roomLabel}>
  <header className="group-header solf-random-head">
   <button type="button" className="group-title group-profile-button" onClick={()=>setMembersOpen(true)} aria-label="أعضاء المحادثة"><span className="solf-member-stack">{state.members.slice(0,3).map(member=><span key={member.slot} style={{"--member-color":color(member.slot)} as CSSProperties}><UserRound size={16}/></span>)}{state.members.length>3&&<span className="solf-member-more">+{state.members.length-3}</span>}</span><span className="solf-group-profile-copy"><strong>{roomLabel}</strong><small>{state.members.filter(m=>m.active).length} من {state.capacity??state.members.length} متصلين</small></span></button>
   <div className="chat-actions"><button aria-label="التبليغ والحظر" onClick={()=>setReportOpen(!reportOpen)} aria-expanded={reportOpen}><ShieldAlert size={19} color="#ef6f77"/></button><button aria-label="إنهاء المحادثة" onClick={()=>void leave()}><X size={20}/></button></div>
  </header>
  {reportOpen&&<div className="group-report-panel"><strong>اختر الشخص للتبليغ والحظر</strong><small>سيتم إنهاء مشاركتك في هذه الغرفة.</small>{state.members.filter(m=>m.slot!==state.mySlot).map(member=><button key={member.slot} onClick={()=>void report(member.slot)}>{label(member)} · {country(member)}</button>)}<button onClick={()=>setReportOpen(false)}>إلغاء</button></div>}
  <div ref={box} className="messages" aria-live="polite" onScroll={event=>{const e=event.currentTarget;bottom.current=e.scrollHeight-e.scrollTop-e.clientHeight<80;}}>
   {visibleMessages.length===0&&<div className="group-wait solf-random-empty"><Users size={27}/><p>هلا فيكم! افتحوا أول سالفة.</p><button className="secondary-button" onClick={()=>setGamesOpen(true)}><Gamepad2 size={17}/> العبوا سوا</button></div>}
   {visibleMessages.map(message=>{const member=state.members.find(m=>m.slot===message.sender_slot);const mine=message.sender_slot===state.mySlot;const event=parseGroupGame(message.body,size);const name=mine?"أنت":label(member);return <div key={message.id} className={"message-row "+(mine?"own":"peer")} style={{"--member-color":color(message.sender_slot)} as CSSProperties}>
    {isEnvelope(message.body)?<div className="postal-wrap solf-room-envelope"><small>{name} · {country(member)}</small><DuoPostalEnvelope text={envelopeText(message.body)}/></div>:event?.kind==="start"?<div className="duo-card solf-group-game-invite"><span className="game-icon"><Gamepad2 size={19}/></span><div><strong>{event.game.name}</strong><small>{name} بدأ تحديًا</small></div>{session?.id===message.id&&<button className="invite-pill" onClick={()=>setGameHidden(null)}>العب</button>}</div>:<div className="message-bubble"><div className="group-message-name">{name} <span>· {country(member)}</span></div><p>{message.body}</p><small style={{opacity:.72,fontSize:10}}>{new Date(message.created_at).toLocaleTimeString("ar-SA",{hour:"2-digit",minute:"2-digit"})}</small></div>}
   </div>;})}
  </div>
  {current&&<div className="duo-card game-stage-card solf-room-game"><div className="stage-head"><strong>{current.game.name}</strong><span className="stage-meta">{participants.filter(m=>current.answers[m.slot]!==undefined).length}/{participants.length}</span><button className="round-close" aria-label="إخفاء اللعبة" onClick={()=>setGameHidden(current.id)}><X size={15}/></button></div><strong>{current.game.kind==="word"?(current.host===state.mySlot?"اشرح الكلمة في الشات: "+current.round.prompt:"خمّن الكلمة من وصف المبادر"):current.game.kind==="truth"?"اختر صراحة أو جرأة":current.game.kind==="predict"?(current.host===state.mySlot?"اختيارك: ":"توقّع اختيار المبادر: ")+current.round.prompt:current.round.prompt}</strong>
   {!(current.game.kind==="word"&&current.host===state.mySlot)&&<div className="solf-round-options">{current.round.options.map((option,i)=>current.game.id==="who"&&!state.members.some(m=>m.slot===i+1&&m.active)?null:<button key={i} aria-pressed={myChoice===i} disabled={sending||myChoice!==undefined} onClick={()=>void sendBody(groupGameAnswer(current.id,i))}>{current.game.id==="who"?label(state.members.find(m=>m.slot===i+1)):option}</button>)}</div>}
   {current.game.kind==="truth"&&myChoice!==undefined&&<small>{myChoice===0?current.round.prompt:current.round.alt}</small>}
   {allAnswered&&current.round.correct!==null&&<small>{current.game.kind==="number"?"الرقم: ":"الإجابة: "}{current.round.options[current.round.correct]}{current.game.kind==="number"&&" · الأقرب: "+state.members.filter(m=>m.active&&current.answers[m.slot]!==undefined&&Math.abs(current.answers[m.slot]-current.round.correct!)===Math.min(...choices.map(a=>Math.abs(a-current.round.correct!)))).map(m=>label(m)).join("، ")}</small>}
   {allAnswered&&current.game.kind==="rps"&&<small>{winningHand===undefined?"تعادل!":"الفائز: "+participants.filter(m=>current.answers[m.slot]===winningHand).map(m=>label(m)).join("، ")}</small>}
   {allAnswered&&current.game.kind==="predict"&&<small>اختيار المبادر: {current.round.options[current.answers[current.host]]} · اللي خمنوا صح: {participants.filter(m=>m.slot!==current.host&&current.answers[m.slot]===current.answers[current.host]).length} من {Math.max(0,participants.length-1)}</small>}{allAnswered&&current.game.id==="compat"&&<small>تشابه الاختيارات: {Math.max(...current.round.options.map((_,i)=>choices.filter(a=>a===i).length))} من {participants.length}</small>}{allAnswered&&current.round.correct===null&&current.game.kind!=="truth"&&<div>{state.members.filter(m=>m.active&&current.answers[m.slot]!==undefined).map(m=><small key={m.slot} style={{display:"block"}}>{label(m)}: {current.game.id==="who"?label(state.members.find(peer=>peer.slot===current.answers[m.slot]+1)):current.round.options[current.answers[m.slot]]}</small>)}</div>}{current.host===state.mySlot&&<button className="stage-primary" disabled={sending} onClick={()=>void sendBody(groupGameStart(current.game.id,Math.floor(Math.random()*1000000000)))}>تحدٍ جديد</button>}</div>}
  {error&&<div className="group-error" role="alert">{error}</div>}
  <div className="composer-area solf-random-compose"><form className="message-composer" onSubmit={send}><button className="games-button" type="button" aria-label="الألعاب" onClick={()=>setGamesOpen(true)}><Gamepad2 size={20}/></button><button className={"envelope-toggle"+(envelope?" active":"")} type="button" aria-label="ظرف" aria-pressed={envelope} onClick={()=>setEnvelope(v=>!v)}><Mail size={20}/></button><button className="games-button solf-random-salfa" type="button" aria-label="افتح سالفة" onClick={()=>{const i=pickUnused("solf_group_salfa",SALFA_PROMPTS.length,1)[0];setText(SALFA_PROMPTS[i]??"وش أكثر شيء تحبه؟");}}><Sparkles size={19}/></button><input value={text} onChange={event=>setText(event.target.value)} maxLength={envelope?988:1000} placeholder={envelope?"اكتب رسالة الظرف…":"اكتب رسالة…"} aria-label="رسالتك" autoComplete="off"/><button className="send-button" type="submit" disabled={sending||!text.trim()} aria-label="إرسال"><ArrowUp size={20}/></button></form></div>
  {membersOpen&&<SolfSheet title="الأعضاء" onClose={()=>setMembersOpen(false)}>
   <div className="games-rows">{state.members.map(m=><div className="duo-card game-row" key={m.slot}><span className="game-icon" style={{color:color(m.slot)}}><UserRound size={20}/></span><span className="game-row-text"><strong>{m.slot===state.mySlot?"أنت":label(m)} · {country(m)}</strong><small>{m.active?"متصل":"غادر"}</small></span></div>)}</div>
  </SolfSheet>}
  {gamesOpen&&<DuoGamesSheet groupGames={GROUP_GAMES} disabled={sending} onClose={()=>setGamesOpen(false)} onInvite={game=>{void sendBody(groupGameStart(game.id,Math.floor(Math.random()*1000000000)));setGamesOpen(false);setGameHidden(null);}}/>}
 </section></main>
}
