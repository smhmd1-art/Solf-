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
## Solf architecture (legacy database identifiers retained)
- Keep the initial RTL landing in src/routes/index.tsx; use semantic glass/ambient tokens in src/styles.css to keep both themes consistent.
- Resolve device theme after hydration, and keep user theme overrides in React state to avoid SSR mismatches.
- Home-screen support is manifest-only; no service worker, because live chat is online-only.
- Never authorize owner controls in browser code or put the passcode in the repo; the database compares it (duo_owner_login) and opens a one-hour owner session that owner RPCs check.
- Do not fabricate presence or enter a simulated match while the live service is disconnected.
- Backend is the owner's own Supabase project, never Lovable Cloud: the browser client is src/lib/solf-supabase.ts and every call goes through src/lib/solf-api.ts, not src/integrations/supabase/*. Only the publishable key exists, so there is no service role.
- Every database change goes into db/duo-supabase.sql (idempotent, full script) for the owner to run by hand; do not use the migration tool for Solf data.
- No createServerFn for Solf: the owner hosts outside Lovable, where server functions failed, so the browser calls Supabase RPCs directly.
- Matching, envelopes and owner actions are SECURITY DEFINER functions that enforce the rules themselves: the country gate is enforced in the database; do not weaken it or infer nationality from connection country, owner tools need an owner session (passcode hash in duo_private.config).
- Chat messages are temporary: a database trigger deletes them when a chat ends, so the UI must not refetch messages for an ended chat.
- Typing, reaction and game-answer updates travel as broadcast events on the chat's realtime channel; saving a reaction to duo_reactions is best effort, because the table only accepts some emoji and the owner wants no table changes.
- Games use no tables: invite, accept and decline are chat messages with a marker (src/lib/solf-games.ts), and the accept message carries the question picks and seed so both phones build the same rounds; duo_games is no longer written.
- DuoChatRoom is keyed by chat id so every new chat remounts it and drops its channel and timers; a missing peer ends the chat only after the away grace period, so pagehide ends it only when the page is not kept in the back-forward cache.
- Sounds are generated in src/lib/solf-sound.ts with Web Audio (no audio files) and obey the mute flag in localStorage.
- Theme tokens that change with wave or dark mode are registered with @property in src/styles.css so they can transition; a new wave needs rules for .duo-app and .duo-dialog, light and dark.
- On phones .duo-app height follows --app-height, set from window.visualViewport in src/routes/index.tsx, because iPhone Safari does not resize the page for the keyboard.

## Project structure and development

- `src/routes/`: TanStack Start routes and main RTL entry.
- `src/components/`: chat, four-person room, games, envelope UI, and shared controls.
- `src/lib/`: RPC wrappers, Supabase browser client, envelope and game protocol, matching helpers.
- `src/data/`: versioned question banks; preserve existing indices and protocol compatibility for older clients.
- `src/test/`: Vitest unit/UI tests with jsdom and Testing Library.
- `db/duo-supabase.sql`: baseline SQL, not yet a complete reproduction of the live group/travel migrations.
- `public/`: static assets and web manifest.

Use `bun install --frozen-lockfile` with the committed lockfile; `npm install` is an alternative for local use. Run `bun run dev` / `npm run dev` for development, `bun run test` / `npm test` for Vitest, `bun run lint` / `npm run lint` for lint, and `bun run build` / `npm run build` for production build verification. Do not report checks as passing unless actually run.

## Contribution conventions

- Keep public-facing Arabic concise and natural in a broadly understandable Gulf dialect. Preserve RTL, accessible names, keyboard navigation, focus management, safe-area padding and responsive layouts.
- Prefer deterministic tests for question selection, answer indices and scoring; use synthetic data and mock the backend. Never invoke the live matching queue, owner endpoints or production database in automated tests.
- Test envelope previews for content disclosure, matching refusal/error states, and new-session cleanup when changing those features.
- Treat chat content and user-supplied input as untrusted. Keep enforcement in database authorization and appropriate row-level security; client visibility is not an access-control boundary. Never log private messages, precise location, session tokens or credentials.
- Use a separate Supabase project for integration tests. Do not execute database changes on the live project without maintainer approval. Capture and review schema changes before deployment.
- Use focused commits and describe meaningful changes and actual verification results. Keep the published repository URL and default branch stable.

## Persistent Solf rooms
- `db/solf-persistent-rooms.sql` adds isolated, server-authorized groups; apply once after the existing Gulf-access migration. Keep legacy database, CSS, storage and wire identifiers for compatibility.
- `src/lib/solf-rooms.ts` is the persistent room RPC boundary. Never expose auth IDs or store raw codes in the database. The browser stores invite codes only for creators; group memberships are server-verified. Preserve RTL and existing theme tokens.
- Private and friends rooms have no fixed member cap; messages retain the latest 100 per room. Test with `bun run test` and `bun run build` before merging.

- `db/solf-room-message-expiry.sql` adds creator-controlled message retention and a 15-minute cron cleanup; never delete the room or membership during message expiry.
