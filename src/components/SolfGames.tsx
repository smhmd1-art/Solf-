import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Search, Flame, Grid3x3, Hand, Hash, HeartHandshake, Languages, MapPin, MessageCircleQuestion, Quote, RotateCcw, Shuffle, Smile, X, type LucideIcon, Shuffle as ShuffleIcon } from "lucide-react";
import { SolfSheet } from "@/components/SolfSheet";
import { ticTacToeWinner } from "@/lib/solf";
import { GAMES, roundPoints, type GameId, type GameInfo, type Round } from "@/lib/solf-games";

const ICONS: Record<GameId, LucideIcon> = { cities: MapPin, dialects: Languages, compat: HeartHandshake, word: MessageCircleQuestion, rps: Hand, xo: Grid3x3, would: Shuffle, number: Hash, truth: Flame, proverbs: Quote, emoji: Smile, thisthat: ArrowLeftRight, who: HeartHandshake, flags: MapPin, riddles: MessageCircleQuestion, famous: Smile, truefalse: Quote, predict: HeartHandshake };

const GROUPS: readonly { title: string; ids: readonly GameId[] }[] = [
  { title: "تحديات", ids: ["cities", "dialects", "proverbs", "emoji", "word", "flags", "riddles", "famous", "truefalse"] },
  { title: "بينكم", ids: ["compat", "predict", "thisthat", "would", "truth", "who"] },
  { title: "سريعة", ids: ["rps", "xo", "number"] },
];

// A shared catalog for anonymous matches and saved rooms.
export function DuoGamesSheet({ wins, onInvite, onClose, groupGames, disabled = false, hideUnavailable = false, onStop }: { wins?: number; onInvite: (game: GameInfo) => void; onClose: () => void; groupGames?: readonly GameInfo[]; disabled?: boolean; hideUnavailable?: boolean; onStop?: () => void }) {
  const [filter, setFilter] = useState("الكل");
  const [query, setQuery] = useState("");
  const ids = GROUPS.find((group) => group.title === filter)?.ids;
  const playable = groupGames ?? GAMES;
  const availableIds = new Set(playable.map(game => game.id));
  const search = query.trim().toLocaleLowerCase("ar");
  const games = GAMES.filter(game =>
    (!ids || ids.includes(game.id)) &&
    (!hideUnavailable || availableIds.has(game.id)) &&
    (!search || (game.name + " " + game.desc).toLocaleLowerCase("ar").includes(search))
  );
  const choices = games.filter(game => availableIds.has(game.id));
  const lucky = () => {
    if (disabled || !choices.length) return;
    const game = choices[Math.floor(Math.random() * choices.length)];
    if (game) onInvite(game);
  };
  return <SolfSheet title="الألعاب" closeLabel="إغلاق الألعاب" onClose={onClose} className="solf-games-catalog" headerExtra={wins !== undefined && <span className="wins-chip">🏆 {wins} فوز</span>}>
    <button type="button" className="games-lucky" disabled={disabled || !choices.length} onClick={lucky}><span className="game-icon"><ShuffleIcon size={20} strokeWidth={1.9} /></span><span className="game-row-text"><strong>لعبة عشوائية</strong><small>خلّ الحظ يختار لكم</small></span><span className="invite-pill">يلا</span></button>
    <label className="solf-game-search"><Search size={18} aria-hidden="true"/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="ابحث عن لعبة" aria-label="ابحث عن لعبة" type="search" /><button type="button" aria-label="مسح البحث" hidden={!query} onClick={() => setQuery("")}><X size={16}/></button></label>
    <div className="games-filters" role="tablist" aria-label="نوع اللعبة">{["الكل", ...GROUPS.map((group) => group.title)].map((name) => <button type="button" role="tab" aria-selected={filter === name} key={name} onClick={() => setFilter(name)}>{name}</button>)}</div>
    {games.length === 0 ? <p className="solf-room-empty" role="status">ما لقينا ألعاب تطابق بحثك.</p> : <div className="games-grid">
      {games.map((game) => { const Icon = ICONS[game.id]; const available = availableIds.has(game.id); return <button type="button" key={game.id} className="duo-card game-tile" disabled={disabled || !available} onClick={() => onInvite(game)}>
        <span className="game-tile-top"><span className="game-icon"><Icon size={20} strokeWidth={1.8} /></span><span className="invite-pill">{!available ? "للثنائي" : groupGames ? "العب" : "دعوة"}</span></span>
        <strong>{game.name}</strong><small>{game.desc}</small>
        <span className="game-meta">{groupGames ? <i>{available ? "تحدٍ مشترك" : "لاعبان فقط"}</i> : <>{game.rounds > 0 && <i>{game.rounds} جولات</i>}{game.seconds > 0 && <i>{game.seconds} ث</i>}{game.rounds === 0 && <i>بالدور</i>}</>}</span>
      </button>; })}
    </div>}
    {onStop && <button type="button" className="secondary-button" disabled={disabled} onClick={onStop}>إيقاف اللعبة</button>}
  </SolfSheet>;
}

export type StageProps = {
  game: GameInfo;
  rounds: Round[];
  inviterId: string;
  userId: string;
  peerId: string;
  // answers[round][who] = chosen option; "who" is a player id, or "next" for the truth game's next button.
  answers: Record<number, Record<string, number>>;
  onAnswer: (round: number, choice: number, who?: string) => void;
  onWin: () => void;
  onAgain: () => void;
  onClose: () => void;
};

export function DuoGameStage(props: StageProps) {
  return props.game.kind === "xo" ? <XoStage {...props} /> : <RoundStage {...props} />;
}

function StageHead({ title, meta, onClose }: { title: string; meta: React.ReactNode; onClose: () => void }) {
  return <div className="stage-head"><strong>{title}</strong><span className="stage-meta">{meta}</span><button type="button" className="round-close" aria-label="إغلاق اللعبة" onClick={onClose}><X size={15} /></button></div>;
}

function Result({ title, note, onAgain, onClose, percent }: { title: string; note: string; onAgain: () => void; onClose: () => void; percent?: number }) {
  return <div className="stage-result"><b className="stage-medal" aria-hidden="true">{title.includes("فزت") ? "🏆" : title.includes("توافق") ? "💞" : "🤝"}</b><strong>{title}</strong>{percent !== undefined && <div className="solf-chemistry-meter" role="meter" aria-label="تطابق الاختيارات" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width:`${percent}%`}} /></div>}<span>{note}</span><div><button type="button" className="stage-primary" onClick={onAgain}><RotateCcw size={15} /> العب مرة ثانية</button><button type="button" onClick={onClose}>إغلاق</button></div></div>;
}

function RoundStage({ game, rounds, inviterId, userId, peerId, answers, onAnswer, onWin, onAgain, onClose }: StageProps) {
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<"play" | "reveal" | "done">("play");
  const [deadline, setDeadline] = useState(() => Date.now() + game.seconds * 1000);
  const [now, setNow] = useState(() => Date.now());
  const celebrated = useRef(false);
  const acceptorId = userId === inviterId ? peerId : userId;
  const current = rounds[round];
  const picked = answers[round] ?? {};
  const mine = picked[userId];
  const theirs = picked[peerId];
  const describerId = current?.describer === "inviter" ? inviterId : acceptorId;
  const guesserId = describerId === inviterId ? acceptorId : inviterId;
  const turnId = round % 2 === 0 ? inviterId : acceptorId;
  const complete = game.kind === "truth" ? picked["next"] !== undefined : game.kind === "word" ? picked[guesserId] !== undefined : mine !== undefined && theirs !== undefined;
  const expired = game.seconds > 0 && now >= deadline;

  useEffect(() => {
    if (phase !== "play" || !game.seconds) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [phase, game.seconds, round]);

  useEffect(() => {
    if (phase !== "play" || !(complete || expired)) return;
    setPhase(game.kind === "truth" && round + 1 >= rounds.length ? "done" : "reveal");
  }, [phase, complete, expired, game.kind, round, rounds.length]);

  useEffect(() => {
    if (phase !== "reveal") return;
    const timer = window.setTimeout(() => {
      if (round + 1 >= rounds.length) { setPhase("done"); return; }
      setRound(round + 1);
      setDeadline(Date.now() + game.seconds * 1000);
      setNow(Date.now());
      setPhase("play");
    }, game.kind === "truth" ? 0 : 1900);
    return () => window.clearTimeout(timer);
  }, [phase, round, rounds.length, game.seconds, game.kind]);

  const totals = rounds.reduce<[number, number]>((sum, item, index) => {
    if (index > round || (index === round && phase === "play")) return sum;
    const points = roundPoints(game.kind, item, answers[index]?.[inviterId], answers[index]?.[acceptorId]);
    return [sum[0] + points[0], sum[1] + points[1]];
  }, [0, 0]);
  const myScore = userId === inviterId ? totals[0] : totals[1];
  const peerScore = userId === inviterId ? totals[1] : totals[0];
  const competitive = game.kind !== "match" && game.kind !== "truth";

  useEffect(() => {
    if (phase !== "done" || !competitive || myScore <= peerScore || celebrated.current) return;
    celebrated.current = true;
    onWin();
  }, [phase, competitive, myScore, peerScore, onWin]);

  if (phase === "done" || !current) {
    const answered = rounds.filter((_,index)=>answers[index]?.[inviterId] !== undefined && answers[index]?.[acceptorId] !== undefined).length;
    const chemistry = answered ? Math.round(myScore / answered * 100) : undefined;
    const title = game.id === "compat" ? (chemistry === undefined ? "ما اكتملت الجولة" : `كيمياء سوالفكم ${chemistry}%`) : game.kind === "truth" ? "خلصت الجولات" : game.kind === "match" ? `توافقكم ${Math.round((myScore / Math.max(1, rounds.length)) * 100)}%` : myScore > peerScore ? "فزت! 🎉" : myScore < peerScore ? "فاز الطرف الثاني" : "تعادل!";
    const note = game.id === "compat" ? `تشابهت ${myScore} من ${answered} اختيارات مشتركة — للتسلية فقط` : game.kind === "truth" ? "سوالف حلوة — تبون جولة ثانية؟" : game.kind === "match" ? `اتفقتوا في ${myScore} من ${rounds.length}` : `النتيجة ${myScore} - ${peerScore}`;
    return <div className="duo-card game-stage-card"><StageHead title={game.name} meta="انتهت اللعبة" onClose={onClose} /><Result title={title} note={note} percent={game.id === "compat" ? chemistry : undefined} onAgain={onAgain} onClose={onClose} /></div>;
  }

  const seconds = game.seconds ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
  const score = game.kind === "truth" ? null : game.kind === "match" ? `توافق ${myScore}` : `${myScore} - ${peerScore}`;
  const meta = <>{score && <b dir="ltr">{score}</b>}<span className="stage-dots" role="img" aria-label={`الجولة ${round + 1} من ${rounds.length}`}>{rounds.map((_, index) => <em key={index} className={index === round ? "now" : index > round ? "" : !competitive ? "done" : (() => { const points = roundPoints(game.kind, rounds[index] ?? current, answers[index]?.[inviterId], answers[index]?.[acceptorId]); return (userId === inviterId ? points[0] : points[1]) > 0 ? "done won" : "done lost"; })()} />)}</span>{seconds !== null && phase === "play" && <i className={seconds <= 3 ? "is-low" : ""}>{seconds}</i>}</>;
  const labelChoice = (choice: number) => game.id === "who" ? ((choice === 0) === (userId === inviterId) ? "أنا" : "الطرف الثاني") : current.options[choice];
  const describing = game.kind === "word" && describerId === userId;
  const reveal = phase === "reveal";

  let prompt = current.prompt;
  let hint = "";
  if (game.kind === "word") {
    prompt = describing ? `كلمتك: ${current.prompt}` : "خمّن الكلمة";
    hint = describing ? "اشرحها في الشات بدون ما تقولها" : "الطرف الثاني يشرحها لك في الشات";
  } else if (game.kind === "truth") {
    const choice = picked[turnId];
    prompt = choice === undefined ? (turnId === userId ? "دورك: صراحة ولا جرأة؟" : "الدور على الطرف الثاني يختار…") : (choice === 1 ? current.alt ?? "" : current.prompt);
    hint = choice === undefined ? "" : turnId === userId ? "جاوب في الشات" : "ينتظر جوابه في الشات";
  } else if (game.kind === "predict") {
    const subject = turnId === userId;
    prompt = (subject ? "اختيارك: " : "توقّع اختيار خويك: ") + current.prompt;
    hint = reveal ? (mine === undefined || theirs === undefined ? "ما اكتملت الإجابات" : mine === theirs ? "جابها صح! ✓" : "ما جت على التوقع") : mine !== undefined ? "بانتظار الطرف الثاني…" : subject ? "اختر اللي تحبه، وخله يتوقع" : "خمن وش بيختار";
  } else if (reveal && game.id === "who") hint = `أنت اخترت: ${mine === undefined ? "—" : labelChoice(mine)} · الطرف الثاني اختار: ${theirs === undefined ? "—" : (theirs === 0) === (peerId === inviterId) ? "نفسه" : "أنت"}`;
  else if (reveal && game.kind === "match") hint = mine === undefined || theirs === undefined ? "ما جاوبتوا كلكم" : mine === theirs ? "متفقين ✓" : "اختلفتوا هالمرة";
  else if (reveal && game.kind === "rps") hint = `أنت ${mine === undefined ? "—" : current.options[mine]} · الطرف الثاني ${theirs === undefined ? "—" : current.options[theirs]}`;
  else if (reveal && game.kind === "number") hint = `الرقم كان ${current.options[current.correct ?? 0]}`;
  else if (reveal && game.kind === "quiz") {
    const answer = current.options[current.correct ?? 0] ?? "";
    hint = `${mine === current.correct ? "صح عليك ✓" : mine === undefined ? `خلص الوقت — الجواب: ${answer}` : `الجواب: ${answer}`}${theirs === current.correct ? " · الطرف الثاني جاوب صح" : ""}`;
  }
  else if (!reveal && mine !== undefined) hint = "بانتظار الطرف الثاني…";
  else if (!reveal && theirs !== undefined) hint = "الطرف الثاني جاوب ✓ — دورك";

  const truthChosen = game.kind === "truth" && picked[turnId] !== undefined;
  const showOptions = game.kind === "truth" ? !truthChosen && turnId === userId : !describing;
  return <div className="duo-card game-stage-card">
    <StageHead title={game.name} meta={meta} onClose={onClose} />
    {game.seconds > 0 && !reveal && <div className="stage-timer" key={round} aria-hidden="true"><span style={{ animationDuration: `${game.seconds}s` }} /></div>}
    <p className="stage-prompt">{prompt}</p>
    {hint && <p className="stage-hint" role="status">{hint}</p>}
    {showOptions && <div className={`stage-options options-${current.options.length}`}>
      {current.options.map((option, index) => {
        const state = reveal && current.correct !== null ? (index === current.correct ? "correct" : mine === index ? "wrong" : "") : mine === index ? "selected" : "";
        return <button type="button" key={index} className={state} disabled={reveal || mine !== undefined} onClick={() => onAnswer(round, index)}>{game.id === "who" ? labelChoice(index) : option}{reveal && theirs === index && game.kind !== "word" && game.kind !== "truth" && <i className="peer-pick">الطرف الثاني</i>}</button>;
      })}
    </div>}
    {truthChosen && <button type="button" className="stage-primary stage-next" onClick={() => onAnswer(round, 1, "next")}>التالي</button>}
  </div>;
}

function XoStage({ game, inviterId, userId, peerId, answers, onAnswer, onWin, onAgain, onClose }: StageProps) {
  const celebrated = useRef(false);
  const acceptorId = userId === inviterId ? peerId : userId;
  const board = Array<string | null>(9).fill(null);
  let moves = 0;
  for (; moves < 9; moves += 1) {
    const cell = answers[moves]?.[moves % 2 === 0 ? inviterId : acceptorId];
    if (cell === undefined || board[cell]) break;
    board[cell] = moves % 2 === 0 ? "X" : "O";
  }
  const winningMark = ticTacToeWinner(board);
  const myMark = userId === inviterId ? "X" : "O";
  const over = Boolean(winningMark) || moves >= 9;
  const myTurn = !over && (moves % 2 === 0 ? inviterId : acceptorId) === userId;
  const won = winningMark === myMark;

  useEffect(() => {
    if (!won || celebrated.current) return;
    celebrated.current = true;
    onWin();
  }, [won, onWin]);

  return <div className="duo-card game-stage-card">
    <StageHead title={game.name} meta={<span>{over ? "انتهت اللعبة" : myTurn ? `دورك — أنت ${myMark}` : "دور الطرف الثاني"}</span>} onClose={onClose} />
    <div className="xo-board" dir="ltr">{board.map((value, index) => <button type="button" key={index} aria-label={`خانة ${index + 1}`} disabled={!myTurn || Boolean(value)} onClick={() => onAnswer(moves, index)}>{value}</button>)}</div>
    {over && <Result title={won ? "فزت! 🎉" : winningMark ? "فاز الطرف الثاني" : "تعادل!"} note="تحدي سريع وخلص" onAgain={onAgain} onClose={onClose} />}
  </div>;
}
