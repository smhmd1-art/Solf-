/* Solf push-only service worker. Never cache live chat or personal data. */
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>{
 let kind="message";try{if(event.data?.json()?.kind==="opened")kind="opened";}catch{}
 event.waitUntil(self.registration.showNotification("سولف",{body:kind==="opened"?"تم فتح ظرفك 💌":"عندك رسالة جديدة في أحد قروباتك",icon:"/icon-192.png",badge:"/icon-192.png",tag:"solf-"+kind,data:{url:"/#groups"}}));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const url=new URL("/#groups",self.location.origin).href;
  const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  const existing=windows.find(c=>new URL(c.url).origin===self.location.origin);
  if(existing){await existing.navigate(url);return existing.focus();}
  return self.clients.openWindow(url);
 })());
});
