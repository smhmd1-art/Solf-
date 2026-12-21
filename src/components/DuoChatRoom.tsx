import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUp, Check, ChevronDown, Clock, Gamepad2, Heart, Mail, Reply, ShieldAlert, SkipForward, SmilePlus, Sparkles, UserRound, Volume2, VolumeX, X } from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/duo-supabase";
import { COUNTRY_LABELS, REACTIONS, chatDistance, nicknameLabel, type Reaction } from "@/lib/duo-upgrades";
import { distanceKm, type DuoChat, type DuoMessage } from "@/lib/duo";
import { gentleNotification } from "@/lib/notify";
import { isMuted, playTick, playWin, setMuted } from "@/lib/duo-sound";
import { DuoGameStage, DuoGamesSheet } from "@/components/DuoGames";
import { DuoPostalEnvelope } from "@/components/DuoPostalEnvelope";
import { envelopeText, isEnvelope, previewText, wrapEnvelope } from "@/lib/duo-envelope";
import { buildRounds, gameMessage, newGameData, parseGameMessage, rememberGameData, GAME_BANK_VERSION, type GameInfo, type Round } from "@/lib/duo-games";
import { SALFA_PROMPTS, pickUnused } from "@/data/gulfData";

type ReactionRow = { message_id: string; user_id: string; emoji: string };
type GameSession = { inviteId: string; game: GameInfo; rounds: Round[]; inviterId: string; answers: Record<number, Record<string, number>> };
// How long a person may drop off (locked phone, switched app) before the chat is treated as left.
const AWAY_GRACE_MS = 15000;
const WINS_KEY = "duo_wins";

export function DuoChatRoom({ initialChat, userId, onNext, onExit }: {
  initialChat: DuoChat;
  userId: string;
  onNext: () => Promise<void>;
  onExit: () => void;
}) {
  const [chat, setChat] = useState(initialChat);
  const [messages, setMessages] = useState<DuoMessage[]>([]);
  const [session, setSession] = useState<GameSession | null>(null);
  const [wins, setWins] = useState(0);
  const [localWins, setLocalWins] = useState(0);
  const [text, setText] = useState("");
  const [reply, setReply] = useState<DuoMessage | null>(null);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reported, setReported] = useState(false);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [reactions, setReactions] = useState<ReactionRow[]>([]);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const [peerAway, setPeerAway] = useState(false);
  const [peerPresent, setPeerPresent] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [rejoin, setRejoin] = useState(0);
  const [envelopeMode, setEnvelopeMode] = useState(false);
  const [confirmReport, setConfirmReport] = useState(false);
  const [pending, setPending] = useState<string[]>([]);
  const [unread, setUnread] = useState(0);
  const messagesRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const listHeight = useRef(0);
  const seen = useRef(new Set<string>());
  const lastSent = useRef({ body: "", at: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const typingSentAt = useRef(0);
  const typingTimer = useRef<number | null>(null);
  const leaveTimer = useRef<number | null>(null);
  const pressTimer = useRef<number | null>(null);
  const longPressed = useRef(false);
  const peerJoined = useRef(false);
  const peerId = initialChat.user_one === userId ? initialChat.user_two : initialChat.user_one;

  useEffect(() => setChat(initialChat), [initialChat]);
  useEffect(() => {
    if (chat.ended_at) return;
    let active = true; let running = false;
    async function beat() {
      if (running || !active) return; running = true;
      try {
        const { data } = await supabase.rpc("duo_heartbeat", { p_chat_id: chat.id });
        const row = Array.isArray(data) ? data[0] : data;
        if (active && row) setChat(row as DuoChat);
      } finally { running = false; }
    }
    void beat();
    const interval = window.setInterval(() => void beat(), 8000);
    const onVisible = () => { if (!document.hidden) void beat(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { active = false; window.clearInterval(interval); document.removeEventListener("visibilitychange", onVisible); };
  }, [chat.id, chat.ended_at]);

  // One door for every message, whichever way it arrives (typed here, live broadcast, database event):
  // it is shown once, and a game or a sound it triggers happens once.
  const deliver = useCallback((message: DuoMessage) => {
    setMessages((current) => current.some((item) => item.id === message.id) ? current : [...current, message]);
    if (seen.current.has(message.id)) return;
    seen.current.add(message.id);
    const control = parseGameMessage(message.body);
    if (control?.kind === "accept") {
      // The accept message carries the questions, so both phones start the same game together,
      // and both remember them so neither phone picks them again.
      rememberGameData(control.game, control.data);
      setSession({ inviteId: control.inviteId, game: control.game, rounds: buildRounds(control.game, control.data), inviterId: message.sender_id === userId ? peerId : userId, answers: {} });
      setGamesOpen(false);
    }
    if (message.sender_id !== userId) {
      setPeerTyping(false);
      if (!control || control.kind === "invite") gentleNotification();
    }
  }, [userId, peerId]);

  const toBottom = useCallback(() => {
    const box = messagesRef.current;
    atBottom.current = true;
    if (box) { listHeight.current = box.clientHeight; box.scrollTop = box.scrollHeight; }
    setUnread(0);
  }, []);

  useEffect(() => {
    setMutedState(isMuted());
    try { setLocalWins(Number.parseInt(window.localStorage.getItem(WINS_KEY) ?? "0", 10) || 0); } catch { /* private mode */ }
    // Coming back after the phone was locked or the app switched: rejoin the live channel and catch up.
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 4000) { hiddenAt = 0; setRejoin((count) => count + 1); }
    };
    document.addEventListener("visibilitychange", onVisibility);
    // Keep the last message anchored during every frame of keyboard opening AND closing.
    const box = messagesRef.current;
    if (box) listHeight.current = box.clientHeight;
    const observer = box && "ResizeObserver" in window ? new ResizeObserver(() => {
      listHeight.current = box.clientHeight;
      if (atBottom.current) box.scrollTop = Math.max(0, box.scrollHeight - box.clientHeight);
    }) : null;
    if (box && observer) observer.observe(box);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      if (pressTimer.current) window.clearTimeout(pressTimer.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const ended = Boolean(chat.ended_at);
    async function load() {
      const [messageResult, statsResult, chatResult] = await Promise.all([
        supabase.from("duo_messages").select("*").eq("chat_id", chat.id).order("created_at").limit(200),
        supabase.from("duo_stats").select("wins").eq("user_id", userId).maybeSingle(),
        supabase.from("duo_chats").select("*").eq("id", chat.id).maybeSingle(),
      ]);
      if (!active) return;
      // Messages are deleted on the server when a chat ends; keep what is already on screen.
      if (messageResult.data && !ended) {
        const rows = messageResult.data as DuoMessage[];
        setMessages((current) => mergeMessages(current, rows));
        void loadReactions(rows.map((item) => item.id));
      }
      if (statsResult.data) setWins((statsResult.data as { wins: number }).wins);
      if (chatResult.data && (chatResult.data as DuoChat).ended_at && !ended) setChat(chatResult.data as DuoChat);
    }
    async function loadReactions(ids: string[]) {
      if (!ids.length) return;
      const { data } = await supabase.from("duo_reactions").select("message_id,user_id,emoji").in("message_id", ids);
      if (!active || !data) return;
      const saved = data as ReactionRow[];
      setReactions((current) => [...saved, ...current.filter((item) => !saved.some((row) => row.message_id === item.message_id && row.user_id === item.user_id))]);
    }
    void load();

    const endNow = () => {
      void supabase.rpc("duo_end_chat", { p_chat_id: chat.id });
      setChat((prev) => ({ ...prev, ended_at: prev.ended_at ?? new Date().toISOString() }));
    };
    const clearLeave = () => {
      if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
      leaveTimer.current = null;
    };
    const channel = supabase.channel(`duo-chat-${chat.id}`, { config: { presence: { key: userId } } });
    const peerHere = () => Object.keys(channel.presenceState()).some((key) => key !== userId);
    channel
      .on("presence", { event: "sync" }, () => {
        setPeerPresent(peerHere());
        if (peerHere()) { peerJoined.current = true; clearLeave(); setPeerAway(false); return; }
        if (!peerJoined.current || ended || leaveTimer.current) return;
        setPeerAway(true);
        leaveTimer.current = window.setTimeout(() => {
          leaveTimer.current = null;
          if (peerHere()) setPeerAway(false); else endNow();
        }, AWAY_GRACE_MS);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "duo_messages", filter: `chat_id=eq.${chat.id}` }, (payload) => {
        deliver(payload.new as DuoMessage);
      })
      // The same message also comes straight over the live channel, which is faster than the database event.
      .on("broadcast", { event: "message" }, ({ payload }) => {
        const message = payload as Partial<DuoMessage>;
        if (typeof message.id !== "string" || typeof message.body !== "string" || !message.body || message.body.length > 1000) return;
        if (message.sender_id !== peerId || message.chat_id !== chat.id) return;
        deliver({ id: message.id, chat_id: chat.id, sender_id: peerId, body: message.body, reply_to: typeof message.reply_to === "string" ? message.reply_to : null, created_at: new Date().toISOString() });
      })
      .on("broadcast", { event: "unsend" }, ({ payload }) => {
        const id = (payload as { id?: string }).id;
        setMessages((current) => current.filter((item) => !(item.id === id && item.sender_id === peerId)));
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
      .on("broadcast", { event: "game" }, ({ payload }) => {
        const move = payload as { inviteId?: string; round?: number; who?: string; choice?: number };
        const { round, who, choice } = move;
        if (typeof round !== "number" || typeof who !== "string" || typeof choice !== "number") return;
        setSession((current) => current && current.inviteId === move.inviteId ? withAnswer(current, round, who, choice) : current);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "duo_chats", filter: `id=eq.${chat.id}` }, (payload) => setChat(payload.new as DuoChat))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void channel.track({ online_at: Date.now() });
      });
    channelRef.current = channel;

    // Leaving for good ends the chat at once; a page that is only being put aside gets the grace period.
    const handleLeave = (event: PageTransitionEvent) => {
      if (!event.persisted && !ended) void supabase.rpc("duo_end_chat", { p_chat_id: chat.id });
    };
    window.addEventListener("pagehide", handleLeave);

    return () => {
      active = false;
      window.removeEventListener("pagehide", handleLeave);
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
      typingTimer.current = null;
      clearLeave();
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [chat.id, userId, peerId, chat.ended_at, rejoin, deliver]);

  // Follow new messages only when the reader is at the bottom (or sent the message); otherwise count them.
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last) return;
    if (atBottom.current || last.sender_id === userId) toBottom();
    else setUnread((count) => count + 1);
  }, [messages.length]);
  useEffect(() => { if (peerTyping && atBottom.current) toBottom(); }, [peerTyping, toBottom]);

  const isFirst = chat.user_one === userId;
  const nickname = nicknameLabel(isFirst ? chat.nickname_two : chat.nickname_one);
  const countryCode = isFirst ? chat.country_two : chat.country_one;
  const country = countryCode ? COUNTRY_LABELS[countryCode] : undefined;
  const peerName = country || (nickname === "متصل مجهول" ? "دولة غير متاحة" : nickname);
  const distance = chatDistance(chat.lat_one, chat.lng_one, chat.lat_two, chat.lng_two, distanceKm);
  const totalWins = wins + localWins;
  // What became of each game invite: accepted, or declined (and by whom).
  const inviteOutcome = useMemo(() => {
    const map = new Map<string, { accepted: boolean; by: string }>();
    for (const message of messages) {
      const control = parseGameMessage(message.body);
      if (control && control.kind !== "invite" && !map.has(control.inviteId)) map.set(control.inviteId, { accepted: control.kind === "accept", by: message.sender_id });
    }
    return map;
  }, [messages]);

  // The message shows at once on this phone and goes to the other one over the live channel while it is saved.
  async function post(body: string, replyTo: string | null) {
    const message: DuoMessage = { id: newId(), chat_id: chat.id, sender_id: userId, body, reply_to: replyTo, created_at: new Date().toISOString() };
    setPending((current) => [...current, message.id]);
    deliver(message);
    void channelRef.current?.send({ type: "broadcast", event: "message", payload: message });
    const row = { id: message.id, chat_id: chat.id, sender_id: userId, body };
    let { error: sendError } = await supabase.from("duo_messages").insert({ ...row, reply_to: replyTo });
    // A reply to a message that is not saved yet is refused: send it as a plain message instead.
    if (sendError && replyTo) ({ error: sendError } = await supabase.from("duo_messages").insert({ ...row, reply_to: null }));
    setPending((current) => current.filter((id) => id !== message.id));
    if (!sendError) return true;
    setMessages((current) => current.filter((item) => item.id !== message.id));
    void channelRef.current?.send({ type: "broadcast", event: "unsend", payload: { id: message.id } });
    return false;
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    const typed = text.trim();
    if (!typed || chat.ended_at) return;
    // Enter plus a tap on Send, or a double tap, must never post the same message twice.
    const now = Date.now();
    if (lastSent.current.body === typed && now - lastSent.current.at < 1500) return;
    lastSent.current = { body: typed, at: now };
    const replyTo = reply && !pending.includes(reply.id) ? reply.id : null;
    const body = envelopeMode ? wrapEnvelope(typed) : typed;
    setError("");
    setText("");
    setReply(null);
    setEnvelopeMode(false);
    playTick();
    if (!(await post(body, replyTo))) {
      setText((current) => current || typed);
      setError("تعذر إرسال الرسالة. تحقق من اتصالك وحاول مجدداً.");
    }
  }

  // Game invites, accepts and declines are plain chat messages with a marker, like the envelope.
  async function sendControl(body: string) {
    if (chat.ended_at) return;
    if (!(await post(body, null))) setError("تعذر إرسال دعوة اللعبة. حاول مرة أخرى.");
  }

  function invite(game: GameInfo) {
    setGamesOpen(false);
    setSession(null);
    void sendControl(gameMessage("invite", game.id, Math.random().toString(36).slice(2, 10), GAME_BANK_VERSION));
  }

  function answer(round: number, choice: number, who = userId) {
    if (!session) return;
    setSession((current) => current ? withAnswer(current, round, who, choice) : current);
    void channelRef.current?.send({ type: "broadcast", event: "game", payload: { inviteId: session.inviteId, round, who, choice } });
  }

  const celebrate = useCallback(() => {
    playWin();
    setLocalWins((count) => {
      try { window.localStorage.setItem(WINS_KEY, String(count + 1)); } catch { /* private mode */ }
      return count + 1;
    });
  }, []);

  function changeText(value: string) {
    setText(value);
    // Tell the other person we are typing, at most once every 1.5 seconds.
    if (value && !chat.ended_at && Date.now() - typingSentAt.current > 1500) {
      typingSentAt.current = Date.now();
      void channelRef.current?.send({ type: "broadcast", event: "typing", payload: {} });
    }
  }

  // "افتح سالفة": drop a light conversation starter into the box, ready to edit or send.
  function openSalfa() {
    const [pick = 0] = pickUnused("salfa", SALFA_PROMPTS.length, 1);
    changeText(SALFA_PROMPTS[pick] ?? "");
    inputRef.current?.focus();
  }

  function toggleMute() {
    setMuted(!muted);
    setMutedState(!muted);
  }

  function startPress(id: string) {
    endPress();
    if (chat.ended_at) return;
    pressTimer.current = window.setTimeout(() => { longPressed.current = true; setPickerFor(id); }, 450);
  }
  function endPress() {
    if (pressTimer.current) window.clearTimeout(pressTimer.current);
    pressTimer.current = null;
  }

  async function react(message: DuoMessage, emoji: Reaction) {
    setPickerFor(null);
    if (chat.ended_at) return;
    const mine = reactions.find((item) => item.message_id === message.id && item.user_id === userId);
    const removed = mine?.emoji === emoji;
    const row: ReactionRow = { message_id: message.id, user_id: userId, emoji };
    setReactions((current) => applyReaction(current, row, removed));
    // The reaction reaches the other person over the live channel; saving it is best effort.
    void channelRef.current?.send({ type: "broadcast", event: "reaction", payload: { ...row, removed } });
    if (removed) await supabase.from("duo_reactions").delete().eq("message_id", message.id).eq("user_id", userId);
    else await supabase.from("duo_reactions").upsert(row, { onConflict: "message_id,user_id" });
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

  const status = chat.ended_at ? (reported ? "تم البلاغ والحظر." : "انتهت المحادثة.") : peerTyping ? "يكتب الآن..." : peerAway ? "غاب لحظة… ننتظره" : peerPresent ? "متصل الآن" : "بانتظار الاتصال";
  return <section className="chat-shell" aria-label="محادثة سولف">
    <header className="chat-header">
      <div className="peer-profile"><span className="peer-avatar" aria-hidden="true"><UserRound size={19} strokeWidth={1.7} /></span><div className="peer-info">
        <span className="peer-name" title={country ? `دولة الاتصال الخليجية: ${country}${nickname !== "متصل مجهول" ? ` — ${nickname}` : ""}` : peerName}>{peerName}</span>
        <div className="peer-meta-line"><strong className={`peer-status ${chat.ended_at ? "is-ended" : peerTyping ? "is-typing" : peerAway || !peerPresent ? "is-away" : ""}`} role="status"><i aria-hidden="true" />{status}</strong>{distance !== null && !chat.ended_at && !peerTyping && <span className="peer-distance">{distance < 1 ? "< 1 كم" : `~${distance} كم`}</span>}</div>
      </div></div>
      <div className="chat-actions">
        <button disabled={busy} aria-label="التالي" title="التالي" onClick={() => void nextChat()}><SkipForward size={17} /></button>
        {!chat.ended_at && <button className="report-action" aria-label="تبليغ" title="تبليغ" onClick={() => setConfirmReport(true)}><ShieldAlert size={17} /></button>}
        <button aria-label={muted ? "تشغيل الأصوات" : "كتم الأصوات"} aria-pressed={muted} title={muted ? "تشغيل الأصوات" : "كتم الأصوات"} onClick={toggleMute}>{muted ? <VolumeX size={17} /> : <Volume2 size={17} />}</button>
        </div>
      <button className="chat-end-glass" aria-label="إنهاء" title="إنهاء" disabled={Boolean(chat.ended_at)} onClick={() => void endChat()}><X size={19} strokeWidth={1.8} /></button>
    </header>

    {chat.ended_at && <div className="ended-panel">
      {chat.like_one && chat.like_two ? <div className="mutual-like"><Heart size={24} fill="currentColor" /><strong>كانت دردشة حلوة</strong><span>الإعجاب متبادل بينكما</span></div> : <><strong>كيف كانت الدردشة؟</strong><button className={(isFirst ? chat.like_one : chat.like_two) ? "liked" : ""} disabled={isFirst ? chat.like_one : chat.like_two} onClick={() => void likeChat()}>{(isFirst ? chat.like_one : chat.like_two) ? <Check size={18} /> : "👍"} أعجبتني الدردشة</button></>}
      <div className="ended-actions"><button onClick={() => void nextChat()}>شخص جديد <ArrowLeft size={17} /></button><button onClick={onExit}>العودة للرئيسية</button></div>
    </div>}

    <div className="messages" ref={messagesRef} aria-live="polite" onScroll={(event) => { const box = event.currentTarget; if (box.clientHeight !== listHeight.current) return; atBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80; if (atBottom.current && unread) setUnread(0); }} onClick={() => { if (longPressed.current) { longPressed.current = false; return; } if (pickerFor) setPickerFor(null); }}>
      {messages.map((message, index) => {
        const own = message.sender_id === userId;
        const before = messages[index - 1];
        const grouped = Boolean(before && before.sender_id === message.sender_id && !parseGameMessage(before.body));
        const control = parseGameMessage(message.body);
        if (control) {
          if (control.kind !== "invite") return null;
          const outcome = inviteOutcome.get(control.inviteId);
          const note = outcome ? (outcome.accepted ? "بدأت اللعبة 🎮" : outcome.by === message.sender_id ? "تم إلغاء الدعوة" : "تم تجاهل الدعوة") : chat.ended_at ? "انتهت المحادثة" : own ? "بانتظار موافقة الطرف الثاني..." : "";
          return <article key={message.id} className="message-row invite-row">
            <div className={`duo-card invite-card ${outcome || chat.ended_at ? "is-settled" : ""}`}>
              <span className="game-icon"><Gamepad2 size={20} strokeWidth={1.8} /></span>
              <div className="invite-text"><strong>{own ? `دعوة لعبة • ${control.game.name}` : `يدعوك تلعب: ${control.game.name}`}</strong>{note && <small role="status">{note}</small>}</div>
              {!outcome && !chat.ended_at && <div className="invite-actions">{own
                ? <button type="button" onClick={() => void sendControl(gameMessage("decline", control.game.id, control.inviteId))}>إلغاء</button>
                : <><button type="button" className="invite-accept" onClick={() => void sendControl(gameMessage("accept", control.game.id, control.inviteId, newGameData(control.game, control.data)))}>قبول وبدء اللعب</button><button type="button" onClick={() => void sendControl(gameMessage("decline", control.game.id, control.inviteId))}>تجاهل</button></>}</div>}
            </div>
          </article>;
        }
        const quoted = message.reply_to ? messages.find((item) => item.id === message.reply_to) : null;
        const messageReactions = reactions.filter((item) => item.message_id === message.id);
        const myReaction = messageReactions.find((item) => item.user_id === userId)?.emoji;
        return <article key={message.id} className={`message-row ${own ? "own" : "peer"} ${grouped ? "is-grouped" : ""}`} onPointerDown={(event) => setTouchStart(event.clientX)} onPointerUp={(event) => { if (touchStart !== null && Math.abs(event.clientX - touchStart) > 45) setReply(message); setTouchStart(null); }}>
          {isEnvelope(message.body) ? <div className="postal-wrap">
            <DuoPostalEnvelope text={envelopeText(message.body)} />
            <div className="postal-meta"><time dateTime={message.created_at}>{new Date(message.created_at).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" })}</time></div>
          </div> : <div className="message-bubble" onDoubleClick={() => { if (!chat.ended_at) setPickerFor(message.id); }} onPointerDown={() => startPress(message.id)} onPointerUp={endPress} onPointerLeave={endPress} onPointerCancel={endPress} onContextMenu={(event) => { if (longPressed.current) event.preventDefault(); }}>{quoted && <blockquote>{parseGameMessage(quoted.body) ? "🎮 دعوة لعبة" : previewText(quoted.body)}</blockquote>}<p>{message.body}</p><div className="message-foot"><time dateTime={message.created_at}>{new Date(message.created_at).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" })}</time>{own && (pending.includes(message.id) ? <Clock size={11} className="tick" aria-label="جارٍ الإرسال" /> : <Check size={12} className="tick" aria-label="أُرسلت" />)}{!chat.ended_at && <button aria-label="تفاعل مع الرسالة" aria-expanded={pickerFor === message.id} onClick={() => setPickerFor(pickerFor === message.id ? null : message.id)}><SmilePlus size={13} /></button>}<button aria-label="الرد على الرسالة" onClick={() => setReply(message)}><Reply size={13} /></button></div>
            {pickerFor === message.id && <div className="reaction-picker" role="group" aria-label="اختر تفاعلاً">{REACTIONS.map((emoji) => <button key={emoji} type="button" className={myReaction === emoji ? "selected" : ""} aria-pressed={myReaction === emoji} onClick={() => void react(message, emoji)}>{emoji}</button>)}</div>}
            {messageReactions.length > 0 && <div className="reaction-chips">{messageReactions.map((item) => <span key={item.user_id} className={item.user_id === userId ? "mine" : ""}>{item.emoji}</span>)}</div>}
          </div>}
        </article>;
      })}
      {peerTyping && !chat.ended_at && <div className="message-row peer typing-row" aria-hidden="true"><div className="message-bubble typing-bubble"><i /><i /><i /></div></div>}
    </div>

    {error && <p className="chat-error" role="alert">{error}</p>}
    {!chat.ended_at && <div className="composer-area">
      {unread > 0 && <button type="button" className="new-messages" onClick={toBottom}>رسائل جديدة <ChevronDown size={15} /></button>}
      {session && <DuoGameStage key={session.inviteId} game={session.game} rounds={session.rounds} inviterId={session.inviterId} userId={userId} peerId={peerId} answers={session.answers} onAnswer={answer} onWin={celebrate} onAgain={() => invite(session.game)} onClose={() => setSession(null)} />}
      {reply && <div className="reply-preview"><Reply size={15} /><span>{previewText(reply.body)}</span><button aria-label="إلغاء الرد" onClick={() => setReply(null)}><X size={15} /></button></div>}
      {envelopeMode && <div className="envelope-mode-pill" role="status">ظرف بريدي ✉️</div>}
      <form className="message-composer" onSubmit={(event) => void sendMessage(event)}>
        <button type="button" className={`games-button ${gamesOpen ? "active" : ""}`} aria-label="ألعاب وتحديات" aria-expanded={gamesOpen} onClick={() => { inputRef.current?.blur(); setGamesOpen(true); }}><Gamepad2 size={20} /></button>
        <button type="button" className={`envelope-toggle ${envelopeMode ? "active" : ""}`} aria-label="إرسال كظرف بريدي" aria-pressed={envelopeMode} onPointerDown={(event) => event.preventDefault()} onClick={() => setEnvelopeMode(!envelopeMode)}><Mail size={19} /></button>
        <button type="button" className="games-button salfa-button" aria-label="افتح سالفة" title="افتح سالفة" onPointerDown={(event) => event.preventDefault()} onClick={openSalfa}><Sparkles size={18} /></button>
        <input ref={inputRef} value={text} maxLength={1000} onChange={(event) => changeText(event.target.value)} placeholder={envelopeMode ? "اكتب رسالتك داخل الظرف..." : "اكتب رسالة…"} aria-label="نص الرسالة" autoComplete="off" enterKeyHint="send" />
        <button className="send-button" disabled={!text.trim()} aria-label="إرسال" onPointerDown={(event) => event.preventDefault()}><ArrowUp size={20} strokeWidth={2.4} /></button>
      </form>
    </div>}
    {gamesOpen && !chat.ended_at && <DuoGamesSheet wins={totalWins} onInvite={invite} onClose={() => setGamesOpen(false)} />}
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

function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}

function applyReaction(current: ReactionRow[], row: ReactionRow, removed: boolean) {
  const rest = current.filter((item) => !(item.message_id === row.message_id && item.user_id === row.user_id));
  return removed ? rest : [...rest, { message_id: row.message_id, user_id: row.user_id, emoji: row.emoji }];
}

function mergeMessages(current: DuoMessage[], rows: DuoMessage[]) {
  const byId = new Map(current.map((item) => [item.id, item]));
  for (const row of rows) byId.set(row.id, row);
  return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

function withAnswer(session: GameSession, round: number, who: string, choice: number): GameSession {
  return { ...session, answers: { ...session.answers, [round]: { ...session.answers[round], [who]: choice } } };
}
