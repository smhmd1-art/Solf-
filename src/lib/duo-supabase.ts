import { createClient } from "@supabase/supabase-js";

// The owner's own Supabase project (not Lovable Cloud). These are public browser credentials:
// row-level security and server-verified checks protect the data. Never add a service-role key here.
export const DUO_SUPABASE_URL = "https://ipdigxeqqzwetlvxddpk.supabase.co";
export const DUO_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_jCA9zXqpZ5ISgH9vCbqbXw_qvvoLsn6";

function createDuoClient() {
  return createClient(DUO_SUPABASE_URL, DUO_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
}

let client: ReturnType<typeof createDuoClient> | undefined;
// Created on first use so nothing touches browser storage while the page renders on the server.
export const supabase = new Proxy({} as ReturnType<typeof createDuoClient>, {
  get(_, prop, receiver) {
    if (!client) client = createDuoClient();
    return Reflect.get(client, prop, receiver);
  },
});

// Duo has no accounts: each visitor gets an anonymous session that row-level security keys on.
export async function requireAnonymousUser() {
  const { data: sessionData } = await supabase.auth.getSession();
  if (sessionData.session?.user) return sessionData.session.user;

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  if (!data.user) throw new Error("Anonymous sign-in did not return a user");
  return data.user;
}
