<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->
## Duo architecture
- Keep the initial RTL landing in src/routes/index.tsx; use semantic glass/ambient tokens in src/styles.css to keep both themes consistent.
- Resolve device theme after hydration, and keep user theme overrides in React state to avoid SSR mismatches.
- Home-screen support is manifest-only; no service worker, because live chat is online-only.
- Never authorize owner controls in browser code or put the passcode in the repo; the database compares it (duo_owner_login) and opens a one-hour owner session that owner RPCs check.
- Do not fabricate presence or enter a simulated match while the live service is disconnected.
- Backend is the owner's own Supabase project, never Lovable Cloud: the browser client is src/lib/duo-supabase.ts and every call goes through src/lib/duo-api.ts, not src/integrations/supabase/*. Only the publishable key exists, so there is no service role.
- Every database change goes into db/duo-supabase.sql (idempotent, full script) for the owner to run by hand; do not use the migration tool for Duo data.
- No createServerFn for Duo: the owner hosts outside Lovable, where server functions failed, so the browser calls Supabase RPCs directly.
- Matching, envelopes and owner actions are SECURITY DEFINER functions that enforce the rules themselves: the country gate reads the cf-ipcountry request header in the database (unknown country is allowed), owner tools need an owner session (passcode hash in duo_private.config).
- Chat messages are temporary: a database trigger deletes them when a chat ends, so the UI must not refetch messages for an ended chat.
- Typing, reaction and game-answer updates travel as broadcast events on the chat's realtime channel; saving a reaction to duo_reactions is best effort, because the table only accepts some emoji and the owner wants no table changes.
- Games use no tables: invite, accept and decline are chat messages with a marker (src/lib/duo-games.ts), and the accept message carries the question picks and seed so both phones build the same rounds; duo_games is no longer written.
- DuoChatRoom is keyed by chat id so every new chat remounts it and drops its channel and timers; a missing peer ends the chat only after the away grace period, so pagehide ends it only when the page is not kept in the back-forward cache.
- Sounds are generated in src/lib/duo-sound.ts with Web Audio (no audio files) and obey the mute flag in localStorage.
- Theme tokens that change with wave or dark mode are registered with @property in src/styles.css so they can transition; a new wave needs rules for .duo-app and .duo-dialog, light and dark.
- On phones .duo-app height follows --app-height, set from window.visualViewport in src/routes/index.tsx, because iPhone Safari does not resize the page for the keyboard.
