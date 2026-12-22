import {SolfSheet} from "@/components/SolfSheet";
import {DuoGamesSheet} from "@/components/SolfGames";
import {SolfPushToggle} from "@/components/SolfPushToggle";
import {useEffect,useMemo,useRef,useState} from "react";
import {ArrowRight,ArrowLeft,ArrowUp,Users,LockKeyhole,Copy,Mail,Gamepad2,Star,Pin,X,Plus,Link2,Settings2,Clock,ChevronLeft,MessageCircle,Trophy,UserRound,Check,Share2,Search} from "lucide-react";
import {DuoPostalEnvelope} from "@/components/SolfPostalEnvelope";
import type {GameInfo} from "@/lib/solf-games";
import {ROOM_GAMES,parseRoomGame,roomGameState,roomGameStart,roomGameAnswer,roomGameStop,nextRoomGameSeed,roomGameSeconds} from "@/lib/solf-room-games";
import {roomRpc,inviteCode,inviteLink,inviteText,savedRoomIds,validStars,roomError,type RoomSummary,type RoomSnapshot,type RoomKind} from "@/lib/solf-rooms";
type Tab="public"|"mine"|"friends";
const games=ROOM_GAMES;
function read(key:string){try{return localStorage.getItem(key)||"";}catch{return "";}}
function write(key:string,value:string){try{localStorage.setItem(key,value);}catch{/* unavailable storage */}}
export function SolfStarLink(){
 const [stars,setStars]=useState<number|null>(null);
 useEffect(()=>{if(import.meta.env.MODE==="test")return;const c=new AbortController();fetch("https://api.github.com/repos/smhmd1-art/Solf-",{signal:c.signal}).then(r=>r.ok?r.json():null).then(d=>setStars(validStars(d?.stargazers_count))).catch(()=>{});return()=>c.abort();},[]);
 return <a className="solf-star-link" href="https://github.com/smhmd1-art/Solf-" target="_blank" rel="noopener noreferrer">مفتوح المصدر • ادعمنا بنجمة <Star size={14}/>{stars!==null&&<span>{stars}</span>}</a>;
}
export function SolfRooms({onExit,initialInvite=""}:{onExit:()=>void;initialInvite?:string}){
 const [listStatus,setListStatus]=useState<"loading"|"ready"|"error">("loading");
 const [roomQuery,setRoomQuery]=useState("");
 const [tab,setTab]=useState<Tab>(initialInvite?"friends":"public");
 const [sheet,setSheet]=useState<"join"|"create"|"members"|"invite"|"settings"|"games"|"envelope"|null>(initialInvite?"join":null);
 const [rooms,setRooms]=useState<RoomSummary[]>([]);
 const [roomId,setRoomId]=useState("");
 const [snapshot,setSnapshot]=useState<RoomSnapshot|null>(null);
 const [nick,setNick]=useState(()=>read("solf-room-nickname"));
 const [title,setTitle]=useState("");
 const [code,setCode]=useState(initialInvite);
 const [invite,setInvite]=useState("");
 const [selected,setSelected]=useState<RoomSummary|null>(null);
 const [body,setBody]=useState("");
 const [envelope,setEnvelope]=useState(false);
 const [recipient,setRecipient]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [postalNotice,setPostalNotice]=useState(false);
 const postalTimer=useRef<number|null>(null);
 useEffect(()=>()=>{if(postalTimer.current!==null)window.clearTimeout(postalTimer.current);},[]);
 function sealedNotice(){setPostalNotice(true);if(postalTimer.current!==null)window.clearTimeout(postalTimer.current);postalTimer.current=window.setTimeout(()=>{setPostalNotice(false);postalTimer.current=null;},4200);}
 const [hidden,setHidden]=useState<string[]>([]);
 const [now,setNow]=useState(()=>Date.now());
 const [collapsedGame,setCollapsedGame]=useState<string|null>(null);
 const bottom=useRef<HTMLDivElement>(null);
 const nearBottom=useRef(true);
 const scrolling=useRef<HTMLDivElement>(null);
 const firstScroll=useRef(true);
 const inFlight=useRef(false);
 const revision=useRef(0);
 function applySnapshot(next:RoomSnapshot){setSnapshot(next);setNow(Date.now());}
 async function refreshList(){setListStatus("loading");try{const list=await roomRpc<RoomSummary[]>("list");setRooms(list);write("solf-my-rooms",JSON.stringify(savedRoomIds(list)));setListStatus("ready");}catch(e){setListStatus("error");throw e;}}
 useEffect(()=>{void refreshList().catch(e=>setNotice(roomError(e)));},[]);
 useEffect(()=>{
  if(!roomId)return;
  let active=true,running=false;
  async function poll(){if(running||inFlight.current||document.visibilityState==="hidden")return;running=true;const version=revision.current;try{const next=await roomRpc<RoomSnapshot>("snapshot",{room:roomId});if(active&&version===revision.current){applySnapshot(next);}}catch(e){if(active&&version===revision.current){setNotice(roomError(e));if(e instanceof Error&&e.message.includes("ROOM_ACCESS_DENIED")){setRoomId("");setSnapshot(null);void refreshList().catch(()=>{});}}}finally{running=false;}}
  void poll();const timer=window.setInterval(poll,2000);document.addEventListener("visibilitychange",poll);
  return()=>{active=false;clearInterval(timer);document.removeEventListener("visibilitychange",poll);};
 },[roomId]);
 useEffect(()=>{if(!snapshot)return;const el=scrolling.current;if(el&&(firstScroll.current||nearBottom.current)){el.scrollTop=el.scrollHeight;firstScroll.current=false;}},[snapshot?.messages.at(-1)?.id]);
 async function run(task:()=>Promise<void>){if(inFlight.current)return;inFlight.current=true;revision.current++;setBusy(true);setNotice("");try{await task();}catch(e){setNotice(roomError(e));}finally{inFlight.current=false;setBusy(false);}}
 function open(id:string,inviteValue=""){revision.current++;setCollapsedGame(null);setBody("");firstScroll.current=true;nearBottom.current=true;setSnapshot(null);setRoomId(id);setInvite(inviteValue||read("solf-room-code:"+id));setHidden([]);setRecipient(null);setEnvelope(false);setSelected(null);setSheet(null);}
 function leave(){revision.current++;setBody("");setEnvelope(false);setRecipient(null);setPostalNotice(false);setRoomId("");setSnapshot(null);setInvite("");setNotice("");setSheet(null);void refreshList().catch(e=>setNotice(roomError(e)));}
 async function create(kind:RoomKind){
  const name=nick.trim();if(!name)return setNotice("اكتب اسمك المستعار أول.");
  await run(async()=>{const r=await roomRpc<{id:string;code:string}>("create",{kind,nickname:name,title:title.trim()|| (kind==="friends"?"غرفة الأصحاب":"قروبي")});write("solf-room-nickname",name);write("solf-room-code:"+r.id,r.code);open(r.id,r.code);await refreshList();});
 }
 async function join(){const name=nick.trim();if(!name)return setNotice("اكتب اسمك المستعار أول.");const valid=inviteCode(code);if(!selected&&!valid)return setNotice("اكتب كود الدعوة أو رابطها.");
 await run(async()=>{const r=await roomRpc<{id:string}>("join",{nickname:name,...(selected?{room:selected.id}:{code:valid})});write("solf-room-nickname",name);open(r.id);setCode("");await refreshList();});}
 async function act(action:string,data:Record<string,unknown>={}){await run(async()=>{await roomRpc(action,{room:roomId,...data});if(action==="report")setNotice("تم تسجيل البلاغ.");applySnapshot(await roomRpc<RoomSnapshot>("snapshot",{room:roomId}));});}
 async function send(){if(!body.trim())return;const content=body;await run(async()=>{await roomRpc("send",{room:roomId,body:content,kind:envelope?"envelope":"text",recipient:envelope?recipient:null});setBody(current=>current===content?"":current);setEnvelope(false);setRecipient(null);applySnapshot(await roomRpc<RoomSnapshot>("snapshot",{room:roomId}));});}
 const link=invite&&typeof window!=="undefined"?inviteLink(window.location.origin,invite):"";
 const current=useMemo(()=>snapshot?roomGameState(snapshot):null,[snapshot]);
 const game=current?.game;
 const round=current?.round;
 const remaining=current?Math.max(0,Math.ceil((current.deadline-now)/1000)):0;
 const ended=!!current&&remaining===0;
 const answer=snapshot?current?.answers.get(snapshot.me):undefined;
 const gameExpanded=!!current&&collapsedGame!==current.id;
 useEffect(()=>{if(!current||ended)return;const tick=()=>setNow(Date.now());tick();const id=window.setInterval(tick,250);document.addEventListener("visibilitychange",tick);return()=>{clearInterval(id);document.removeEventListener("visibilitychange",tick);};},[current?.id,ended]);
 useEffect(()=>{const el=scrolling.current;if(!el||typeof ResizeObserver==="undefined")return;const observer=new ResizeObserver(()=>{if(nearBottom.current)el.scrollTop=el.scrollHeight;});observer.observe(el);return()=>observer.disconnect();},[roomId,!!snapshot]);
 const chatMessages=snapshot?.messages.filter(m=>!hidden.includes(m.member)&&!parseRoomGame(m))??[];
 async function gameEvent(body:string){
  await run(async()=>{await roomRpc("send",{room:roomId,body,kind:"text"});applySnapshot(await roomRpc<RoomSnapshot>("snapshot",{room:roomId}));});
 }
 function startGame(g:GameInfo){if(current&&Date.now()<current.deadline)return;setCollapsedGame(null);void gameEvent(roomGameStart(g.id,nextRoomGameSeed(g,current)));}
 function submitAnswer(choice:number){if(!current||answer!==undefined||Date.now()>=current.deadline)return;void gameEvent(roomGameAnswer(current.id,choice));}
 function stopGame(){if(current)void gameEvent(roomGameStop(current.id));}

 const pinned=snapshot?.messages.find(m=>m.id===snapshot.pinned);
 const canChooseGame=!!snapshot&&(snapshot.owner||snapshot.kind==="public");

 const show=(name:NonNullable<typeof sheet>)=>{setNotice("");setSheet(name);};
 const sheetTitle=sheet==="join"?(selected?"انضم إلى "+selected.title:"دخول بالدعوة"):sheet==="create"?(tab==="friends"?"غرفة أصحاب جديدة":"قروب جديد"):sheet==="members"?"الأعضاء":sheet==="invite"?"دعوة الأصحاب":sheet==="settings"?"إعدادات القروب":sheet==="envelope"?"إرسال ظرف":"الألعاب";
 const retentionLabel=snapshot?.retentionDays===1?"24 ساعة":snapshot?.retentionDays===7?"7 أيام":snapshot?.retentionDays===30?"30 يوم":"آخر 100 رسالة";
 const visibleRooms=rooms.filter(r=>(tab==="public"?r.kind==="public":tab==="friends"?r.kind==="friends"&&r.joined:r.joined)&&r.title.toLocaleLowerCase("ar").includes(roomQuery.trim().toLocaleLowerCase("ar")));
 return <section className={"solf-rooms chat-shell group-shell"+(!roomId?" solf-room-directory":"")}>
 <header className="group-header solf-rooms-head">
   <button type="button" className="solf-rooms-back" onClick={roomId?leave:onExit} disabled={busy} aria-label={roomId?"الرجوع إلى القروبات":"الرجوع للرئيسية"}><ArrowRight size={19}/>{!roomId&&<span>الرئيسية</span>}</button>
   <div className="group-title"><strong>{snapshot?.title||"القروبات"}</strong>{snapshot?<small>{snapshot.members.length} عضو • {snapshot.kind==="public"?"قروب عام":"غرفة خاصة"}</small>:<small>سولف مع أصحابك</small>}</div>
   {snapshot&&<><button type="button" onClick={()=>show("members")} aria-label="الأعضاء"><Users size={19}/></button>{snapshot.owner&&<button type="button" onClick={()=>show("settings")} aria-label="إعدادات القروب"><Settings2 size={19}/></button>}</>}
 </header>
 {!sheet&&notice&&<p className="solf-room-notice" role="status">{notice}</p>}
 {!roomId?<div className="solf-room-lobby">
   <nav className="games-filters solf-room-tabs" data-tab={tab} role="tablist" aria-label="أقسام القروبات">{([["public","العامة"],["mine","قروباتي"],["friends","الأصحاب"]] as const).map(([id,label])=><button type="button" role="tab" key={id} aria-selected={tab===id} onClick={()=>{setTab(id);setRoomQuery("");setSelected(null);setNotice("");}}>{label}</button>)}</nav>
   <SolfPushToggle/>
   <label className="solf-game-search"><span aria-hidden="true"><Search size={18}/></span><input type="search" value={roomQuery} onChange={e=>setRoomQuery(e.target.value)} aria-label="ابحث عن قروب" placeholder="ابحث عن قروب"/><button type="button" aria-label="مسح البحث" hidden={!roomQuery} onClick={()=>setRoomQuery("")}><X size={16}/></button></label>
   <div className="solf-room-tab-content" key={tab} role="tabpanel">
   {tab!=="public"&&<button type="button" className="games-lucky" onClick={()=>show("create")}><span className="game-icon"><Plus size={23}/></span><span className="game-row-text"><strong>{tab==="friends"?"غرفة أصحاب جديدة":"أنشئ قروبك"}</strong><small>{tab==="friends"?"اجمع أصحابك في غرفة خاصة":"قروب خاص بدعوة"}</small></span><ChevronLeft size={18}/></button>}
   {tab!=="public"&&<button className="duo-card game-row" type="button" onClick={()=>{setSelected(null);show("join");}}><span className="game-icon"><Link2 size={20}/></span><span className="game-row-text"><strong>دخول بالدعوة</strong><small>رابط أو كود القروب</small></span><ChevronLeft size={18}/></button>}
   {listStatus==="loading"&&<p className="solf-room-empty" role="status">جارٍ تحميل القروبات…</p>}
   {listStatus==="error"&&<button type="button" className="secondary-button" onClick={()=>void refreshList().catch(e=>setNotice(roomError(e)))}>إعادة المحاولة</button>}
   <div className="games-grid solf-room-list">{visibleRooms.map(r=>{const Icon=r.kind==="friends"?Users:r.kind==="private"?LockKeyhole:r.title.includes("رياضة")?Trophy:r.title.includes("ألعاب")?Gamepad2:MessageCircle;return <button type="button" className="duo-card game-tile" key={r.id} onClick={()=>{if(r.joined)open(r.id);else{setSelected(r);show("join");}}}><span className="game-tile-top"><span className="game-icon"><Icon size={23} strokeWidth={1.8}/></span><ChevronLeft size={17}/></span><strong>{r.title}</strong><small>{r.joined?"دخول المحادثة":r.kind==="public"?"قروب عام":"قروب خاص"}</small></button>;})}</div>
   {listStatus==="ready"&&visibleRooms.length===0&&<div className="solf-room-empty"><Users size={28}/><p>{roomQuery.trim()?"ما لقينا قروب بهذا الاسم":tab==="public"?"ما فيه قروبات عامة حاليًا":tab==="friends"?"غرف أصحابك تظهر هنا":"قروباتك تظهر هنا بعد الانضمام"}</p></div>}
   </div>
 </div>:!snapshot?<div className="group-wait"><Users size={26}/><p>جارٍ فتح الغرفة…</p></div>:<>
 {pinned&&<div className="duo-card solf-pinned"><Pin size={16}/> <button onClick={()=>(()=>{const box=scrolling.current;const msg=document.getElementById("solf-msg-"+pinned.id);if(box&&msg)box.scrollTop+=msg.getBoundingClientRect().top-box.getBoundingClientRect().top-20;})()}>ظرف مثبت</button>{snapshot.owner&&<button className="round-close" aria-label="إلغاء تثبيت الظرف" disabled={busy} onClick={()=>void act("pin",{message:null})}><X size={14}/></button>}</div>}
 <div className="messages solf-room-messages" ref={scrolling} onScroll={e=>{const el=e.currentTarget;nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<180;}} aria-label="رسائل القروب">{chatMessages.length===0&&<div className="group-wait"><MessageCircle size={28}/><p>هلا فيكم! افتحوا أول سالفة.</p></div>}{chatMessages.map(m=><div id={"solf-msg-"+m.id} key={m.id} className={"message-row "+(m.member===snapshot.me?"own":"peer")}>{m.kind==="envelope"?<div className="postal-wrap solf-room-envelope"><small>{m.nickname}</small><DuoPostalEnvelope text={m.body} locked={!!m.privateEnvelope&&m.member===snapshot.me} sealed={!!m.privateEnvelope&&!m.canOpen&&m.member!==snapshot.me} onBlocked={sealedNotice} loadText={()=>roomRpc<{body:string}>("open_envelope",{room:roomId,message:m.id}).then(r=>r.body)} onError={()=>setNotice("ما قدرنا نفتح الظرف. حاول مرة ثانية.")}/>{snapshot.owner&&!m.privateEnvelope&&<button className="solf-pin-action" disabled={busy} onClick={()=>void act("pin",{message:m.id})}><Pin size={13}/> تثبيت الظرف</button>}</div>:<div className="message-bubble"><div className="group-message-name">{m.nickname}</div><p>{m.body}</p><small className="solf-message-time">{new Date(m.createdAt).toLocaleTimeString("ar-SA",{hour:"2-digit",minute:"2-digit"})}</small></div>}</div>)}<div ref={bottom}/></div>
 {current&&round&&game&&<div className={"duo-card game-stage-card solf-room-game solf-timed-game"+(!gameExpanded?" is-collapsed":"")} key={current.id}>
   <div className="stage-head"><span className="game-icon"><Gamepad2 size={17}/></span><strong>{game.name}</strong><span className="solf-game-clock" aria-label="الوقت المتبقي"><Clock size={14}/>{ended?"انتهى":remaining+" ث"}</span><button className="round-close" aria-label={gameExpanded?"تصغير اللعبة":"فتح اللعبة"} onClick={()=>{setCollapsedGame(gameExpanded?current.id:null);}}>{gameExpanded?<X size={15}/>:<Gamepad2 size={15}/>}</button></div>
   {gameExpanded&&<><div className="solf-round-timer" role="progressbar" aria-label="الوقت المتبقي" aria-valuemin={0} aria-valuemax={roomGameSeconds(game)} aria-valuenow={remaining}><span style={{width:(remaining/roomGameSeconds(game)*100)+"%"}}/></div>
   <strong className="solf-round-prompt">{round.prompt}</strong><div className="solf-round-options">{round.options.map((o,i)=><button key={i} disabled={ended||answer!==undefined||busy} aria-pressed={answer===i} data-result={ended?(round.correct===i?"correct":answer===i&&round.correct!==null?"wrong":undefined):undefined} onClick={()=>submitAnswer(i)}>{o}</button>)}</div>
   {!ended?<small className="solf-round-status" role="status">{answer!==undefined?"تم تسجيل اختيارك • ننتظر نهاية الوقت":"اختر إجابتك قبل نهاية الوقت"} · {current.answers.size} جاوبوا</small>:<div className="solf-round-results" role="status">{round.correct!==null&&<strong>{game.kind==="number"?"الرقم: ":"الإجابة الصحيحة: "}{round.options[round.correct]}</strong>}{round.correct!==null&&answer!==undefined&&<small>{game.kind==="number"?"فرقك عن الرقم: "+Math.abs(answer-round.correct):answer===round.correct?"كفو! إجابتك صحيحة":"حظ أوفر بالجولة الجاية"}</small>}{game.kind==="rps"&&(()=>{const hands=[...new Set(current.answers.values())];const winner=hands.length===2?hands.find(h=>hands.includes((h+2)%3)):undefined;return <small>{winner===undefined?"تعادل": "الفائز: "+snapshot.members.filter(m=>current.answers.get(m.id)===winner).map(m=>m.nickname).join("، ")}</small>;})()}{game.kind==="number"&&current.answers.size>0&&<small>الأقرب: {snapshot.members.filter(m=>{const c=current.answers.get(m.id);return c!==undefined&&Math.abs(c-round.correct!)===Math.min(...[...current.answers.values()].map(v=>Math.abs(v-round.correct!)));}).map(m=>m.nickname).join("، ")}</small>}{snapshot.members.filter(m=>current.answers.has(m.id)).map(m=><small key={m.id}>{m.nickname} · {round.options[current.answers.get(m.id)!]}</small>)}{!current.answers.size&&<small>ما أحد جاوب هالجولة</small>}</div>}
   {!ended&&canChooseGame&&<button className="solf-stop-game" disabled={busy} onClick={stopGame}>إيقاف التحدي</button>}{ended&&canChooseGame&&<div className="solf-game-actions"><button className="stage-primary" disabled={busy} onClick={()=>startGame(game)}>تحدٍ جديد</button><button className="secondary-button" disabled={busy} onClick={stopGame}>إنهاء</button></div>}</>}
 </div>}
 {postalNotice&&<div className="solf-postal-toast" role="status"><LockKeyhole size={18}/><span>ذابحتك اللقافة؟ هذا ظرف خاص 🤫</span><button type="button" aria-label="إغلاق التنبيه" onClick={()=>setPostalNotice(false)}><X size={16}/></button></div>}
 <div className="solf-room-compose"><form className="message-composer" onSubmit={e=>{e.preventDefault();void send();}}>{canChooseGame&&<button className="games-button" type="button" aria-label="الألعاب" onClick={()=>show("games")}><Gamepad2 size={20}/></button>}<button className={"envelope-toggle"+(envelope?" active":"")} type="button" aria-label="ظرف" aria-pressed={envelope} onClick={()=>{if(envelope){setEnvelope(false);setRecipient(null);}else show("envelope");}}><Mail size={20}/></button><input value={body} onChange={e=>setBody(e.target.value)} maxLength={1000} aria-label="رسالتك" placeholder={envelope?(recipient?"ظرف خاص…":"اكتب رسالة الظرف…"):"اكتب رسالة…"} autoComplete="off"/><button className="send-button" type="submit" disabled={busy||!body.trim()} aria-label="إرسال"><ArrowUp size={20}/></button></form></div>
 </>}
 {sheet==="games"&&snapshot&&canChooseGame&&<DuoGamesSheet groupGames={games} hideUnavailable disabled={busy||!!current&&!ended} onClose={()=>setSheet(null)} onInvite={g=>{startGame(g);setSheet(null);}} onStop={current?()=>{stopGame();setSheet(null);}:undefined}/>}
 {sheet&&sheet!=="games"&&<SolfSheet title={sheetTitle} className="solf-room-sheet" onClose={()=>setSheet(null)}>
  {notice&&<p className="solf-room-notice" role="status">{notice}</p>}
  {(sheet==="create"||sheet==="join")&&<form className="solf-room-fields" onSubmit={e=>{e.preventDefault();void(sheet==="create"?create(tab==="friends"?"friends":"private"):join());}}>
   <label>اسمك المستعار<input value={nick} onChange={e=>setNick(e.target.value)} maxLength={24} placeholder="وش نناديك؟" autoComplete="off"/></label>
   {sheet==="create"&&<label>اسم الغرفة (اختياري)<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={60} placeholder={tab==="friends"?"غرفة الأصحاب":"قروبي"}/></label>}
   {sheet==="join"&&!selected&&<label>رابط أو كود الدعوة<input value={code} onChange={e=>setCode(e.target.value)} placeholder="الصق الرابط هنا" dir="ltr" autoComplete="off"/></label>}
   <button className="start-button" disabled={busy||!nick.trim()} type="submit">{sheet==="create"?"أنشئ الغرفة":"انضم للقروب"}<ArrowLeft size={18}/></button>
  </form>}
  {snapshot&&sheet==="members"&&<div className="games-rows">{snapshot.members.map(m=><div className="duo-card game-row solf-member" key={m.id}><span className="game-icon"><UserRound size={20}/></span><span className="game-row-text"><strong>{m.nickname}</strong><small>{m.owner?"المنشئ":m.id===snapshot.me?"أنت":"عضو"}</small></span>{m.id!==snapshot.me&&<div className="solf-member-actions"><button onClick={()=>setHidden(prev=>prev.includes(m.id)?prev.filter(x=>x!==m.id):[...prev,m.id])}>{hidden.includes(m.id)?"إظهار":"إخفاء"}</button><button disabled={busy} onClick={()=>{if(confirm("إرسال بلاغ عن هذا العضو؟"))void act("report",{member:m.id});}}>بلاغ</button>{snapshot.owner&&<button disabled={busy} onClick={()=>{if(confirm("طرد هذا العضو؟"))void act("kick",{member:m.id});}}>طرد</button>}</div>}</div>)}</div>}
  {snapshot&&sheet==="envelope"&&<div className="games-rows"><button className="duo-card game-row" onClick={()=>{setRecipient(null);setEnvelope(true);setSheet(null);}}><span className="game-icon"><Users size={20}/></span><span className="game-row-text"><strong>للجميع</strong><small>ظرف يفتحه كل أعضاء القروب</small></span><ChevronLeft size={18}/></button>{snapshot.members.filter(m=>m.id!==snapshot.me).map(m=><button key={m.id} className="duo-card game-row" onClick={()=>{setRecipient(m.id);setEnvelope(true);setSheet(null);}}><span className="game-icon"><LockKeyhole size={20}/></span><span className="game-row-text"><strong>{m.nickname}</strong><small>ظرف خاص لهذا الشخص</small></span><ChevronLeft size={18}/></button>)}</div>}
  {snapshot?.owner&&sheet==="settings"&&<div className="games-rows">
   {snapshot.kind!=="public"&&<button className="duo-card game-row" onClick={()=>show("invite")}><span className="game-icon"><Link2 size={19}/></span><span className="game-row-text"><strong>دعوة الأصحاب</strong><small>الرابط وكود الدخول</small></span><ChevronLeft size={18}/></button>}
   <button className="duo-card game-row" onClick={()=>show("games")}><span className="game-icon"><Gamepad2 size={19}/></span><span className="game-row-text"><strong>الألعاب</strong><small>{game?.name||"اختيار لعبة للجميع"}</small></span><ChevronLeft size={18}/></button>
   <h3 className="games-group-title"><Clock size={16}/> مدة حذف الرسائل</h3>
   <small>الحفظ الحالي: {retentionLabel}</small>
   <div className="games-rows">{([["","آخر 100 رسالة فقط"],["1","24 ساعة"],["7","7 أيام"],["30","30 يوم"]] as const).map(([days,label])=><button type="button" className="duo-card game-row" key={days} disabled={busy} onClick={()=>{if(confirm("تغيير مدة الحفظ؟ قد تحذف الرسائل الأقدم نهائياً."))void act("retention",{days:days?Number(days):null});}}><span className="game-row-text"><strong>{label}</strong></span>{String(snapshot.retentionDays??"")===days&&<Check size={18} color="var(--glow)"/>}</button>)}</div>
  </div>}
  {snapshot?.owner&&sheet==="invite"&&<div className="solf-room-fields">
   {link?<><label>رابط الدعوة<input value={link} readOnly dir="ltr" aria-label="رابط الدعوة"/></label><button className="start-button" onClick={()=>void run(async()=>{await navigator.clipboard.writeText(inviteText(snapshot.title,link));setNotice("تم نسخ الدعوة.");})}><Copy size={18}/>نسخ الدعوة</button><a className="duo-card game-row" href={"https://wa.me/?text="+encodeURIComponent(inviteText(snapshot.title,link))} target="_blank" rel="noopener noreferrer"><span className="game-icon"><Share2 size={19}/></span><strong>مشاركة واتساب</strong></a></>:<p>أنشئ كوداً جديداً لاستعادة رابط الدعوة.</p>}
   <button className="secondary-button" disabled={busy} onClick={()=>{if(confirm("تجديد الرابط وإلغاء الرابط القديم؟"))void run(async()=>{const r=await roomRpc<{code:string}>("rotate",{room:roomId});setInvite(r.code);write("solf-room-code:"+roomId,r.code);});}}>تجديد الرابط</button>
  </div>}
 </SolfSheet>}
 </section>;
}
