// Server-only Web Push worker. Redeems a one-use wake ID and claims only a limited batch.
// No database key or service-role access is used in this module.
import {createECDH,createHmac,createCipheriv,createPrivateKey,sign,randomBytes} from "node:crypto";
const hosts=new Set(["web.push.apple.com","fcm.googleapis.com","updates.push.services.mozilla.com","push.services.mozilla.com"]);
type Job={id:string;endpoint:string;p256dh:string;auth:string;kind:"message"|"opened"};
export function allowedEndpoint(value:string){try{const u=new URL(value);return u.protocol==="https:"&&hosts.has(u.hostname)&&!u.username&&!u.password&&!u.port&&u.pathname!=="/";}catch{return false;}}
const b64=(v:Uint8Array)=>Buffer.from(v).toString("base64url");
const hmac=(key:Buffer,value:Buffer)=>createHmac("sha256",key).update(value).digest();
const expand=(key:Buffer,info:Buffer,length:number)=>hmac(key,Buffer.concat([info,Buffer.from([1])])).subarray(0,length);
export function encryptPush(payload:string,uaKey:string,authKey:string){
 const ua=Buffer.from(uaKey,"base64url"),auth=Buffer.from(authKey,"base64url");
 if(ua.length!==65||ua[0]!==4||auth.length!==16)throw new Error("INVALID_KEYS");
 const sender=createECDH("prime256v1");sender.generateKeys();
 const as=sender.getPublicKey(),shared=sender.computeSecret(ua),salt=randomBytes(16);
 const ikm=expand(hmac(auth,shared),Buffer.concat([Buffer.from("WebPush: info\0"),ua,as]),32);
 const prk=hmac(salt,ikm);
 const cek=expand(prk,Buffer.from("Content-Encoding: aes128gcm\0"),16),nonce=expand(prk,Buffer.from("Content-Encoding: nonce\0"),12);
 const plain=Buffer.concat([Buffer.from(payload),Buffer.from([2])]);if(plain.length>3994)throw new Error("PAYLOAD_TOO_LONG");
 const cipher=createCipheriv("aes-128-gcm",cek,nonce);
 const encrypted=Buffer.concat([cipher.update(plain),cipher.final(),cipher.getAuthTag()]);
 const recordSize=Buffer.alloc(4);recordSize.writeUInt32BE(4096);
 return Buffer.concat([salt,recordSize,Buffer.from([as.length]),as,encrypted]);
}
export function vapidAuthorization(endpoint:string,publicKey:string,privateKey:string){
 const pub=Buffer.from(publicKey,"base64url"),d=Buffer.from(privateKey,"base64url");
 if(pub.length!==65||pub[0]!==4||d.length!==32)throw new Error("INVALID_VAPID_KEYS");
 const key=createPrivateKey({format:"jwk",key:{kty:"EC",crv:"P-256",x:b64(pub.subarray(1,33)),y:b64(pub.subarray(33)),d:b64(d)}});
 const header=b64(Buffer.from(JSON.stringify({typ:"JWT",alg:"ES256"})));
 const claims=b64(Buffer.from(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:"https://solf-sa.vercel.app/"})));
 const token=header+"."+claims;
 const signature=sign("sha256",Buffer.from(token),{key,dsaEncoding:"ieee-p1363"});
 return "vapid t="+token+"."+b64(signature)+", k="+publicKey;
}
function isJob(value:unknown):value is Job{
 if(!value||typeof value!=="object")return false;const j=value as Job;
 return typeof j.id==="string"&&/^[0-9a-f-]{36}$/i.test(j.id)&&typeof j.endpoint==="string"&&j.endpoint.length<=2048&&typeof j.p256dh==="string"&&/^[A-Za-z0-9_-]{87}$/.test(j.p256dh)&&typeof j.auth==="string"&&/^[A-Za-z0-9_-]{22}$/.test(j.auth)&&(j.kind==="message"||j.kind==="opened");
}
const DB_URL="https://eoxdpyngzvxmtomhnzhc.supabase.co";
const DB_PUBLIC_KEY="sb_publishable_FB7Wdcj163SORX_gBh0gxg_mc5AE32K";
async function rpc(name:string,body:object){
 const response=await fetch(DB_URL+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:DB_PUBLIC_KEY,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new Error("PUSH_RPC_FAILED");
 return response.json();
}
export async function pushWorker(request:Request):Promise<Response>{
 const token=process.env.SOLF_PUSH_TOKEN,pub=process.env.SOLF_VAPID_PUBLIC,priv=process.env.SOLF_VAPID_PRIVATE;
 if(!token||!pub||!priv)return new Response("Not configured",{status:503});
 if(request.method!=="POST")return new Response("Method not allowed",{status:405});
 const raw=await request.text();if(raw.length>1024)return new Response("Too large",{status:413});
 let wake:unknown;try{wake=JSON.parse(raw).wake;}catch{return new Response("Invalid request",{status:400});}
 if(typeof wake!=="string"||! /^[0-9a-f-]{36}$/i.test(wake))return new Response("Invalid request",{status:400});
 try{
  const jobs:unknown=await rpc("solf_push_claim",{p_token:token,p_wake:wake});
  if(!Array.isArray(jobs)||jobs.length>20||!jobs.every(isJob))return new Response("Invalid batch",{status:502});
  if(!jobs.length)return new Response(null,{status:204});
  const results=await Promise.all((jobs as Job[]).map(async(job)=>{
   let status="retry";
   if(!allowedEndpoint(job.endpoint))return {id:job.id,status:"gone"};
   try{
    const payload=encryptPush(JSON.stringify({kind:job.kind}),job.p256dh,job.auth);
    const response=await fetch(job.endpoint,{method:"POST",redirect:"error",signal:AbortSignal.timeout(8000),headers:{Authorization:vapidAuthorization(job.endpoint,pub,priv),"Content-Encoding":"aes128gcm","Content-Type":"application/octet-stream",TTL:"300",Urgency:"normal"},body:new Uint8Array(payload)});
    if(response.ok)status="sent";else if(response.status===404||response.status===410)status="gone";
   }catch{/* retry via the database queue */}
   return {id:job.id,status};
  }));
  await rpc("solf_push_ack",{p_token:token,p_wake:wake,p_results:results});
  return new Response(null,{status:204,headers:{"Cache-Control":"no-store"}});
 }catch{ return new Response("Dispatch unavailable",{status:503});}
}
