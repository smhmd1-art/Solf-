import { CITY_FAME_QUESTIONS, CITY_GUESS_QUESTIONS, COMPATIBILITY_QUESTIONS, DARE_PROMPTS, DIALECT_QUESTIONS, EMOJI_QUESTIONS, GULF_WORDS, PROVERB_QUESTIONS, THIS_OR_THAT_QUESTIONS, TRUTH_PROMPTS, WOULD_QUESTIONS, pickUnused, quizOptions, seededRandom, shuffle } from "@/data/gulfData";
import { rockPaperScissorsWinner } from "./duo";

// Games travel over the chat itself: an invite, an accept and a decline are ordinary chat messages that start
// with one of these markers, and round answers are broadcast on the chat's realtime channel. No game tables.
export type GameKind = "quiz" | "match" | "word" | "rps" | "number" | "xo" | "truth";
export type GameId = "spot" | "mind" | "cities" | "dialects" | "compat" | "word" | "rps" | "xo" | "would" | "number" | "truth" | "proverbs" | "emoji" | "thisthat";
export type GameInfo = { id: GameId; name: string; desc: string; kind: GameKind; rounds: number; seconds: number; pool: number };

const associations = [
  ["طلعة بر", "نار", "شاهي", "نجوم", "خيمة"],
  ["البحر", "غروب", "سمك", "سباحة", "موج"],
  ["أول يوم إجازة","نوم","طلعة","سفر","مسلسل"],
  ["الجوع آخر الليل","شاورما","نودلز","فطيرة","بقايا الغدا"],
  ["صوت المطر","كتاب","بطانية","قهوة","مشوار"],
  ["رحلة بالسيارة","سوالف","أغاني","سناك","نوم"],
  ["ليلة العيد","حلا","لبس جديد","عطر","عيدية"],
  ["الشتاء","هودي","حطب","كشتة","كرك"],
  ["شيء لونه أحمر","تفاح","وردة","فراولة","فلفل"],
  ["الاستراحة","كورة","بلايستيشن","بلوت","شوي"],
  ["قهوة عربية","تمر","هيل","دلة","مجلس"],
  ["أول شي بالصباح","المنبّه","الفطور","الجوال","شمس"],
] as const;
const symbols = [["◐","◑"],["٦","٩"],["◔","◕"],["✳","✴"],["▤","▥"],["◤","◢"],["↖","↗"],["8","B"],["ض","ص"],["ج","خ"]];
export const GAMES: readonly GameInfo[] = [
  {id:"spot",name:"لقّط المختلف",desc:"دوروا على الرمز الشاذ خلال ٧ ثواني",kind:"quiz",rounds:5,seconds:7,pool:0},
  {id:"mind",name:"على بالي",desc:"أول شيء يجي ببالكم، هل هو نفسه؟",kind:"match",rounds:5,seconds:9,pool:associations.length},
  { id: "cities", name: "تحدي المدن", desc: `${CITY_GUESS_QUESTIONS.length + CITY_FAME_QUESTIONS.length} سؤال عن الخليج`, kind: "quiz", rounds: 5, seconds: 12, pool: CITY_GUESS_QUESTIONS.length + CITY_FAME_QUESTIONS.length },
  { id: "dialects", name: "تحدي اللهجات", desc: `${DIALECT_QUESTIONS.length} كلمة في سياقها`, kind: "quiz", rounds: 5, seconds: 12, pool: DIALECT_QUESTIONS.length },
  { id: "compat", name: "تحدي التوافق", desc: "شوفوا وش كثر تتشابهون", kind: "match", rounds: 5, seconds: 12, pool: COMPATIBILITY_QUESTIONS.length },
  { id: "proverbs", name: "كمّل المثل", desc: "أمثال شعبية تعرفها؟", kind: "quiz", rounds: 5, seconds: 12, pool: PROVERB_QUESTIONS.length },
  { id: "emoji", name: "خمّن من الإيموجي", desc: "وش تقصد هالرموز", kind: "quiz", rounds: 5, seconds: 12, pool: EMOJI_QUESTIONS.length },
  { id: "thisthat", name: "هذا ولا ذاك", desc: "اختيارات سريعة بينكم", kind: "match", rounds: 6, seconds: 8, pool: THIS_OR_THAT_QUESTIONS.length },
  { id: "word", name: "خمّن الكلمة", desc: "اشرحها بدون ما تقولها", kind: "word", rounds: 5, seconds: 40, pool: GULF_WORDS.length },
  { id: "rps", name: "حجرة ورقة مقص", desc: "3 جولات سريعة", kind: "rps", rounds: 3, seconds: 12, pool: 0 },
  { id: "xo", name: "إكس أو", desc: "تحدي سريع", kind: "xo", rounds: 0, seconds: 0, pool: 0 },
  { id: "would", name: "لو خيروك", desc: "خيارات تحيّر", kind: "match", rounds: 5, seconds: 12, pool: WOULD_QUESTIONS.length },
  { id: "number", name: "تخمين الرقم", desc: "من يجيبها أسرع", kind: "number", rounds: 5, seconds: 12, pool: 0 },
  { id: "truth", name: "صراحة ولا جرأة", desc: "أسئلة خفيفة", kind: "truth", rounds: 5, seconds: 0, pool: TRUTH_PROMPTS.length },
];

export function gameInfo(id: string) {
  return GAMES.find((game) => game.id === id) ?? null;
}

const MARKERS = { invite: "::GAME2_INVITE::", accept: "::GAME2_ACCEPT::", decline: "::GAME2_DECLINE::" } as const;
export type GameMessageKind = keyof typeof MARKERS;
export type GameMessage = { kind: GameMessageKind; game: GameInfo; inviteId: string; data: string };

export function gameMessage(kind: GameMessageKind, gameId: GameId, inviteId: string, data = "") {
  return MARKERS[kind] + [gameId, inviteId, ...(data ? [data] : [])].join("::");
}

export function parseGameMessage(body: string): GameMessage | null {
  for (const kind of ["invite", "accept", "decline"] as const) {
    if (!body.startsWith(MARKERS[kind])) continue;
    const [gameId = "", inviteId = "", data = ""] = body.slice(MARKERS[kind].length).split("::");
    const game = gameInfo(gameId);
    if (!game || !/^[a-zA-Z0-9_-]{1,64}$/.test(inviteId)) return null;
    if (kind==="accept") {
      const fields=data.split(".");
      if(fields.length!==(game.pool?game.rounds:0)+1 || fields.some(v=>!/^\d{1,10}$/.test(v)) || fields.slice(0,-1).some(v=>Number(v)>=game.pool)) return null;
    }
    return {kind,game,inviteId,data};
  }
  return null;
}

// What the accepting phone decides for the game: which unseen questions to use and a shuffle seed.
// It rides inside the accept message, so both phones build exactly the same rounds.
export function newGameData(game: GameInfo) {
  const picks = game.pool ? pickUnused("v2_"+game.id, game.pool, game.rounds) : [];
  return [...picks, Math.floor(Math.random() * 1_000_000_000)].join(".");
}

export type Round = { prompt: string; options: string[]; correct: number | null; alt?: string; describer?: "inviter" | "acceptor" };

export function buildRounds(game: GameInfo, data: string): Round[] {
  const numbers = data.split(".").map((item) => Number.parseInt(item, 10)).filter((item) => Number.isFinite(item));
  const random = seededRandom(numbers.pop() ?? 1);
  const picks = numbers.slice(0, game.rounds);
  if (game.id==="spot") return shuffle(symbols,random).slice(0,game.rounds).map(([same,odd])=>{
    const correct=Math.floor(random()*9);
    return {prompt:"وين المختلف؟",options:Array.from({length:9},(_,i)=>(i===correct?odd:same)!),correct};
  });
  if (game.kind === "rps") return Array.from({ length: game.rounds }, () => ({ prompt: "اختر بسرّية", options: ["✊", "✋", "✌️"], correct: null }));
  if (game.kind === "number") return Array.from({ length: game.rounds }, () => ({ prompt: "رقم سرّي من 1 إلى 9 — الأقرب ياخذ النقطة", options: ["1", "2", "3", "4", "5", "6", "7", "8", "9"], correct: Math.floor(random() * 9) }));
  if (game.kind === "xo") return [];
  return picks.map((pick, index): Round => {
    if (game.id==="mind"){
      const [topic,...options]=associations[pick] ?? associations[0];
      return {prompt:"وش يذكّرك فيه «"+topic+"»؟",options,correct:null};
    }
    if (game.id === "cities") {
      const fame = pick >= CITY_GUESS_QUESTIONS.length;
      const bank = fame ? CITY_FAME_QUESTIONS : CITY_GUESS_QUESTIONS;
      const at = fame ? pick - CITY_GUESS_QUESTIONS.length : pick;
      return { prompt: bank[at]?.[0] ?? "", ...quizOptions(bank, at, random) };
    }
    if (game.id === "dialects") return { prompt: `وش يقصد؟ ${DIALECT_QUESTIONS[pick]?.[0] ?? ""}`, ...quizOptions(DIALECT_QUESTIONS, pick, random) };
    if (game.id === "proverbs") return { prompt: `كمّل المثل: «${PROVERB_QUESTIONS[pick]?.[0] ?? ""}…»`, ...quizOptions(PROVERB_QUESTIONS, pick, random) };
    if (game.id === "emoji") return { prompt: `وش المقصود؟ ${EMOJI_QUESTIONS[pick]?.[0] ?? ""}`, ...quizOptions(EMOJI_QUESTIONS, pick, random) };
    if (game.kind === "match") {
      const row = (game.id === "compat" ? COMPATIBILITY_QUESTIONS : game.id === "thisthat" ? THIS_OR_THAT_QUESTIONS : WOULD_QUESTIONS)[pick];
      return { prompt: row?.[0] ?? "", options: [row?.[1] ?? "", row?.[2] ?? ""], correct: null };
    }
    if (game.kind === "word") {
      const word = GULF_WORDS[pick] ?? "";
      const options = shuffle([word, ...shuffle(GULF_WORDS.filter((item) => item !== word), random).slice(0, 3)], random);
      return { prompt: word, options, correct: options.indexOf(word), describer: index % 2 === 0 ? "inviter" : "acceptor" };
    }
    return { prompt: TRUTH_PROMPTS[pick] ?? "", alt: DARE_PROMPTS[pick] ?? "", options: ["صراحة", "جرأة"], correct: null };
  });
}

const RPS = ["rock", "paper", "scissors"];

// Points for one finished round as [inviter, acceptor]; an unanswered round scores nothing for that player.
export function roundPoints(kind: GameKind, round: Round, inviter: number | undefined, acceptor: number | undefined): [number, number] {
  if (kind === "quiz") return [inviter === round.correct ? 1 : 0, acceptor === round.correct ? 1 : 0];
  if (kind === "word") return round.describer === "inviter" ? [0, acceptor === round.correct ? 1 : 0] : [inviter === round.correct ? 1 : 0, 0];
  if (kind === "match") return inviter !== undefined && inviter === acceptor ? [1, 1] : [0, 0];
  if (kind === "rps") {
    if (inviter === undefined || acceptor === undefined) return [inviter === undefined ? 0 : 1, acceptor === undefined ? 0 : 1];
    const result = rockPaperScissorsWinner(RPS[inviter] ?? "", RPS[acceptor] ?? "");
    return [result === 1 ? 1 : 0, result === 2 ? 1 : 0];
  }
  if (kind === "number") {
    const far = (choice: number | undefined) => choice === undefined ? Infinity : Math.abs(choice - (round.correct ?? 0));
    const a = far(inviter);
    const b = far(acceptor);
    if (a === Infinity && b === Infinity) return [0, 0];
    return [a <= b ? 1 : 0, b <= a ? 1 : 0];
  }
  return [0, 0];
}
