import {GAMES, buildRounds} from "@/lib/solf-games";
export const GROUP_GAMES=GAMES.filter(g=>g.kind!=="xo");
const START="::SOLF_GROUP_START::", ANSWER="::SOLF_GROUP_ANSWER::";
export function groupGameStart(id:string,seed:number){return START+id+":"+seed;}
export function groupGameAnswer(id:string,choice:number){return ANSWER+id+":"+choice;}
export function parseGroupGame(body:string,capacity=4){
 if(body.startsWith(START)){
  const [id,raw,...tail]=body.slice(START.length).split(":");const game=GROUP_GAMES.find(g=>g.id===id);
  if(tail.length||!game||!/^\d{1,9}$/.test(raw||""))return null;
  const seed=Number(raw);const round=buildRounds(game,"v3."+String(seed%Math.max(1,game.pool))+"."+String(seed))[0];
  return round?{kind:"start" as const,game,round:game.id==="who"?{...round,options:Array.from({length:capacity},(_,i)=>"شخص "+(i+1))}:round}:null;
 }
 if(body.startsWith(ANSWER)){
  const [id,raw,...tail]=body.slice(ANSWER.length).split(":");
  if(tail.length||! /^[0-9a-f-]{36}$/i.test(id||"")||!/^\d{1,2}$/.test(raw||""))return null;
  return {kind:"answer" as const,id,choice:Number(raw)};
 }
 return null;
}
export function groupGameState(messages:{id:string;sender_slot:number;body:string}[],capacity=4){
 let latest:{id:string;host:number;game:typeof GROUP_GAMES[number];round:NonNullable<Extract<ReturnType<typeof parseGroupGame>,{kind:"start"}>>["round"];answers:Record<number,number>}|null=null;
 for(const message of messages){const event=parseGroupGame(message.body,capacity);if(event?.kind==="start")latest={id:message.id,host:message.sender_slot,game:event.game,round:event.round,answers:{}};
 else if(event?.kind==="answer"&&latest&&event.id===latest.id&&event.choice>=0&&event.choice<latest.round.options.length&&latest.answers[message.sender_slot]===undefined&&!(latest.game.kind==="word"&&message.sender_slot===latest.host))latest.answers[message.sender_slot]=event.choice;}
 return latest;
}
