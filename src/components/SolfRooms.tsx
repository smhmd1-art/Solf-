import {useEffect,useRef,useState} from "react";
import {ArrowRight,Users,LockKeyhole,Globe,Copy,Mail,Send,Gamepad2,Star,Pin} from "lucide-react";
import {DuoPostalEnvelope} from "@/components/DuoPostalEnvelope";
import {GAMES,buildRounds} from "@/lib/duo-games";
import {roomRpc,inviteCode,inviteLink,inviteText,savedRoomIds,validStars,roomError,type RoomSummary,type RoomSnapshot,type RoomKind} from "@/lib/solf-rooms";
type Tab="public"|"mine"|"friends";
const games=GAMES.filter(g=>["cities","dialects","emoji","proverbs","riddles","flags","who","thisthat"].includes(g.id));
function read(key:string){try{return localStorage.getItem(key)||"";}catch{return "";}}
function write(key:string,value:string){try{localStorage.setItem(key,value);}catch{/* unavailable storage */}}
export function SolfStarLink(){
 const [stars,setStars]=useState<number|null>(null);
 useEffect(()=>{if(import.meta.env.MODE==="test")return;const c=new AbortController();fetch("https://api.github.com/repos/smhmd1-art/Solf-",{signal:c.signal}).then(r=>r.ok?r.json():null).then(d=>setStars(validStars(d?.stargazers_count))).catch(()=>{});return()=>c.abort();},[]);
 return <a className="solf-star-link" href="https://github.com/smhmd1-art/Solf-" target="_blank" rel="noopener noreferrer">مفتوح المصدر • ادعمنا بنجمة <Star size={14}/>{stars!==null&&<span>{stars}</span>}</a>;
}
export function SolfRooms({onExit,initialInvite=""}:{onExit:()=>void;initialInvite?:string}){
 const [tab,setTab]=useState<Tab>(initialInvite?"friends":"public");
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
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [hidden,setHidden]=useState<string[]>([]);
 const [answer,setAnswer]=useState<number|null>(null);
 const bottom=useRef<HTMLDivElement>(null);
 const scrolling=useRef<HTMLDivElement>(null);
 const firstScroll=useRef(true);
 const lastSeed=useRef<number|null>(null);
 const inFlight=useRef(false);
 async function refreshList(){const list=await roomRpc<RoomSummary[]>("list");setRooms(list);write("solf-my-rooms",JSON.stringify(savedRoomIds(list)));}
 useEffect(()=>{void refreshList().catch(e=>setNotice(roomError(e)));},[]);
 useEffect(()=>{
  if(!roomId)return;
  let active=true,running=false;
  async function poll(){if(running||document.visibilityState==="hidden")return;running=true;try{const next=await roomRpc<RoomSnapshot>("snapshot",{room:roomId});if(active){setSnapshot(next);if(lastSeed.current!==next.seed){lastSeed.current=next.seed;setAnswer(null);}}}catch(e){if(active){setNotice(roomError(e));if(e instanceof Error&&e.message.includes("ROOM_ACCESS_DENIED")){setRoomId("");setSnapshot(null);void refreshList().catch(()=>{});}}}finally{running=false;}}
  void poll();const timer=window.setInterval(poll,3000);document.addEventListener("visibilitychange",poll);
  return()=>{active=false;clearInterval(timer);document.removeEventListener("visibilitychange",poll);};
 },[roomId]);
 useEffect(()=>{if(!snapshot)return;const el=scrolling.current;if(firstScroll.current||el&&el.scrollHeight-el.scrollTop-el.clientHeight<180){bottom.current?.scrollIntoView({block:"end"});firstScroll.current=false;}},[snapshot?.messages.at(-1)?.id]);
 async function run(task:()=>Promise<void>){if(inFlight.current)return;inFlight.current=true;setBusy(true);setNotice("");try{await task();}catch(e){setNotice(roomError(e));}finally{inFlight.current=false;setBusy(false);}}
 function open(id:string,inviteValue=""){firstScroll.current=true;setSnapshot(null);setRoomId(id);setInvite(inviteValue||read("solf-room-code:"+id));setHidden([]);setAnswer(null);setSelected(null);}
 function leave(){setRoomId("");setSnapshot(null);setInvite("");setNotice("");void refreshList().catch(e=>setNotice(roomError(e)));}
 async function create(kind:RoomKind){
  const name=nick.trim();if(!name)return setNotice("اكتب اسمك المستعار أول.");
  await run(async()=>{const r=await roomRpc<{id:string;code:string}>("create",{kind,nickname:name,title:title.trim()|| (kind==="friends"?"غرفة الأصحاب":"قروبي")});write("solf-room-nickname",name);write("solf-room-code:"+r.id,r.code);open(r.id,r.code);await refreshList();});
 }
 async function join(){const name=nick.trim();if(!name)return setNotice("اكتب اسمك المستعار أول.");const valid=inviteCode(code);if(!selected&&!valid)return setNotice("اكتب كود الدعوة أو رابطها.");
 await run(async()=>{const r=await roomRpc<{id:string}>("join",{nickname:name,...(selected?{room:selected.id}:{code:valid})});write("solf-room-nickname",name);open(r.id);setCode("");await refreshList();});}
 async function act(action:string,data:Record<string,unknown>={}){await run(async()=>{await roomRpc(action,{room:roomId,...data});if(action==="report")setNotice("تم تسجيل البلاغ.");setSnapshot(await roomRpc<RoomSnapshot>("snapshot",{room:roomId}));});}
 async function send(){if(!body.trim())return;const content=body;await run(async()=>{await roomRpc("send",{room:roomId,body:content,kind:envelope?"envelope":"text"});setBody("");setEnvelope(false);setSnapshot(await roomRpc<RoomSnapshot>("snapshot",{room:roomId}));});}
 const link=invite&&typeof window!=="undefined"?inviteLink(window.location.origin,invite):"";
 const game=games.find(g=>g.id===snapshot?.game);
 const round=game&&snapshot?.seed!=null?buildRounds(game,"v3."+String(snapshot.seed%Math.max(1,game.pool))+"."+String(snapshot.seed))[0]:null;
 const pinned=snapshot?.messages.find(m=>m.id===snapshot.pinned);
 return <section className="solf-rooms">
 <header className="solf-rooms-head"><button type="button" onClick={roomId?leave:onExit} aria-label="رجوع من القروبات"><ArrowRight size={20}/></button><div><h1>{snapshot?.title||"قروبات سولف"}</h1>{snapshot&&<small>{snapshot.members.length} عضو • {snapshot.kind==="public"?"قروب عام":"غرفة خاصة"}</small>}</div></header>
 {notice&&<p className="solf-room-notice" role="status">{notice}</p>}
 {!roomId?<div className="solf-room-lobby"><nav className="solf-room-tabs" aria-label="أقسام القروبات">{([["public","العامة"],["mine","قروباتي"],["friends","الأصحاب"]] as const).map(([id,label])=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>{setTab(id);setSelected(null);setNotice("");}}>{label}</button>)}</nav>
 <label>اسمك المستعار<input value={nick} onChange={e=>setNick(e.target.value)} maxLength={24} placeholder="وش نناديك؟" /></label>
 {tab==="public"||tab==="mine"?<div className="solf-room-list">{rooms.filter(r=>tab==="public"?r.kind==="public":r.joined).map(r=><button className="solf-room-tile" key={r.id} onClick={()=>{if(r.joined)open(r.id);else setSelected(r);}}>{r.kind==="public"?<Globe size={21}/>:<LockKeyhole size={21}/>}<span>{r.title}<small>{r.joined?"دخول":"انضم للقروب"}</small></span><ArrowRight size={16}/></button>)}{tab==="mine"&&!rooms.some(r=>r.joined)&&<p>قروباتك تظهر هنا بعد الانضمام.</p>}</div>:null}
 {selected&&<button className="start-button" disabled={busy} onClick={()=>void join()}>انضم إلى {selected.title}</button>}
 {tab!=="public"&&<><label>اسم الغرفة (اختياري)<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={60} placeholder={tab==="friends"?"غرفة الأصحاب":"قروبي"} /></label><button className="start-button" disabled={busy} onClick={()=>void create(tab==="friends"?"friends":"private")}><Users size={18}/>{tab==="friends"?"أنشئ غرفة أصحاب":"أنشئ قروب خاص"}</button><label>عندك دعوة؟<input value={code} onChange={e=>setCode(e.target.value)} placeholder="الكود أو رابط الدعوة" dir="ltr"/></label><button className="secondary-button" disabled={busy} onClick={()=>void join()}>دخول بالدعوة</button></>}
 </div>:!snapshot?<p className="solf-room-notice">جارٍ فتح الغرفة…</p>:<>
 <div className="solf-room-tools">
 {snapshot.owner&&snapshot.kind!=="public"&&<details><summary>دعوة الأصحاب</summary>{link?<><input value={link} readOnly dir="ltr" aria-label="رابط الدعوة"/><button onClick={()=>void run(async()=>{await navigator.clipboard.writeText(inviteText(snapshot.title,link));setNotice("تم نسخ الدعوة.");})}><Copy size={16}/>نسخ الدعوة</button><a href={"https://wa.me/?text="+encodeURIComponent(inviteText(snapshot.title,link))} target="_blank" rel="noopener noreferrer">مشاركة واتساب</a></>:<p>أنشئ كوداً جديداً لاستعادة رابط الدعوة.</p>}<button disabled={busy} onClick={()=>void run(async()=>{const r=await roomRpc<{code:string}>("rotate",{room:roomId});setInvite(r.code);write("solf-room-code:"+roomId,r.code);})}>تجديد الرابط (يلغي القديم)</button></details>}
 <details><summary>الأعضاء ({snapshot.members.length})</summary>{snapshot.members.map(m=><div className="solf-member" key={m.id}><span>{m.nickname}{m.owner?" • المنشئ":""}{m.id===snapshot.me?" • أنت":""}</span>{m.id!==snapshot.me&&<><button onClick={()=>setHidden(prev=>prev.includes(m.id)?prev.filter(x=>x!==m.id):[...prev,m.id])}>{hidden.includes(m.id)?"إظهار":"إخفاء"}</button><button disabled={busy} onClick={()=>{if(confirm("إرسال بلاغ عن هذا العضو؟"))void act("report",{member:m.id});}}>بلاغ</button>{snapshot.owner&&<button disabled={busy} onClick={()=>{if(confirm("طرد هذا العضو؟"))void act("kick",{member:m.id});}}>طرد</button>}</>}</div>)}</details>
 <small>حفظ الرسائل: {snapshot.retentionDays?String(snapshot.retentionDays)+" يوم، وبحد أقصى 100 رسالة":"آخر 100 رسالة"}</small>
 {snapshot.owner&&<label>مدة حذف الرسائل<select value={snapshot.retentionDays??""} disabled={busy} onChange={e=>{const days=e.target.value?Number(e.target.value):null;if(confirm("تغيير مدة الحفظ؟ قد تحذف الرسائل الأقدم نهائياً."))void act("retention",{days});}}><option value="">آخر 100 رسالة فقط</option><option value="1">24 ساعة</option><option value="7">7 أيام</option><option value="30">30 يوم</option></select></label>}
 {snapshot.owner&&<label><Gamepad2 size={17}/> اللعبة للجميع<select value={snapshot.game||""} disabled={busy} onChange={e=>void act("game",{game:e.target.value||null})}><option value="">بدون لعبة</option>{games.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
 {pinned&&<div className="solf-pinned"><Pin size={16}/> ظرف مثبت <button onClick={()=>document.getElementById("solf-msg-"+pinned.id)?.scrollIntoView({block:"center"})}>عرض</button>{snapshot.owner&&<button disabled={busy} onClick={()=>void act("pin",{message:null})}>إلغاء</button>}</div>}
 </div>
 {round&&<div className="solf-room-game"><strong>{game?.name}: {round.prompt}</strong><div>{round.options.map((o,i)=><button key={i} disabled={answer!==null||busy} aria-pressed={answer===i} onClick={()=>void run(async()=>{await roomRpc("send",{room:roomId,body:"🎮 "+o,kind:"text"});setAnswer(i);})}>{o}</button>)}</div>{answer!==null&&round.correct!==null&&<small>{answer===round.correct?"إجابة صحيحة!":"الإجابة: "+round.options[round.correct]}</small>}{snapshot.owner&&<button disabled={busy} onClick={()=>void act("game",{game:snapshot.game})}>تحدٍ جديد</button>}</div>}
 <div className="solf-room-messages" ref={scrolling} aria-label="رسائل القروب">{snapshot.messages.filter(m=>!hidden.includes(m.member)).map(m=><article id={"solf-msg-"+m.id} key={m.id} className={m.member===snapshot.me?"mine":""}><small>{m.nickname}</small>{m.kind==="envelope"?<><DuoPostalEnvelope text={m.body}/>{snapshot.owner&&<button disabled={busy} onClick={()=>void act("pin",{message:m.id})}>تثبيت الظرف</button>}</>:<p>{m.body}</p>}</article>)}<div ref={bottom}/></div>
 <form className="solf-room-compose" onSubmit={e=>{e.preventDefault();void send();}}><button type="button" aria-label="ظرف" aria-pressed={envelope} onClick={()=>setEnvelope(v=>!v)}><Mail size={20}/></button><input value={body} onChange={e=>setBody(e.target.value)} maxLength={1000} placeholder={envelope?"اكتب رسالة الظرف…":"اكتب رسالة…"}/><button type="submit" disabled={busy||!body.trim()} aria-label="إرسال"><Send size={19}/></button></form>
 </>}
 </section>;
}
