# Threadline — build status

Last updated: 28 Nov 2026 · **Phase 4 complete; makers moved to WhatsApp** · Live demo: https://khushii200.github.io/Threadline/

## How to run

```bash
cd mobile
npm install
npx expo start --web        # or: npx expo start  (Android / iOS via Expo dev build)
npm test                    # 39 tests: domain rules, seed invariants, designer journey, cross-role maker journey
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

## Makers use Threadline on WhatsApp (28 Nov 2026)

Decision: makers do not install an app. Everything reaches them on WhatsApp and they reply with buttons, lists, numbers, text and photos. The maker app screens (tabs, onboarding, request card, quote builder, order actions) were removed; the commands behind them are unchanged and now driven by the WhatsApp assistant.

| Part | What it does |
|---|---|
| Assistant (`src/data/whatsapp/bot.ts`) | Onboarding in chat (name, claim an invited page with its vouch, business, type, crafts, city, MOQ, lead time, price range, capacity, fabric sourcing, 3+ work photos, UPI) → page live as **New**; menu (requests, orders, payments, post work, your page, ask the team); request card with why it reached you; quote one question at a time with "you receive, in full" and the landed price against the budget, or accept at budget; ask and decline (never shown to the designer); every order step (confirm or turn down, count fabric, sample photos, start the run, updates, quality check, packed count, dispatch, post a delay, reply to a problem, price a change); replies to designer messages; verification documents; payout change with a one-time code. Old buttons for finished steps say where the order is instead of acting. |
| Outbound (`src/data/whatsapp/outbound.ts`) | Every notification addressed to a maker becomes a WhatsApp message in the same transaction, with buttons for the maker’s next step. Added maker notifications for fabric sent, sample approved and new date accepted. |
| WhatsApp limits (`src/data/whatsapp/model.ts`) | Messages are built within the Cloud API limits (3 buttons of ≤20 characters, lists of ≤10 rows) and `toCloudApi()` produces the exact request bodies. Business-initiated messages carry a template name (needed outside WhatsApp’s 24-hour window). |
| Demo chat screen (`/wa`) | WhatsApp-style chat for previewing the channel, clearly labelled as a demo; nothing is sent to WhatsApp. The maker door on the welcome screen and maker demo accounts open it. Designers see “runs this order on WhatsApp” on the Order Thread. |

**To go live on real WhatsApp** (Phase 6, needs you): a Meta Business account and WhatsApp Business number, message templates approved by Meta for each business-initiated event, and a webhook (Supabase Edge Function) that passes incoming messages to the assistant and sends its replies with `toCloudApi()`. Questions sent with “Ask the Threadline team” are stored in the audit log until the Ops inbox exists (Phase 5).

**Verified:** 46 automated tests, including onboarding entirely in chat, claiming an invited page, a whole order from request to dispatch with the maker only tapping and typing in chat, replying to a designer, declining, stale buttons, and every message checked against WhatsApp’s limits. Clicked through in the browser: new maker sign-up lands in the chat, typing, buttons and lists, confirming an order as Imran, with no console errors.

## What Phase 4 delivered (maker / Partner app, since replaced by WhatsApp)

| Area | What works |
|---|---|
| Onboarding | 7 steps: business name and type chosen by pictures, crafts and products, location and contact, order terms (MOQ, lead time, price range per piece or metre, monthly capacity, fabric sourcing), at least 3 photos of real work, UPI or bank payout, verification documents. Save and finish later. Publishes with a **New** label; Verified is never automatic. |
| Claim a page | A maker whose phone matches a page a designer started (an outside vouch) is offered that page, with the vouch, and claims it as New. |
| Verification | ID, business proof and GST upload (≤10 MB, private to the maker and Ops). Status moves New → In progress when ID and business proof are in; only Ops can verify (Phase 5). |
| Home | Verification nudge, Needs you, new requests, active orders sorted by due date with whose turn it is, capacity meter, payments summary, growth snapshot with a tip. |
| Requests | Inbox by New / Asked / Quoted / Won / Not chosen with counts. Request card with photos, quantity and sizes, budget, deadline, fabric, spec, tech pack, the real connection ("In Meher’s circle. Meher vouched for you"), why it reached you, and the last price on reorders. Opening marks it "opened" for the designer. |
| Quote builder | Price per piece, fabric (when sourcing), sample, delivery, up to 3 other charges, GST, the 8 standard inclusions, days, minimum, note; live total ("you receive, in full") and landed per piece vs her budget; "Accept at budget" pre-fills a full quote at her target. Resending replaces the earlier quote. |
| Ask / decline | Questions go to the designer and answers show on the card. Declines need a reason and are never shown to the designer. |
| Orders | List by Active / Your turn / Done. Order Thread action card for every stage: confirm or turn down, count fabric (flags shortfalls), start and post the sample (photos required), revise after corrections, start the run, post updates with photos, quality check, packed count, dispatch with courier and tracking (count must match), post a delay (must move the date later), reply to a problem, price a change. The maker’s own money panel shows the full quote and each stage’s release. |
| Payments | Earned, on the way, still to come, advances; frozen amounts explained; upcoming by order; payouts with "reaches you by" dates; all ledger activity; payout account with a one-time code to change it; monthly statement via the share sheet. The platform fee never appears as the maker’s money. |
| Profile and growth | Order terms editing, photos, posts (product, swatch, process; photo required; reaches followers), vouches, share to WhatsApp, public page; growth stats (views, requests, quotes, won, completed, followers, rating) and tips from real gaps; Boost shown as "coming later", never in vouched shortlists. |
| Public maker page | `/m/<slug>`, no login: work, terms, vouches labelled order-backed or outside Threadline; no phone, payout or documents. |

**Verified in Phase 4:** 39 automated tests, including a cross-role loop on one database (designer sends → maker opens, asks, quotes at budget → another maker declines and stays invisible → designer answers and books → maker confirms, counts fabric, samples, is blocked from starting before approval, posts updates, is blocked from an earlier "delay" and a short dispatch → delivery accepted → the maker received the full quote and never sees the fee), plus onboarding rules, claiming, private data kept off the public page, payout changes needing a code, and posts reaching followers. Clicked through as Imran in the browser: home, request card, accept-at-budget quote, confirm order, fabric count with shortfall warning, requests, payments, profile, public page, with no app errors.

**Bugs found and fixed in Phase 4:** Order Thread copy written for the designer when a maker views it ("you get a full refund", "Your turn" on the designer’s step); seed briefs with size splits that did not add up; an ended session showing "Try again" instead of returning to welcome; deep-linked pages with nowhere to go back to; a budget quote at ₹266.66 a piece (now whole rupees).

## What Phase 3 delivered (designer experience)

| Area | What works |
|---|---|
| Onboarding | 8 steps (name, intent, what you make, crafts and materials, city, cohort code, suggested circles, vouch seeding). Everything after your name can be skipped; progress saves. New designers are routed here first. |
| Vouching | Vouch a maker on Threadline, or invite one who is not (creates an unclaimed page). Labelled "worked together outside Threadline" until an order together makes it order-backed. Blocks self-vouching, duplicates and over-limit outside vouches. |
| Home | Start a brief, Needs you (opens the right screen), projects, orders in production with whose turn it is, circle recommendations, new work from followed makers, Circle Pulse, recently viewed, saved, guides. |
| Discover | Maker search with filters (craft, city, MOQ, price, lead time, fabric), sorting, "vouched by my network" with an honest empty-network fallback; Work feed (like, save, follow, Made With tags); materials library with swatch requests; craft-cluster map drawn from real coordinates. |
| Maker profile | Trust summary, working terms, portfolio, vouches split by order-backed vs outside and by relation to you, order-only reviews, verification checks, follow, save, ask a question, request a quote. Phone hidden until booking. |
| Messages | Pre-booking chat with phone numbers blocked until booking; order conversations; read state. |
| Brief builder | 7 short steps, autosaved draft, reference images and tech pack upload (≤10 MB), size split check, optional data-only budget check, fabric-supply choice, run mode. |
| Shortlist | 3 to 5 makers ranked network → friends of circles → Verified, each labelled why, with fit and misfit lines; requires the craft to match; tells you what is narrowing the search. |
| Quotes | Waiting state, maker questions with answers, widen-search after the window, like-for-like comparison of up to 3 (price, production, fabric, sample, delivery, other, GST, total, landed per piece, MOQ, lead, validity), incomplete and off-brief flags, best fit with the reason. Declined makers never appear. |
| Book and pay | Summary where the maker receives the full quote and the fee is separate (first order waived, repeat lower, undecided fees labelled as test values), staged release schedule with optional advance, protected-payment explanation, sandbox UPI / card / net banking, GSTIN check, failure state that takes no money. |
| Order Thread | Who acts next, 11-step timeline, every stage update, fabric sent, sample approve / request changes (one free revision), delay accept / cancel unstarted part, change request priced by the maker, delivery, protected-payment panel with the full ledger, notes, cancel with a provisional refund preview, review and order-backed vouch, close, reorder. |
| Inspection and problems | Accept all, or accept the good pieces and report the rest in one step (photos required); only the disputed value is frozen; maker reply; accept fix / refund / ask Threadline; fixed pieces release the frozen amount. |
| My Book and reorder | Saved makers with last price, quantity, lead time, acceptance and notes; orders and quote records; materials, saved work and circle answers; boards and notes; one-tap reorder with a prefilled brief sent straight to the same maker at the lower repeat fee. |
| Circles | My circles, suggested circles with reasons, join by code, invite via share sheet, vouch feed, ask the circle, answers, save answers to My Book, members, makers the circle vouches for, leave. |
| Demo controls | Until the Partner app (Phase 4), labelled buttons act as the maker using the maker's real commands, so every rule and payment step applies. Local demo only. |

**Verified in Phase 3:** 33 automated tests, including a full journey test (brief → shortlist → send → quotes and a hidden decline → failed then successful test payment → every production stage → inspection with faulty pieces → problem → maker fix → refund → review → My Book → reorder, with the ledger balanced at the end) and permission tests (private briefs, self-dealing blocked, phone numbers blocked in pre-booking chat). Clicked through in the browser at phone size with no console errors: draft brief → budget check → shortlist → send → 3 quotes and a decline → compare → failed and successful payment → confirm → fabric → sample → approve → delay → QC → dispatch → delivery → inspection → review and vouch → closed → My Book.

**Bugs found and fixed while testing:** part-acceptance froze money without opening a problem record; the shortlist matched makers who only make the same product; the quote comparison started empty; a delay could set an earlier date; payment and inspection errors appeared off-screen; duplicate screens after send and inspection; a marigold banner breaking the one-marigold-moment rule; nested buttons on maker cards.

**Not in Phase 3 (and why):** trial sample orders (needs a sample-pricing rule; the order type exists in the data model), Managed orders (Phase 5 with Ops; the option is shown but sends as a standard brief for now), Project mode (concept, behind a flag), WhatsApp delivery and translation (no provider chosen).

## Deviations from the Phase 1 plan (and why)

1. **One Expo app with layered `src/` folders instead of npm workspaces.** `src/domain` is pure TypeScript with no React Native imports, so Edge Functions can import it unchanged, and Metro and monorepo setup risk are avoided.
2. **AsyncStorage table store instead of expo-sqlite** for local mode. It works identically on Android, iOS and web, and SQLite on web needs special headers. The data shape mirrors the SQL schema.
3. **Icons as generated SVG paths** instead of the Material Symbols font. The npm font ships only woff2, which Android can't load reliably.
4. **Mascot converted from the PDF vectors** (decision D2 default). If you later export SVGs from Figma, drop them into `assets/mascot/` and re-run the converter step.
5. **No stock photography yet** (D3). Image wells draw fabric-coloured textile swatches labelled "Demo image", so nothing is mistaken for a maker's real work.

## Not done yet (by phase)

- **Phase 5 — Ops.** Verification queue, order monitor, Managed flow (12 steps), disputes and decisions, payouts, settings editor, reports, audit log.
- **Phase 6 — Integration.** WhatsApp Business Cloud API connection for makers (see above), Hindi and other languages for the WhatsApp assistant, Supabase adapter (Auth phone OTP via an SMS provider, Google OAuth, Storage uploads, Realtime, Edge Functions importing `src/domain`), Maestro end-to-end flows, accessibility pass, Android performance pass, app icon PNGs generated from the head SVG.

## Known issues

- On web, React logs a development-only warning about `accessibilityElementsHidden` / `importantForAccessibility` coming from a dependency (not our code). It has no effect on users.
- `npx expo lint` is now set up. New code is clean; 18 errors remain in older screens (mostly React’s ref-during-render and set-state-in-effect rules) and should be cleaned up before launch.
