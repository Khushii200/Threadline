# Threadline

A trust-based fashion production platform: designers find makers through people they know, compare structured quotes, pay into protected payment and track every stage of production; makers get matched requests, quote, fulfil and get paid in stages.

> **Demo build.** Everything runs on a local demo backend in your browser. All people, quotes and orders are fictional, and **no real money moves**. The test login code is `123456`.

## Repository

| Folder | What it is |
|---|---|
| `mobile/` | The app: Expo (React Native + TypeScript), Expo Router. Runs on Android, iOS and web. |
| `mobile/src/domain/` | Business rules in plain TypeScript (fees, staged payments, quotes, order states, trust, matching, budget check), with unit tests. |
| `supabase/` | Postgres schema, row-level security and settings for the Supabase backend. |
| `docs/` | Phase 1 plan and current build status. |

## Run it locally

```bash
cd mobile
npm install
npx expo start --web
```

Then sign in with any 10-digit Indian mobile number and code `123456`, or tap a demo person on the login screen (Naina, Meher, Imran Prints, Ops). Tap the dark ribbon at the top to open the developer menu.

## Checks

```bash
cd mobile && npm run typecheck && npm test
cd supabase && npm install && npm run validate
```

## Web preview

**Live demo:** https://khushii200.github.io/Threadline/

Every push to `main` builds the web app and publishes it to GitHub Pages (`.github/workflows/deploy-web.yml`). Each visitor gets their own demo data, stored in their browser.

## Status

See [docs/STATUS.md](docs/STATUS.md) for what is built, what was verified, and what comes next.
