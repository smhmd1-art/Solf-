import { requireAnonymousUser, supabase } from "@/lib/duo-supabase";
export type RoomKind = "public" | "private" | "friends";
export type RoomSummary = {id:string;title:string;kind:RoomKind;joined:boolean;owner:boolean};
export type RoomMember = {id:string;nickname:string;owner:boolean};
export type RoomMessage = {id:string;member:string;nickname:string;body:string;recipient?:string|null;recipientName?:string|null;kind:"text"|"envelope";createdAt:string};
export type RoomSnapshot = {id:string;title:string;kind:RoomKind;owner:boolean;me:string;game:string|null;seed:number|null;pinned:string|null;retentionDays:number|null;members:RoomMember[];messages:RoomMessage[]};
export async function roomRpc<T>(action:string,data:Record<string,unknown>={}):Promise<T>{
 await requireAnonymousUser();
 const {data:result,error}=await supabase.rpc("solf_rooms_rpc",{p_action:action,p_data:data});
 if(error) throw new Error(error.message);
 return result as T;
}
export function inviteCode(value:string):string {
 const raw=value.trim();
 const code=raw.match(/#room=([a-f0-9]{32})$/i)?.[1] ?? raw;
 return /^[a-f0-9]{32}$/i.test(code)?code.toLowerCase():"";
}
export function inviteLink(origin:string,code:string){
 const valid=inviteCode(code);
 if(!valid) throw new Error("INVALID_INVITE");
 return origin.replace(/\/$/,"")+"/#room="+valid;
}
export function inviteText(title:string,link:string){return "حياك معنا في "+title+" على سولف 💬\nادخل باسم مستعار من هنا:\n"+link;}
export function savedRoomIds(rooms:RoomSummary[]){return rooms.filter(r=>r.joined).map(r=>r.id);}
export function validStars(value:unknown):number|null {return typeof value==="number"&&Number.isSafeInteger(value)&&value>=0?value:null;}
export function roomError(error:unknown){
 const message=error instanceof Error?error.message:"";
 if(message.includes("GULF_REQUIRED")) return "الدخول متاح داخل الخليج أو بجلسة سبق توثيقها.";
 if(message.includes("ROOMS_UNAVAILABLE")) return "القروبات متوقفة مؤقتاً.";
 if(message.includes("INVALID_INVITE")) return "كود الدعوة غير صحيح أو تغير.";
 if(message.includes("ROOM_ACCESS_DENIED")) return "لم تعد عضواً في هذه الغرفة.";
 if(message.includes("RATE_LIMIT")) return "تمهّل شوي وحاول بعد لحظات.";
 return "تعذّر إكمال العملية. حاول مرة ثانية.";
}
