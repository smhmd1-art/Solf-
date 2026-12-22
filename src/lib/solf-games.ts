import { CITY_FAME_QUESTIONS, CITY_GUESS_QUESTIONS, COMPATIBILITY_QUESTIONS, DARE_PROMPTS, DIALECT_QUESTIONS, EMOJI_QUESTIONS, GULF_WORDS, markUsed, PROVERB_QUESTIONS, THIS_OR_THAT_QUESTIONS, TRUTH_PROMPTS, WOULD_QUESTIONS, pickUnused, quizOptions, seededRandom, shuffle } from "@/data/gulfData";
import { rockPaperScissorsWinner } from "./solf";
import { WORD_V3, DIALECT_V3, WHO_V3, TRUTH_V3, DARE_V3, THIS_THAT_V3, COMPAT_V3, WOULD_V3, CITY_V3, PROVERB_V3, EMOJI_V3, RIDDLES_V3, FLAGS_V3, FAMOUS_V3, TRUEFALSE_V3, CITY_V2, DIALECT_V2, PROVERB_V2, EMOJI_V2, COMPAT_V2, WOULD_V2, THIS_THAT_V2, WORD_V2, TRUTH_V2, DARE_V2, WHO_V2, FLAGS_V2, RIDDLES_V2, FAMOUS_V2, TRUEFALSE_V2 } from "@/data/solfGameBank";

// Games travel over the chat itself: an invite, an accept and a decline are ordinary chat messages that start
// with one of these markers, and round answers are broadcast on the chat's realtime channel. No game tables.
export type GameKind = "quiz" | "match" | "word" | "rps" | "number" | "xo" | "truth" | "predict";
export type GameId = "cities" | "dialects" | "compat" | "word" | "rps" | "xo" | "would" | "number" | "truth" | "proverbs" | "emoji" | "thisthat" | "who" | "flags" | "riddles" | "famous" | "truefalse" | "predict";
export type GameInfo = { id: GameId; name: string; desc: string; kind: GameKind; rounds: number; seconds: number; pool: number };

const PREDICT_QUESTIONS = [["لو خيرتك بطلعة، وين؟","البحر","البر"],["وش تفضل بعد يوم طويل؟","نومة","طلعة"],["وش أحلى جمعة؟","بيت الأهل","استراحة مع الربع"],["وش طلبك مع القهوة؟","تمر","حلا"],["وش جوّك بالسفر؟","خطّة مرتبة","على البركة"],["أول ما تجوع وش تطلب؟","شاورما","برجر"],["وش تختار بالشتاء؟","مطر","برد وشمس"],["وش يحمّسك أكثر؟","مباراة","فيلم"],["وش تحب بالويكند؟","طلعة الصباح","سهرة الليل"],["وين تروح لو طفشت؟","كوفي","ممشى"],["وش تفضّل بالجلسة؟","سوالف","ألعاب"],["وش تحب تسمع بالسيارة؟","أغاني","بودكاست"],["أحلى فطور؟","فول وتميس","بيض وتوست"],["لو جاك ضيف فجأة؟","قهوة","شاهي"],["كيف ترد على الرسائل؟","بسرعة","على مهلي"],["أي جو يناسبك؟","هدوء","زحمة ووناسة"],["وش أحلى هدية؟","شي عملي","شي له ذكرى"],["لو عندك ساعتين فاضية؟","ألعب","أتفرج"],["وش تختار للغدا؟","كبسة","مندي"],["وش تحب أكثر؟","صور","فيديوهات"],["لو بتطلب مشروب؟","بارد","حار"],["وش تختار بالعيد؟","جمعة كبيرة","زيارة هادية"],["مين تحب يكون معك بالسفر؟","أصحاب","أهل"],["وش تفضل في البيت؟","إضاءة دافية","إضاءة واضحة"],["لو بتتعلم شي؟","طبخ","تصوير"],["وين أحلى تمشية؟","سوق","كورنيش"],["وش تفضل تسمع من صديقك؟","سالفة تضحك","سالفة غريبة"],["وش تحب بالليل؟","جلسة هادية","مشوار طويل"],["وش أحلى تسلية؟","ألغاز","تحديات سرعة"],["وش تفضّل؟","مفاجأة","أعرف الخطة من بدري"]] as const;

export const GAMES: readonly GameInfo[] = [
  { id: "cities", name: "وش هالمدينة؟", desc: "معالم ومدن خليجية معروفة", kind: "quiz", rounds: 5, seconds: 12, pool: CITY_V3.length },
  { id: "dialects", name: "وش يقصدون؟", desc: "كلمات ومواقف من سوالفنا", kind: "quiz", rounds: 5, seconds: 12, pool: DIALECT_V3.length },
  { id: "compat", name: "كيمياء السوالف", desc: "شوفوا وش كثر تتشابهون", kind: "match", rounds: 5, seconds: 12, pool: COMPAT_V3.length },
  { id: "proverbs", name: "كمّل المثل", desc: "أمثال شعبية تعرفها؟", kind: "quiz", rounds: 5, seconds: 12, pool: PROVERB_V3.length },
  { id: "emoji", name: "وش السالفة؟", desc: "أفلام وأكلات وأشياء معروفة", kind: "quiz", rounds: 5, seconds: 12, pool: EMOJI_V3.length },
  { id: "thisthat", name: "هذا ولا ذاك", desc: "اختيارات سريعة بينكم", kind: "match", rounds: 6, seconds: 8, pool: THIS_THAT_V3.length },
  { id: "word", name: "وش الكلمة؟", desc: "أشياء وأسماء يعرفها الكل", kind: "word", rounds: 5, seconds: 40, pool: WORD_V3.length },
  { id: "rps", name: "حجرة ورقة مقص", desc: "3 جولات سريعة", kind: "rps", rounds: 3, seconds: 12, pool: 0 },
  { id: "xo", name: "إكس أو", desc: "تحدي سريع", kind: "xo", rounds: 0, seconds: 0, pool: 0 },
  { id: "would", name: "لو خيروك", desc: "مواقف غريبة ومضحكة", kind: "match", rounds: 5, seconds: 12, pool: WOULD_V3.length },
  { id: "number", name: "خمن الرقم", desc: "من يجيبها أسرع", kind: "number", rounds: 5, seconds: 12, pool: 0 },
  { id: "truth", name: "صراحة ولا جرأة", desc: "صراحة وتحديات كتابية ممتعة", kind: "truth", rounds: 5, seconds: 0, pool: TRUTH_V3.length },
  { id: "flags", name: "علم أي ديرة؟", desc: "أعلام الخليج والعالم", kind: "quiz", rounds: 5, seconds: 12, pool: FLAGS_V3.length },
  { id: "riddles", name: "حزر فزر", desc: "ألغاز مشهورة تحتاج تركيز", kind: "quiz", rounds: 5, seconds: 18, pool: RIDDLES_V3.length },
  { id: "famous", name: "من هالشخصية؟", desc: "مشاهير وكرتون وألعاب", kind: "quiz", rounds: 5, seconds: 15, pool: FAMOUS_V3.length },
  { id: "truefalse", name: "صدق ولا خرابيط؟", desc: "حقائق سريعة ومفاجآت", kind: "quiz", rounds: 7, seconds: 10, pool: TRUEFALSE_V3.length },
  { id: "predict", name: "وش بختار؟", desc: "توقّع اختيار خويك قبل يكشفه", kind: "predict", rounds: 6, seconds: 15, pool: PREDICT_QUESTIONS.length },
  { id: "who", name: "مين فينا؟", desc: "مين فيكم يسهر ويضحك أكثر؟", kind: "match", rounds: 5, seconds: 15, pool: WHO_V3.length },
];

export function gameInfo(id: string) {
  return GAMES.find((game) => game.id === id) ?? null;
}

const MARKERS = { invite: "::GAME_INVITE::", accept: "::GAME_ACCEPT::", decline: "::GAME_DECLINE::" } as const;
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
    return game && inviteId ? { kind, game, inviteId, data } : null;
  }
  return null;
}

// What the accepting phone decides for the game: which unseen questions to use and a shuffle seed.
// It rides inside the accept message, so both phones build exactly the same rounds.
const OLD_POOLS: Partial<Record<GameId, number>> = {
  cities: CITY_GUESS_QUESTIONS.length + CITY_FAME_QUESTIONS.length, dialects: DIALECT_QUESTIONS.length,
  compat: COMPATIBILITY_QUESTIONS.length, proverbs: PROVERB_QUESTIONS.length, emoji: EMOJI_QUESTIONS.length,
  thisthat: THIS_OR_THAT_QUESTIONS.length, word: GULF_WORDS.length, would: WOULD_QUESTIONS.length, truth: TRUTH_PROMPTS.length,
};
const V2_POOLS: Partial<Record<GameId, number>> = {
  cities: CITY_V2.length, dialects: DIALECT_V2.length, compat: COMPAT_V2.length,
  proverbs: PROVERB_V2.length, emoji: EMOJI_V2.length, thisthat: THIS_THAT_V2.length,
  word: WORD_V2.length, would: WOULD_V2.length, truth: TRUTH_V2.length,
  who: WHO_V2.length, flags: FLAGS_V2.length, riddles: RIDDLES_V2.length, famous: FAMOUS_V2.length, truefalse: TRUEFALSE_V2.length,
};
export const GAME_BANK_VERSION = "v3";
function bankVersion(data: string) { return data.startsWith("v3.") ? "v3" : data.startsWith("v2.") ? "v2" : ""; }
export function newGameData(game: GameInfo, requested: string = GAME_BANK_VERSION) {
  const version = game.id === "predict" || requested === "v3" ? "v3" : requested === "v2" || (game.pool > 0 && OLD_POOLS[game.id] === undefined) ? "v2" : "";
  const pool = version === "v3" ? game.pool : version === "v2" ? V2_POOLS[game.id] ?? 0 : OLD_POOLS[game.id] ?? 0;
  const picks = pool ? pickUnused(game.id + (version ? "_" + version : ""), pool, game.rounds) : [];
  if (version && game.kind === "quiz") picks.sort((a,b) => a-b);
  return [...(version ? [version] : []), ...picks, Math.floor(Math.random() * 1_000_000_000)].join(".");
}
export function rememberGameData(game: GameInfo, data: string) {
  const version = bankVersion(data);
  const picks = data.split(".").slice(version ? 1 : 0, -1).map(Number).filter(Number.isFinite);
  markUsed(game.id + (version ? "_" + version : ""), picks);
}

export type Round = { prompt: string; options: string[]; correct: number | null; alt?: string; describer?: "inviter" | "acceptor" };

export function buildRounds(game: GameInfo, data: string): Round[] {
  const numbers = data.split(".").map((item) => Number.parseInt(item, 10)).filter((item) => Number.isFinite(item));
  const random = seededRandom(numbers.pop() ?? 1);
  const picks = numbers.slice(0, game.rounds);
  if (game.kind === "rps") return Array.from({ length: game.rounds }, () => ({ prompt: "اختر بسرّية", options: ["✊", "✋", "✌️"], correct: null }));
  if (game.kind === "number") return Array.from({ length: game.rounds }, () => ({ prompt: "رقم سرّي من 1 إلى 9 — الأقرب ياخذ النقطة", options: ["1", "2", "3", "4", "5", "6", "7", "8", "9"], correct: Math.floor(random() * 9) }));
  if (game.kind === "xo") return [];
  if (game.id === "predict") return picks.map((pick, index) => { const row = PREDICT_QUESTIONS[pick] ?? PREDICT_QUESTIONS[0]; return { prompt: row[0], options: [row[1], row[2]], correct: null, describer: index % 2 === 0 ? "inviter" : "acceptor" }; });
  const version = bankVersion(data);
  if (version) return modernRounds(game, picks, random, version === "v3");
  return picks.map((pick, index): Round => {
    if (game.id === "cities") {
      const fame = pick >= CITY_GUESS_QUESTIONS.length;
      const bank = fame ? CITY_FAME_QUESTIONS : CITY_GUESS_QUESTIONS;
      const at = fame ? pick - CITY_GUESS_QUESTIONS.length : pick;
      return { prompt: bank[at]?.[0] ?? "", ...quizOptions(bank, at, random) };
    }
    if (game.id === "dialects") return { prompt: `وش معنى «${DIALECT_QUESTIONS[pick]?.[0] ?? ""}»؟`, ...quizOptions(DIALECT_QUESTIONS, pick, random) };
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

function modernRounds(game: GameInfo, picks: number[], random: () => number, v3: boolean): Round[] {
  const quiz = game.id === "cities" ? (v3 ? CITY_V3 : CITY_V2) : game.id === "dialects" ? (v3 ? DIALECT_V3 : DIALECT_V2) : game.id === "proverbs" ? (v3 ? PROVERB_V3 : PROVERB_V2) : game.id === "flags" ? (v3 ? FLAGS_V3 : FLAGS_V2) : game.id === "riddles" ? (v3 ? RIDDLES_V3 : RIDDLES_V2) : game.id === "famous" ? (v3 ? FAMOUS_V3 : FAMOUS_V2) : (v3 ? EMOJI_V3 : EMOJI_V2);
  const pairs = game.id === "compat" ? (v3 ? COMPAT_V3 : COMPAT_V2) : game.id === "thisthat" ? (v3 ? THIS_THAT_V3 : THIS_THAT_V2) : (v3 ? WOULD_V3 : WOULD_V2);
  return picks.map((pick, index): Round => {
    if (game.id === "truefalse") {
      const row = (v3 ? TRUEFALSE_V3 : TRUEFALSE_V2)[pick] ?? (v3 ? TRUEFALSE_V3 : TRUEFALSE_V2)[0]!;
      const options = ["صح", "خطأ"];
      return { prompt: row[0], options, correct: options.indexOf(row[1]) };
    }
    if (game.kind === "quiz") {
      const row = quiz[pick] ?? quiz[0]!;
      const options = shuffle(row.slice(1), random);
      return { prompt: row[0], options, correct: options.indexOf(row[1]) };
    }
    if (game.id === "who") return { prompt: (v3 ? WHO_V3 : WHO_V2)[pick] ?? (v3 ? WHO_V3 : WHO_V2)[0]!, options: ["المُبادر", "الطرف الثاني"], correct: null };
    if (game.kind === "match") {
      const row = pairs[pick] ?? pairs[0]!;
      return { prompt: row[0], options: [row[1], row[2]], correct: null };
    }
    if (game.kind === "word") {
      const word = (v3 ? WORD_V3 : WORD_V2)[pick] ?? (v3 ? WORD_V3 : WORD_V2)[0]!;
      const options = shuffle([word, ...shuffle((v3 ? WORD_V3 : WORD_V2).filter(item => item !== word), random).slice(0,3)], random);
      return { prompt: word, options, correct: options.indexOf(word), describer: index % 2 === 0 ? "inviter" : "acceptor" };
    }
    return { prompt: (v3 ? TRUTH_V3 : TRUTH_V2)[pick] ?? (v3 ? TRUTH_V3 : TRUTH_V2)[0]!, alt: (v3 ? DARE_V3 : DARE_V2)[pick] ?? (v3 ? DARE_V3 : DARE_V2)[0]!, options: ["صراحة", "جرأة"], correct: null };
  });
}

const RPS = ["rock", "paper", "scissors"];

// Points for one finished round as [inviter, acceptor]; an unanswered round scores nothing for that player.
export function roundPoints(kind: GameKind, round: Round, inviter: number | undefined, acceptor: number | undefined): [number, number] {
  if (kind === "quiz") return [inviter === round.correct ? 1 : 0, acceptor === round.correct ? 1 : 0];
  if (kind === "word") return round.describer === "inviter" ? [0, acceptor === round.correct ? 1 : 0] : [inviter === round.correct ? 1 : 0, 0];
  if (kind === "predict") { const matched = inviter !== undefined && acceptor !== undefined && inviter === acceptor && inviter >= 0 && inviter < round.options.length; return !matched ? [0,0] : round.describer === "inviter" ? [0,1] : [1,0]; }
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
