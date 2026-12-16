import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUp, Check, Gamepad2, Heart, Mail, MessageCircle, Reply, ShieldAlert, SkipForward, SmilePlus, X } from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/duo-supabase";
import { REACTIONS, nicknameLabel, type Reaction } from "@/lib/duo-upgrades";
import { formatDuration, type DuoChat, type DuoGame, type DuoGameState, type DuoMessage, type GameType } from "@/lib/duo";
import { gentleNotification } from "@/lib/notify";
import { DuoGames } from "@/components/DuoGames";
import { DuoPostalEnvelope } from "@/components/DuoPostalEnvelope";
import { envelopeText, isEnvelope, previewText, wrapEnvelope } from "@/lib/duo-envelope";

type ReactionRow = { message_id: string; user_id: string; emoji: string };

export function DuoChatRoom({ initialChat, userId, onNext, onExit }: {
  initialChat: DuoChat;
  userId: string;
  onNext: () => Promise<void>;
  onExit: () => void;
}) {
  const [chat, setChat] = useState(initialChat);
  const [messages, setMessages] = useState<DuoMessage[]>([]);
  const [game, setGame] = useState<DuoGame | null>(null);
  const [wins, setWins] = useState(0);
  const [text, setText] = useState("");
  const [reply, setReply] = useState<DuoMessage | null>(null);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [reported, setReported] = useState(false);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [reactions, setReactions] = useState<ReactionRow[]>([]);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const typingSentAt = useRef(0);
  const typingTimer = useRef<number | null>(null);
  const peerJoined = useRef(false);
  const [envelopeMode, setEnvelopeMode] = useState(false);
  const sending = useRef(false);
  const [confirmReport, setConfirmReport] = useState(false);

  useEffect(() => setChat(initialChat), [initialChat]);

  useEffect(() => {
    let active = true;
    async function load() {
      const [messageResult, gameResult, statsResult] = await Promise.all([
        supabase.from("duo_messages").select("*").eq("chat_id", chat.id).order("created_at").limit(200),
        supabase.from("duo_games").select("*").eq("chat_id", chat.id).maybeSingle(),
        supabase.from("duo_stats").select("wins").eq("user_id", userId).maybeSingle(),
      ]);
      if (!active) return;
      // Messages are deleted on the server when a chat ends; keep what is already on screen.
      if (messageResult.data && !chat.ended_at) {
        setMessages(messageResult.data as DuoMessage[]);
        void loadReactions((messageResult.data as DuoMessage[]).map((item) => item.id));
      }
      if (gameResult.data) setGame(gameResult.data as DuoGame);
      if (statsResult.data) setWins((statsResult.data as { wins: number }).wins);
    }
    async function loadReactions(ids: string[]) {
      if (!ids.length) return;
      const { data } = await supabase.from("duo_reactions").select("message_id,user_id,emoji").in("message_id", ids);
      if (active && data) setReactions(data as ReactionRow[]);
    }
    void load();

    const channel = supabase.channel(`duo-chat-${chat.id}`, { config: { presence: { key: userId } } })
      .on("presence", { event: "sync" }, () => {
        const keys = Object.keys(channel.presenceState());
        if (keys.length > 1) peerJoined.current = true;
        else if (peerJoined.current && keys.length <= 1 && !chat.ended_at) {
          void supabase.rpc("duo_end_chat", { p_chat_id: chat.id });
          setChat((prev) => ({ ...prev, ended_at: new Date().toISOString() }));
        }
      })
      .on("presence", { event: "leave" }, ({ key }) => {
        if (key !== userId && !chat.ended_at) {
          void supabase.rpc("duo_end_chat", { p_chat_id: chat.id });
          setChat((prev) => ({ ...prev, ended_at: new Date().toISOString() }));
        }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "duo_messages", filter: `chat_id=eq.${chat.id}` }, (payload) => {
        const message = payload.new as DuoMessage;
        setMessages((current) => current.some((item) => item.id === message.id) ? current : [...current, message]);
        if (message.sender_id !== userId) { gentleNotification(); setPeerTyping(false); }
      })
      .on("broadcast", { event: "typing" }, () => {
        setPeerTyping(true);
        if (typingTimer.current) window.clearTimeout(typingTimer.current);
        typingTimer.current = window.setTimeout(() => setPeerTyping(false), 3000);
      })
      .on("broadcast", { event: "reaction" }, ({ payload }) => {
        const row = payload as ReactionRow & { removed?: boolean };
        setReactions((current) => applyReaction(current, row, Boolean(row.removed)));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "duo_chats", filter: `id=eq.${chat.id}` }, (payload) => setChat(payload.new as DuoChat))
      .on("postgres_changes", { event: "*", schema: "public", table: "duo_games", filter: `chat_id=eq.${chat.id}` }, (payload) => setGame(payload.new as DuoGame))
      .on("postgres_changes", { event: "*", schema: "public", table: "duo_stats", filter: `user_id=eq.${userId}` }, (payload) => setWins((payload.new as { wins: number }).wins))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void channel.track({ online_at: Date.now() });
      });
    channelRef.current = channel;

    const handleUnload = () => {
      if (!chat.ended_at) void supabase.rpc("duo_end_chat", { p_chat_id: chat.id });
    };
    window.addEventListener("beforeunload", handleUnload);
    window.addEventListener("pagehide", handleUnload);

    return () => {
      active = false;
      window.removeEventListener("beforeunload", handleUnload);
      window.removeEventListener("pagehide", handleUnload);
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [chat.id, userId, chat.ended_at]);

  useEffect(() => {
    if (chat.ended_at) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [chat.ended_at]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [messages.length, peerTyping]);

  const isFirst = chat.user_one === userId;
  const peerName = nicknameLabel(isFirst ? chat.nickname_two : chat.nickname_one);
  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    const typed = text.trim();
    // One send at a time: Enter plus a tap on Send must never post the same message twice.
    if (!typed || chat.ended_at || sending.current) return;
    sending.current = true;
    const replyTo = reply?.id ?? null;
    const asEnvelope = envelopeMode;
    setError("");
    setText("");
    try {
      const body = asEnvelope ? wrapEnvelope(typed) : typed;
      const { error: sendError } = await supabase.from("duo_messages").insert({ chat_id: chat.id, sender_id: userId, body, reply_to: replyTo });
      if (sendError) { setText(typed); setError("تعذر إرسال الرسالة. تحقق من اتصالك وحاول مجدداً."); }
      else { setReply(null); setEnvelopeMode(false); }
    } finally { sending.current = false; }
  }

  function changeText(value: string) {
    setText(value);
    // Tell the other person we are typing, at most once every 1.5 seconds.
    if (value && !chat.ended_at && Date.now() - typingSentAt.current > 1500) {
      typingSentAt.current = Date.now();
      void channelRef.current?.send({ type: "broadcast", event: "typing", payload: {} });
    }
  }

  async function react(message: DuoMessage, emoji: Reaction) {
    setPickerFor(null);
    if (chat.ended_at) return;
    const mine = reactions.find((item) => item.message_id === message.id && item.user_id === userId);
    const removed = mine?.emoji === emoji;
    const row: ReactionRow = { message_id: message.id, user_id: userId, emoji };
    const previous = reactions;
    setReactions((current) => applyReaction(current, row, removed));
    const { error: reactionError } = removed
      ? await supabase.from("duo_reactions").delete().eq("message_id", message.id).eq("user_id", userId)
      : await supabase.from("duo_reactions").upsert(row, { onConflict: "message_id,user_id" });
    if (reactionError) { setReactions(previous); setError("تعذر حفظ التفاعل. حاول مرة أخرى."); return; }
    void channelRef.current?.send({ type: "broadcast", event: "reaction", payload: { ...row, removed } });
  }

  async function reportAndBlock() {
    setConfirmReport(false);
    const { error: reportError } = await supabase.rpc("duo_report", { p_chat_id: chat.id, p_reason: "بلاغ وحظر من داخل المحادثة", p_block: true });
    if (reportError) { setError("تعذر إرسال البلاغ. حاول مرة أخرى."); return; }
    setReported(true);
    setChat((prev) => ({ ...prev, ended_at: prev.ended_at ?? new Date().toISOString() }));
  }

  async function endChat() {
    if (!chat.ended_at) {
      await supabase.rpc("duo_end_chat", { p_chat_id: chat.id });
      setChat((prev) => ({ ...prev, ended_at: new Date().toISOString() }));
    }
  }

  async function nextChat() {
    setBusy(true);
    try { await endChat(); await onNext(); } finally { setBusy(false); }
  }

  async function likeChat() {
    await supabase.rpc("duo_like_chat", { p_chat_id: chat.id });
  }

  async function updateGame(type: GameType, state: DuoGameState) {
    const { error: gameError } = await supabase.rpc("duo_update_game", { p_chat_id: chat.id, p_type: type, p_state: state });
    if (gameError) setError("تعذر مزامنة اللعبة. حاول مرة أخرى.");
  }

  return <section className="chat-shell" aria-label="محادثة دُو">
    <header className="chat-header">
      <div className="peer-info"><span className="anonymous-avatar"><MessageCircle size={19} /></span><div><strong>{chat.ended_at ? (reported ? "تم البلاغ والحظر." : "انتهت المحادثة.") : peerName}</strong><div className="peer-meta">{!chat.ended_at && (peerTyping ? <span className="typing-indicator" role="status">يكتب الآن...</span> : <span className="peer-live">متصل الآن</span>)}<span dir="ltr">{formatDuration(new Date(chat.ended_at ?? now).getTime() - new Date(chat.started_at).getTime())}</span></div></div></div>
      <div className="chat-actions">{!chat.ended_at && <button className="report-action" aria-label="بلاغ وحظر" title="بلاغ وحظر" onClick={() => setConfirmReport(true)}><ShieldAlert size={17} /></button>}<button disabled={busy} aria-label="التالي" title="التالي" onClick={() => void nextChat()}><SkipForward size={17} /></button><button className="end-action" aria-label="إنهاء" title="إنهاء" disabled={Boolean(chat.ended_at)} onClick={() => void endChat()}><X size={17} /></button></div>
    </header>

    {chat.ended_at && <div className="ended-panel">
      {chat.like_one && chat.like_two ? <div className="mutual-like"><Heart size={24} fill="currentColor" /><strong>كانت دردشة حلوة</strong><span>الإعجاب متبادل بينكما</span></div> : <><strong>كيف كانت الدردشة؟</strong><button className={(isFirst ? chat.like_one : chat.like_two) ? "liked" : ""} disabled={isFirst ? chat.like_one : chat.like_two} onClick={() => void likeChat()}>{(isFirst ? chat.like_one : chat.like_two) ? <Check size={18} /> : "👍"} أعجبتني الدردشة</button></>}
      <div className="ended-actions"><button onClick={() => void nextChat()}>شخص جديد <ArrowLeft size={17} /></button><button onClick={onExit}>العودة للرئيسية</button></div>
    </div>}

    <div className="messages" aria-live="polite">
      {!messages.length && <div className="empty-chat"><span>👋</span><strong>ابدأ بتحية بسيطة</strong><p>أنت تتحدث مع شخص حقيقي. حافظ على خصوصيتك وكن لطيفاً.</p></div>}
      {messages.map((message) => {
        const own = message.sender_id === userId;
        const quoted = message.reply_to ? messages.find((item) => item.id === message.reply_to) : null;
        const messageReactions = reactions.filter((item) => item.message_id === message.id);
        const myReaction = messageReactions.find((item) => item.user_id === userId)?.emoji;
        return <article key={message.id} className={`message-row ${own ? "own" : "peer"}`} onPointerDown={(event) => setTouchStart(event.clientX)} onPointerUp={(event) => { if (touchStart !== null && Math.abs(event.clientX - touchStart) > 45) setReply(message); setTouchStart(null); }}>
          {isEnvelope(message.body) ? <div className="postal-wrap">
            <DuoPostalEnvelope text={envelopeText(message.body)} own={own} myReaction={myReaction} canReact={!chat.ended_at} onReact={(emoji) => void react(message, emoji)} />
            <div className="postal-meta"><time dateTime={message.created_at}>{new Date(message.created_at).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" })}</time>{messageReactions.map((item) => <span key={item.user_id}>{item.emoji}</span>)}</div>
          </div> : <div className="message-bubble" onDoubleClick={() => { if (!chat.ended_at) setPickerFor(message.id); }}>{quoted && <blockquote>{previewText(quoted.body)}</blockquote>}<p>{message.body}</p><div className="message-foot"><time dateTime={message.created_at}>{new Date(message.created_at).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" })}</time>{!chat.ended_at && <button aria-label="تفاعل مع الرسالة" aria-expanded={pickerFor === message.id} onClick={() => setPickerFor(pickerFor === message.id ? null : message.id)}><SmilePlus size={13} /></button>}<button aria-label="الرد على الرسالة" onClick={() => setReply(message)}><Reply size={13} /></button></div>
            {pickerFor === message.id && <div className="reaction-picker" role="group" aria-label="اختر تفاعلاً">{REACTIONS.map((emoji) => <button key={emoji} type="button" className={myReaction === emoji ? "selected" : ""} aria-pressed={myReaction === emoji} onClick={() => void react(message, emoji)}>{emoji}</button>)}</div>}
            {messageReactions.length > 0 && <div className="reaction-chips">{messageReactions.map((item) => <span key={item.user_id} className={item.user_id === userId ? "mine" : ""}>{item.emoji}</span>)}</div>}
          </div>}
        </article>;
      })}
      <div ref={endRef} />
    </div>

    {error && <p className="chat-error" role="alert">{error}</p>}
    {!chat.ended_at && <div className="composer-area">
      {gamesOpen && <div className="games-drawer"><DuoGames chat={chat} userId={userId} game={game} wins={wins} onUpdate={updateGame} /></div>}
      {reply && <div className="reply-preview"><Reply size={15} /><span>{previewText(reply.body)}</span><button aria-label="إلغاء الرد" onClick={() => setReply(null)}><X size={15} /></button></div>}
      {envelopeMode && <div className="envelope-mode-pill" role="status">ظرف بريدي ✉️</div>}
      <form className="message-composer" onSubmit={(event) => void sendMessage(event)}>
        <button type="button" className={`games-button ${gamesOpen ? "active" : ""}`} aria-label="ألعاب وتحديات" aria-expanded={gamesOpen} onClick={() => setGamesOpen(!gamesOpen)}><Gamepad2 size={20} /></button>
        <button type="button" className={`envelope-toggle ${envelopeMode ? "active" : ""}`} aria-label="إرسال كظرف بريدي" aria-pressed={envelopeMode} onClick={() => setEnvelopeMode(!envelopeMode)}><Mail size={19} /></button>
        <input value={text} maxLength={1000} onChange={(event) => changeText(event.target.value)} onFocus={() => window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 300)} placeholder={envelopeMode ? "اكتب رسالتك داخل الظرف..." : "اكتب رسالة…"} aria-label="نص الرسالة" autoComplete="off" enterKeyHint="send" />
        <button className="send-button" disabled={!text.trim()} aria-label="إرسال"><ArrowUp size={20} strokeWidth={2.4} /></button>
      </form>
    </div>}
    {confirmReport && <div className="chat-confirm" role="alertdialog" aria-modal="true" aria-labelledby="duo-report-title" onClick={() => setConfirmReport(false)}>
      <div className="chat-confirm-sheet" onClick={(event) => event.stopPropagation()}>
        <strong id="duo-report-title">تبليغ عن هذا الشخص وحظره؟</strong>
        <p>ستنتهي المحادثة ولن تُطابَق معه مرة أخرى.</p>
        <button className="confirm-danger" onClick={() => void reportAndBlock()}>بلاغ وحظر</button>
        <button onClick={() => setConfirmReport(false)}>تراجع</button>
      </div>
    </div>}
  </section>;
}

function applyReaction(current: ReactionRow[], row: ReactionRow, removed: boolean) {
  const rest = current.filter((item) => !(item.message_id === row.message_id && item.user_id === row.user_id));
  return removed ? rest : [...rest, { message_id: row.message_id, user_id: row.user_id, emoji: row.emoji }];
}
