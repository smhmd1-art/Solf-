# سولف | Solf

[![MIT License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Live app](https://img.shields.io/badge/demo-solf--sa.vercel.app-0D9488.svg)](https://solf-sa.vercel.app)

**Arabic-first, open-source anonymous chat and interactive conversation games for the Gulf region.**

[Open Solf](https://solf-sa.vercel.app) · [Report an issue](https://github.com/smhmd1-art/Solf-/issues)

[![CI](https://github.com/smhmd1-art/Solf-/actions/workflows/ci.yml/badge.svg)](https://github.com/smhmd1-art/Solf-/actions/workflows/ci.yml)

## Features

| Feature | What it does |
| --- | --- |
| Anonymous conversations | Real-time one-to-one chat plus three-, four- and six-person matching experiences. |
| Postal envelopes | Send a message inside an interactive sealed envelope that the recipient taps to reveal. The seal is a visual interaction, not encryption. |
| Gulf cities and dialects | Cultural quizzes about familiar places and everyday Gulf Arabic expressions. |
| Icebreaker games | 18 games including playful compatibility, prediction, word guessing, proverbs, trivia and rock-paper-scissors. Night-time conversation starters rotate automatically. |
| Arabic-first interface | RTL layout, mobile-oriented chat, selectable color themes and light/dark modes. |
| Safety controls | Reporting, blocking and moderation controls. |

Screenshots of the current release can be added under `docs/screenshots/`. Use synthetic conversations only; never publish private messages, identifiers or owner credentials.

## عن سولف

سولف منصة عربية مفتوحة المصدر للسوالف المجهولة، موجهة لمستخدمي الخليج. توفر محادثات ثنائية وثلاثية ورباعية وسداسية، ورسائل على هيئة ظروف تفاعلية، وألعاب وتحديات تساعد على فتح السوالف، مثل تحدي المدن واللهجات.

الواجهة تدعم اتجاه الكتابة من اليمين إلى اليسار، وتصميمًا ملائمًا للجوال، مع خيارات الألوان والإبلاغ والحظر. نرحب بالمساهمات التي تحسن جودة المحتوى العربي وتجربة الاستخدام والأمان.

## Project structure

- `src/routes/` — TanStack routes and landing experience.
- `src/components/` — chat rooms, interactive envelopes, games, and reusable UI.
- `src/lib/` — matching/API helpers, game protocol and envelope logic.
- `src/data/` — Gulf Arabic content and versioned game banks.
- `src/test/` — Vitest unit and UI tests.
- `db/duo-supabase.sql` — baseline Supabase SQL.
- `db/solf-group-size.sql` — additive three/four-person matching update for an existing group-enabled database.
- `public/` — static icons and web manifest.

Legacy database RPCs, table names, storage keys and message protocols retain their original identifiers for backward compatibility.

## Local development

The project uses React, TypeScript, TanStack Start, Tailwind CSS, Supabase and Vercel. The committed dependency lockfile is for Bun.

```sh
git clone https://github.com/smhmd1-art/Solf-.git
cd Solf-
bun install --frozen-lockfile
bun run dev
```

You can also use Node.js with npm (`npm install`, then `npm run dev`); the Bun lockfile is the reproducible installation path.

For backend development use an **isolated Supabase project**, enable anonymous authentication, and configure your local copy of `src/lib/solf-supabase.ts` with its project URL and publishable key. Do not run tests against the live service or commit local credentials. The SQL in this repository is a baseline; the live deployment also has newer database changes (including the baseline group/travel schema) which still need to be captured as reproducible migrations before full self-hosting parity.

### Checks

```sh
bun run test
bun run lint
bun run build
```

The unit and UI tests exercise game rounds, envelope previews, basic matching responses and routing without requiring production user data. Database authorization and realtime behavior require separate integration tests on an isolated database.

## Contributing

1. Open an issue to discuss a bug or improvement.
2. Make focused changes on a branch and add tests for affected behavior.
3. Run the checks above and open a pull request describing the changes and test results.

Keep Arabic copy natural, preserve RTL and mobile accessibility, and use fictional data in examples. See [AGENTS.md](AGENTS.md) for coding and verification guidance. Do not publish personal information or private conversation excerpts in issues.

## License

[MIT](LICENSE).

## Persistent rooms / القروبات الدائمة
Public interest rooms and invite-only friends/private rooms use anonymous Supabase sessions. Creators can choose a shared icebreaker, pin an envelope, and remove disruptive members. Groups retain only their latest 100 messages. The invite code is stored as a hash on the server; do not share private invitations publicly. Apply `db/solf-persistent-rooms.sql` after the Gulf access migration.

Room creators can also choose message expiry (24 hours, 7 days, 30 days, or the last 100 only); scheduled cleanup retains room memberships. Apply `db/solf-room-message-expiry.sql` after the persistent rooms migration. Public rooms default to last 100.
