# Threadline — build status

Last updated: 21 Nov 2026 · **Phase 2 (Design system and foundation): complete**

## How to run

```bash
cd mobile
npm install
npx expo start --web        # or: npx expo start  (Android / iOS via Expo dev build)
npm test                    # 28 domain + seed tests
npm run typecheck
```

SQL check (runs every migration in PGlite and tests the guards):

```bash
cd supabase && npm install && npm run validate
```

**Demo access (local mode).** On the login screen, use any 10-digit Indian mobile number with test code `123456`. You can also tap a demo person: Naina (new designer), Meher (repeat designer), Imran Prints (maker) or Ops. Tap the dark ribbon at the top at any time to open the developer menu, which has the demo switcher, the component gallery and a demo-data reset.

## What Phase 2 delivered

| Area | What exists | Where |
|---|---|---|
| App | Expo SDK 58, Expo Router, TypeScript strict, `src/` layout | `mobile/` |
| Tokens | 7 brand colours, 6 Material 3 tonal palettes, light and dark roles, type scale, 4-pt spacing, radius, elevation (incl. e-press), motion with a 300 ms cap and Reduce Motion support | `src/theme/tokens.ts` |
| Fonts | Young Serif, DM Sans, Roboto Mono (Google Fonts, bundled) | `src/theme/fonts.ts` |
| Icons | 175 Material Symbols Rounded glyphs (weight 400), generated as typed SVG paths, with filled variants for active tabs | `scripts/gen-icons.mjs` → `src/ui/icons/glyphs.ts` |
| Mascot | The 7 poses and the app-icon head, converted to vector from the brand PDF (exact colours, no redraw). Dark mode puts them on a cream disc; below 64 px they crop to the head | `src/ui/mascot/poses.ts`, `assets/mascot/*.svg` |
| Components | Text, Mono, Icon, Button (5 styles × 3 sizes; small can't commit; one-primary warning), IconButton, TextField, OtpInput, SearchBar (incl. offline), Chip/ChipGroup, Switch, Segmented, Radio, Check, Stepper, Screen, TopBar, SectionHeader, Card, ListRow, KeyValue, Badge, TrustChip (9 kinds), StatusPill, Avatar, AvatarStack, Toast (with Undo), BottomSheet, ConfirmDialog, EmptyState, ErrorState, Skeleton, Notice, Swatch, Mascot, Logo, TabBar, DemoRibbon | `src/ui/` · live at `/dev/gallery` |
| Domain rules | Fees (first-order waiver, repeat, managed, placeholders when undecided), staged releases tied to milestones, quote totals / completeness / brief-difference flags / position, order state machine (whose turn, legal transitions per actor), ledger balances, part acceptance, inspection window, cancellation, trust graph (people / friends of circle), vouch guardrails, vouched matching with honest fallback and narrowing diagnostics, data-only budget check | `src/domain/` |
| Settings | Every provisional value is configurable, with its status (open / guessed / proposed / prototype) and source note | `src/domain/settings.ts`, `supabase/migrations/0003_settings.sql` |
| Local backend | Persistent table store (AsyncStorage / localStorage), atomic commits, realistic demo seed (16 makers, 6 designers, 5 circles, 8 vouches, 10 materials, 12 posts, 5 orders with consistent sandbox ledgers) | `src/data/local/` |
| Auth | Phone OTP (validation, 10-minute expiry, 5 attempts with a persisted count, 30 s resend cooldown), labelled test code, role selection, one account with several profiles, profile switching, sign-out with confirmation, demo sign-in | `src/data/api/auth.ts`, `src/app/{welcome,login,otp,role}.tsx` |
| Navigation | Role guards with `Stack.Protected`. Designer tabs: Home · Discover · Make · Circles · My Book (navy stripe). Maker tabs: Home · Requests · Orders · Payments · Profile (teal stripe). Ops route for ops/pm/admin only. Account, notifications and developer menu | `src/app/` |
| Working screens | Welcome, login, OTP, role, designer Home (greeting, fee-waiver badge, Needs you), maker Home (verification chip, Needs you, capacity meter), notifications centre (filter, mark read, mark all), account (profiles, switch, theme, log out), developer menu, component gallery | |
| Supabase | Schema (47 tables, enums, indexes, append-only ledger and audit log), RLS on every table (86 policies), public views without private columns, 4 storage buckets with path policies, integrity triggers (no self-vouch, order-backed vouches need a completed order, reviews only from orders, no self-quote, no sponsored match reason) | `supabase/migrations/` |

## Verified

- **Unit tests (28).** Fees and the 30/30/40 split (₹20,160 → 6,048 / 6,048 / 8,064), quote maths and flags, state-machine permissions, ledger invariants, network tiers and fallback, self-vouch / duplicate / limit, and the budget check refusing to invent prices. Seed invariants: no negative balances, order-backed vouches tied to real closed orders, no self-vouches, Verified only with passed checks, everything flagged demo or test.
- **SQL.** All migrations run on Postgres (PGlite). RLS is on for every table. The triggers block self-vouching, order-backed vouches without an order, reviews without an order, and duplicate vouches.
- **In the browser (Expo web, 375×812):**
  - The full new-user path works: welcome → invalid number error → wrong code (attempt count persists) → test code → role → designer Home.
  - The session survives a reload.
  - Demo maker Home shows real Needs-you items, the unread badge and the capacity meter.
  - The gallery works in dark mode, including the mascot on its cream disc.
- **Not verified on a physical Android or iOS device.** This machine has no Xcode or Android tooling. Run `npx expo start` with a development build to check on a phone.

## Deviations from the Phase 1 plan (and why)

1. **One Expo app with layered `src/` folders instead of npm workspaces.** `src/domain` is pure TypeScript with no React Native imports, so Edge Functions can import it unchanged, and Metro and monorepo setup risk are avoided.
2. **AsyncStorage table store instead of expo-sqlite** for local mode. It works identically on Android, iOS and web, and SQLite on web needs special headers. The data shape mirrors the SQL schema.
3. **Icons as generated SVG paths** instead of the Material Symbols font. The npm font ships only woff2, which Android can't load reliably.
4. **Mascot converted from the PDF vectors** (decision D2 default). If you later export SVGs from Figma, drop them into `assets/mascot/` and re-run the converter step.
5. **No stock photography yet** (D3). Image wells draw fabric-coloured textile swatches labelled "Demo image", so nothing is mistaken for a maker's real work.

## Not done yet (by phase)

- **Phase 3 — Designer.** Onboarding steps and vouch seeding, Discover (search, filters, work feed, materials, map), brief builder and budget check, shortlist, waiting, quote compare, trial sample, book and pay (sandbox), Order Thread, inspection, problems and disputes, change and cancel, My Book, reorder, Circles, Messages. These tabs currently show an honest "being built in Phase 3" panel.
- **Phase 4 — Maker.** Onboarding and verification submission, Requests and the structured quote builder, Orders (confirm, stage updates, samples, delays, dispatch), Payments, Profile and Growth.
- **Phase 5 — Ops.** Verification queue, order monitor, Managed flow (12 steps), disputes and decisions, payouts, settings editor, reports, audit log.
- **Phase 6 — Integration.** Supabase adapter (Auth phone OTP via an SMS provider, Google OAuth, Storage uploads, Realtime, Edge Functions importing `src/domain`), Maestro end-to-end flows, accessibility pass, Android performance pass, app icon PNGs generated from the head SVG.

## Known issues

- On web, React logs a development-only warning about `accessibilityElementsHidden` / `importantForAccessibility` coming from a dependency (not our code). It has no effect on users.
- `npx expo lint` has not been set up yet (it installs an ESLint config on first run).
