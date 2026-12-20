import { createClient } from "@supabase/supabase-js";

// The owner's own Supabase project (not Lovable Cloud). These are public browser credentials:
// row-level security and server-verified checks protect the data. Never add a service-role key here.
export const DUO_SUPABASE_URL = "https://eoxdpyngzvxmtomhnzhc.supabase.co";
export const DUO_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_FB7Wdcj163SORX_gBh0gxg_mc5AE32K";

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
let pendingLogin: ReturnType<typeof getAnonymousUser> | undefined;
export function requireAnonymousUser() {
  if (!pendingLogin) pendingLogin = getAnonymousUser().finally(() => { pendingLogin = undefined; });
  return pendingLogin;
}
async function getAnonymousUser() {
  const { data: sessionData } = await supabase.auth.getSession();
  if (sessionData.session?.user) return sessionData.session.user;

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  if (!data.user) throw new Error("Anonymous sign-in did not return a user");
  return data.user;
}
