import { useState } from "react";
import { Dices, Flame, RotateCcw } from "lucide-react";
import {
  GAME_NAMES,
  initialGameState,
  rockPaperScissorsWinner,
  scoreGuess,
  ticTacToeWinner,
  type DuoChat,
  type DuoGame,
  type DuoGameState,
  type GameType,
} from "@/lib/duo";

const GAME_TYPES: GameType[] = ["rps", "tictactoe", "guess", "would", "truth"];
const WOULD_PROMPTS = [
  "لو خيروك: قهوة مختصة ولا شاهي كرك؟",
  "لو خيروك: بحر ولا بر؟",
  "لو خيروك: سفر مع الأهل ولا مع الأصدقاء؟",
  "لو خيروك: فطور فول وتميس ولا شكشوكة؟",
  "لو خيروك: موسم الرياض ولا واجهة الدوحة؟",
  "لو خيروك: تعيش بلا إنترنت أسبوع ولا بلا قهوة شهر؟",
  "لو خيروك: مطر ولا جو بارد؟",
  "لو خيروك: كبسة ولا مندي؟",
  "لو خيروك: تمشي على الكورنيش ولا تتسوق؟",
  "لو خيروك: أفلام كوميدية ولا وثائقية؟",
  "لو خيروك: رحلة صباحية ولا سهرة ليلية؟",
  "لو خيروك: تطبخ لضيوفك ولا تطلب لهم؟",
];
const TRUTH_PROMPTS = [
  "ما أكثر أكلة خليجية تحبها؟",
  "ما مدينة تتمنى تزورها قريباً؟",
  "ما موقف بسيط أسعدك هذا الأسبوع؟",
  "ما هواية تود تتعلمها؟",
  "ما آخر فيلم أو مسلسل استمتعت به؟",
  "هل تفضل القهوة ولا الشاي؟ ولماذا؟",
  "ما أفضل نصيحة سمعتها؟",
  "ما مكان تحب تمشي فيه؟",
  "ما صفة تقدّرها في أصدقائك؟",
  "ما مهارة صغيرة تفتخر فيها؟",
  "ما أكثر تطبيق تستخدمه؟",
  "ما أجمل ذكرى سفر لديك؟",
];
const DARE_PROMPTS = [
  "اكتب جملة إيجابية للطرف الآخر.",
  "صف يومك بثلاثة إيموجي فقط.",
  "اختر أغنية تناسب هذا الحديث دون ذكر اسمها، فقط وصفها.",
  "اكتب عنواناً فكاهياً لفيلم عن يومك.",
  "اقترح تحدياً صحياً بسيطاً لليوم.",
  "صف مدينتك بثلاث كلمات لطيفة.",
  "اكتب رداً كاملاً دون استخدام حرف الألف.",
  "اقترح وجبة عشاء خفيفة للطرف الآخر.",
  "اختر شعاراً مرحاً لفريق من شخصين.",
  "اكتب قائمة بثلاثة أشياء تستحق الشكر.",
  "ابتكر اسم مقهى من كلمتين.",
  "صف الطقس المثالي بأسلوب مذيع أخبار مرح.",
];

export function DuoGames({ chat, userId, game, wins, onUpdate }: {
  chat: DuoChat;
  userId: string;
  game: DuoGame | null;
  wins: number;
  onUpdate: (type: GameType, state: DuoGameState) => Promise<void>;
}) {
  const [guess, setGuess] = useState("");
  const [busy, setBusy] = useState(false);
  const type = game?.game_type ?? "rps";
  const state = game?.state ?? initialGameState("rps");

  async function update(nextType: GameType, nextState: DuoGameState) {
    setBusy(true);
    try { await onUpdate(nextType, nextState); } finally { setBusy(false); }
  }

  async function chooseGame(nextType: GameType) {
    await update(nextType, initialGameState(nextType));
  }

  async function chooseRps(choice: string) {
    const choices = { ...(state.choices ?? {}), [userId]: choice };
    const opponentId = chat.user_one === userId ? chat.user_two : chat.user_one;
    const opponentChoice = choices[opponentId];
    let winner: string | null = null;
    if (opponentChoice) {
      const result = rockPaperScissorsWinner(choice, opponentChoice);
      winner = result === 0 ? "draw" : result === 1 ? userId : opponentId;
    }
    await update("rps", { choices, winner });
  }

  async function playSquare(index: number) {
    const board = [...(state.board ?? Array<string | null>(9).fill(null))];
    const mark = chat.user_one === userId ? "X" : "O";
    if (state.turn !== mark || board[index] || state.winner) return;
    board[index] = mark;
    const winningMark = ticTacToeWinner(board);
    const winner = winningMark ? (winningMark === "X" ? chat.user_one : chat.user_two) : board.every(Boolean) ? "draw" : null;
    await update("tictactoe", { board, turn: mark === "X" ? "O" : "X", winner });
  }

  async function submitGuess(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\d{3}$/.test(guess) || !state.secret || state.winner) return;
    const score = scoreGuess(state.secret, guess);
    const guesses = [...(state.guesses ?? []), { userId, value: guess, ...score }];
    await update("guess", { secret: state.secret, guesses, winner: score.exact === 3 ? userId : null });
    setGuess("");
  }

  const choices = state.choices ?? {};
  const opponentId = chat.user_one === userId ? chat.user_two : chat.user_one;
  const bothChose = Boolean(choices[userId] && choices[opponentId]);
  const mark = chat.user_one === userId ? "X" : "O";
  const promptIndex = (state.promptIndex ?? 0) % 12;

  return <div className="games-content">
    <div className="games-toolbar">
      <span className="win-streak"><Flame size={16} /> {wins} انتصارات</span>
      <button disabled={busy} onClick={() => void chooseGame(GAME_TYPES[Math.floor(Math.random() * GAME_TYPES.length)] ?? "rps")}><Dices size={16} /> لعبة عشوائية</button>
    </div>
    <div className="game-tabs" aria-label="اختر لعبة">
      {GAME_TYPES.map((gameType) => <button key={gameType} className={type === gameType ? "active" : ""} disabled={busy} onClick={() => void chooseGame(gameType)}>{GAME_NAMES[gameType]}</button>)}
    </div>

    {type === "rps" && <div className="game-stage">
      <h3>حجرة ورقة مقص</h3><p>{bothChose ? "انكشفت الاختيارات!" : choices[userId] ? "بانتظار اختيار الطرف الآخر" : "اختر بسرية"}</p>
      <div className="rps-options">
        {[["rock", "✊", "حجرة"], ["paper", "✋", "ورقة"], ["scissors", "✌️", "مقص"]].map(([value, emoji, label]) => <button key={value} disabled={busy || bothChose} className={choices[userId] === value ? "selected" : ""} onClick={() => void chooseRps(value ?? "rock")}><b>{emoji}</b><span>{label}</span></button>)}
      </div>
      {bothChose && <div className="game-result"><span>أنت: {choices[userId] === "rock" ? "✊" : choices[userId] === "paper" ? "✋" : "✌️"}</span><span>الطرف الآخر: {choices[opponentId] === "rock" ? "✊" : choices[opponentId] === "paper" ? "✋" : "✌️"}</span><strong>{state.winner === "draw" ? "تعادل!" : state.winner === userId ? "فزت! 🎉" : "فاز الطرف الآخر"}</strong><button disabled={busy} onClick={() => void update("rps", { choices: {}, winner: null })}><RotateCcw size={15} /> جولة جديدة</button></div>}
    </div>}

    {type === "tictactoe" && <div className="game-stage">
      <h3>إكس أو</h3><p>{state.winner ? (state.winner === "draw" ? "تعادل!" : state.winner === userId ? "فزت! 🎉" : "فاز الطرف الآخر") : state.turn === mark ? `دورك — أنت ${mark}` : "بانتظار دور الطرف الآخر"}</p>
      <div className="ttt-board" dir="ltr">{(state.board ?? []).map((value, index) => <button key={index} disabled={busy || Boolean(value) || Boolean(state.winner) || state.turn !== mark} onClick={() => void playSquare(index)}>{value}</button>)}</div>
      {state.winner && <button className="new-round" disabled={busy} onClick={() => void chooseGame("tictactoe")}><RotateCcw size={15} /> جولة جديدة</button>}
    </div>}

    {type === "guess" && <div className="game-stage">
      <h3>تخمين الرقم</h3><p>خمّن الرقم المكوّن من ثلاث خانات. النتيجة تظهر للطرفين.</p>
      <form className="guess-form" onSubmit={(event) => void submitGuess(event)}><input dir="ltr" inputMode="numeric" pattern="[0-9]{3}" maxLength={3} value={guess} onChange={(event) => setGuess(event.target.value.replace(/\D/g, ""))} placeholder="٣٢١" aria-label="رقم من ثلاث خانات" /><button disabled={busy || guess.length !== 3 || Boolean(state.winner)}>تخمين</button></form>
      <div className="guess-list">{(state.guesses ?? []).slice(-6).reverse().map((item, index) => <div key={`${item.userId}-${item.value}-${index}`}><span>{item.userId === userId ? "أنت" : "الطرف الآخر"}: <b dir="ltr">{item.value}</b></span><span>{item.exact} في مكانها · {item.close} خارج مكانها</span></div>)}</div>
      {state.winner && <><strong className="winner-line">{state.winner === userId ? "وجدت الرقم! 🎉" : "الطرف الآخر وجد الرقم"}</strong><button className="new-round" onClick={() => void chooseGame("guess")}><RotateCcw size={15} /> رقم جديد</button></>}
    </div>}

    {type === "would" && <div className="game-stage prompt-stage"><span className="prompt-icon">↔️</span><h3>{WOULD_PROMPTS[promptIndex]}</h3><p>أجيبا في الدردشة، ثم انتقلا لسؤال آخر.</p><button disabled={busy} onClick={() => void update("would", { promptIndex: (promptIndex + 1) % 12, winner: null })}>سؤال آخر</button></div>}

    {type === "truth" && <div className="game-stage prompt-stage"><div className="truth-switch"><button className={state.mode !== "dare" ? "active" : ""} onClick={() => void update("truth", { promptIndex, mode: "truth", winner: null })}>صراحة</button><button className={state.mode === "dare" ? "active" : ""} onClick={() => void update("truth", { promptIndex, mode: "dare", winner: null })}>جرأة</button></div><h3>{state.mode === "dare" ? DARE_PROMPTS[promptIndex] : TRUTH_PROMPTS[promptIndex]}</h3><p>أسئلة وتحديات خفيفة وآمنة — شارك فقط ما يريحك.</p><button disabled={busy} onClick={() => void update("truth", { promptIndex: (promptIndex + 1) % 12, mode: state.mode ?? "truth", winner: null })}>تحدٍ آخر</button></div>}
  </div>;
}
