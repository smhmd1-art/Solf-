import {useEffect,useRef,useState} from "react";
import {Bell,BellOff,ChevronLeft,Share2} from "lucide-react";
import {requireAnonymousUser,supabase} from "@/lib/solf-supabase";
const PUBLIC_KEY="BDxqTDibyd1_3-85rRuHx5L9E6qM28gB2Mxu6b-nhIBw7akT74cjXT1UibnNEUenjbHvqCTB4aooiKauB-fvN38";
export function base64urlBytes(value:string){const normalized=value.replace(/-/g,"+").replace(/_/g,"/");const raw=atob(normalized+"=".repeat((4-normalized.length%4)%4));return Uint8Array.from(raw,c=>c.charCodeAt(0));}
function isIos(){return /iPad|iPhone|iPod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);}
function standalone(){return window.matchMedia("(display-mode: standalone)").matches||(navigator as Navigator&{standalone?:boolean}).standalone===true;}
function supports(){return "serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;}
async function register(action:string,sub:PushSubscription){
 await requireAnonymousUser();
 const json=sub.toJSON();
 const {data,error}=await supabase.rpc("solf_push_register",{p_action:action,p_endpoint:sub.endpoint,p_p256dh:json.keys?.p256dh??"",p_auth:json.keys?.auth??""});
 if(error||typeof data!=="boolean")throw new Error("PUSH_REGISTRATION_FAILED");return data;
}
export function SolfPushToggle(){
 const [state,setState]=useState<"checking"|"install"|"unsupported"|"off"|"on"|"denied">("checking");
 const [busy,setBusy]=useState(false);
 const [note,setNote]=useState("");
 const registration=useRef<ServiceWorkerRegistration|null>(null);
 useEffect(()=>{
  let active=true;
  if(isIos()&&!standalone()){setState("install");return;}
  if(!supports()){setState("unsupported");return;}
  if(Notification.permission==="denied"){setState("denied");return;}
  void navigator.serviceWorker.register("/solf-sw.js",{scope:"/"}).then(()=>navigator.serviceWorker.ready).then(async reg=>{
   registration.current=reg;const existing=await reg.pushManager.getSubscription();let enabled=false;
   if(existing)enabled=await register("status",existing).catch(()=>false);
   if(active)setState(enabled?"on":"off");
  }).catch(()=>{if(active){setState("off");setNote("تعذر تجهيز الإشعارات، حاول مرة ثانية.");}});
  return()=>{active=false;};
 },[]);
 async function toggle(){
  if(busy)return;setBusy(true);setNote("");
  try{
   if(state==="on"){
    const reg=registration.current??await navigator.serviceWorker.ready;
    const sub=await reg.pushManager.getSubscription();
    if(sub){await register("disable",sub);await sub.unsubscribe();}
    setState("off");setNote("تم إيقاف الإشعارات من هذا الجهاز.");return;
   }
   // Safari and iOS require the permission request to start from a user gesture.
   const permission=await Notification.requestPermission();
   if(permission!=="granted"){setState(permission==="denied"?"denied":"off");return;}
   if(!registration.current){await navigator.serviceWorker.register("/solf-sw.js",{scope:"/"});registration.current=await navigator.serviceWorker.ready;}
   const reg=registration.current;
   const sub=await reg.pushManager.getSubscription()??await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64urlBytes(PUBLIC_KEY)});
   if(!await register("enable",sub))throw new Error("PUSH_REGISTRATION_FAILED");
   setState("on");setNote("تم تفعيل إشعارات القروبات لهذا الجهاز.");
  }catch{setNote("ما قدرنا نغيّر الإشعارات. حاول مرة ثانية.");}
  finally{setBusy(false);}
 }
 const title=state==="on"?"الإشعارات مفعّلة":state==="install"?"إشعارات الآيفون":state==="denied"?"الإشعارات محظورة":state==="unsupported"?"الإشعارات غير مدعومة":"تفعيل الإشعارات";
 return <div className="solf-push-control">
  <button type="button" className="duo-card game-row" disabled={busy||state==="checking"||state==="unsupported"||state==="denied"||state==="install"} onClick={()=>void toggle()}><span className="game-icon">{state==="on"?<BellOff size={20}/>:state==="install"?<Share2 size={20}/>:<Bell size={20}/>}</span><span className="game-row-text"><strong>{title}</strong><small>{state==="on"?"اضغط لإيقافها":state==="install"?"أضف سولف للشاشة الرئيسية":state==="denied"?"فعّلها من إعدادات المتصفح":state==="unsupported"?"جرّب من متصفح يدعم Web Push":"رسائل القروبات وفتح الظروف"}</small></span><ChevronLeft size={17}/></button>
  {state==="install"&&<p className="solf-push-guide">من Safari اضغط مشاركة ← إضافة إلى الشاشة الرئيسية، افتح سولف من الأيقونة ثم فعّل الإشعارات من القروبات.</p>}
  {note&&<p className="solf-push-guide" role="status">{note}</p>}
 </div>;
}
