import { supabase } from "./duo-supabase";
import type { MatchPreference, OwnerSnapshot } from "./duo-upgrades";

// Every call goes straight from the browser to the owner's Supabase project. The database
// functions do the checking (country, maintenance, owner session), so nothing here is trusted.
export type JoinResult = { status: "matched"; chatId: string } | { status: "waiting" } | { status: "blocked" | "maintenance" | "error" };

export function joinFailure(message: string | undefined): "blocked" | "maintenance" | "error" {
  if (message?.includes("duo_country_blocked")) return "blocked";
  if (message?.includes("Maintenance")) return "maintenance";
  return "error";
}

export async function joinDuoQueue(input: { latitude: number | null; longitude: number | null; nickname: string; preference: MatchPreference }): Promise<JoinResult> {
  const { data, error } = await supabase.rpc("duo_join_queue_v2", {
    p_city: null,
    p_lat: input.latitude,
    p_lng: input.longitude,
    p_nickname: input.nickname.trim().slice(0, 20),
    p_preference: input.preference,
  });
  if (error) {
    console.error("Duo matchmaking failed", error.message);
    return { status: joinFailure(error.message) };
  }
  return data ? { status: "matched", chatId: data as string } : { status: "waiting" };
}

export type OwnerLogin = "verified" | "denied" | "unavailable";

// The passcode is compared inside the database; a match opens a one-hour owner session there.
export async function duoOwnerLogin(passcode: string): Promise<OwnerLogin> {
  const { data, error } = await supabase.rpc("duo_owner_login", { p_passcode: passcode });
  if (error) {
    console.error("Duo owner sign-in failed", error.message);
    return "unavailable";
  }
  return data === true ? "verified" : "denied";
}

export async function duoOwnerLogout() {
  await supabase.rpc("duo_owner_logout");
}

export async function duoAccess() {
  const {data,error}=await supabase.rpc("duo_access_allowed");
  if(error) throw error;
  return data===true;
}

export type OwnerActionName = "resolve_report" | "reopen_report" | "read" | "announcement" | "maintenance" | "hide_envelope" | "delete_suggestion";

export async function duoOwnerAction(action: OwnerActionName, value = ""): Promise<OwnerSnapshot | null> {
  const { data, error } = await supabase.rpc("duo_owner_action", { p_action: action, p_value: value });
  if (error) {
    console.error("Duo owner action failed", error.message);
    return null;
  }
  return data as OwnerSnapshot;
}

export async function sendDuoEnvelope(body: string): Promise<{ ok: boolean; reason: "" | "country" | "setup" }> {
  const { error } = await supabase.rpc("duo_send_envelope", { p_body: body.trim().slice(0, 140) });
  if (!error) return { ok: true, reason: "" };
  return { ok: false, reason: joinFailure(error.message) === "blocked" ? "country" : "setup" };
}
