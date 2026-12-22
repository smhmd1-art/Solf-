export const REACTIONS = ["❤️", "😂", "🔥", "👍", "😮"] as const;
export type Reaction = (typeof REACTIONS)[number];
export type MatchPreference = "all" | "near" | "far";
export const ICEBREAKERS = [
  "وش الشي البسيط اللي يعدّل مزاجك؟", "لو عندك يوم إجازة بدون التزامات، وش بتسوي؟",
  "وش آخر شيء ضحّكك من قلب؟", "قهوة ولا شاي؟ وليه؟", "مكان ودّك تزوره مرة ثانية؟",
  "وش أكلة ما تملّ منها؟", "لو تتعلم مهارة جديدة، وش تختار؟", "أجمل نصيحة سمعتها؟",
  "وش أغنية أو كتاب عالق في بالك؟", "وش أكثر شيء تحبه في مدينتك؟",
];
export function dailyQuestion(date = new Date()) {
  const day = Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86400000);
  return ICEBREAKERS[day % ICEBREAKERS.length] ?? ICEBREAKERS[0]!;
}
export function chatDistance(a: number | null, b: number | null, c: number | null, d: number | null, calculate: (a: number, b: number, c: number, d: number) => number) {
  return a === null || b === null || c === null || d === null ? null : calculate(a, b, c, d);
}
export function nicknameLabel(value?: string | null) { return value?.trim().slice(0, 20) || "متصل مجهول"; }
export function peerIsStale(lastSeen: string, now: number) { return now - Date.parse(lastSeen) > 35000; }
export function rankCandidates<T extends { id: string; distance: number | null }>(rows: T[], preference: MatchPreference) {
  return [...rows].sort((a, b) => preference === "all" ? 0 : a.distance === null ? b.distance === null ? 0 : 1 : b.distance === null ? -1 : preference === "near" ? a.distance - b.distance : b.distance - a.distance);
}
export const COUNTRY_LABELS: Record<string, string> = { SA: "السعودية 🇸🇦", AE: "الإمارات 🇦🇪", QA: "قطر 🇶🇦", KW: "الكويت 🇰🇼", BH: "البحرين 🇧🇭", OM: "عُمان 🇴🇲" };
export type DuoEnvelope = { id: string; body: string; country_code: string; created_at: string };
export type DuoSettings = { id?: number; announcement: string; maintenance: boolean; group_enabled?: boolean; updated_at?: string };
export type OwnerSnapshot = { active_chats: number; queued: number; active_duo?: number; active_groups?: number; group_queued?: number; open_reports?: number; weekly?: {day: string; total: number}[]; reports: { id: string; reason: string; created_at: string; reviewed_at?: string | null }[]; envelopes: DuoEnvelope[]; suggestions: DuoSuggestion[]; settings: DuoSettings };
export type DuoSuggestion = { id: string; body: string; created_at: string };
export const SUGGESTION_MAX = 300;
export const PREFERENCE_OPTIONS: { id: MatchPreference; label: string }[] = [
  { id: "all", label: "الكل" },
  { id: "near", label: "القريب مني" },
  { id: "far", label: "البعيد عني" },
];
