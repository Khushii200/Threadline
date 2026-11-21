# Threadline Mobile — Phase 1: Audit and Plan

Status: **for review, nothing built yet**. Written 21 Nov 2026.

Sources studied:
- *Threadline Prototype Groundwork v4* (IA, flows 01–20, hero, retention, Ops). This is the source of truth.
- The website prototype (41 boards, a Claude Design artifact). I read every screen, plus the four reference sheets: States, Order status map, Notification table, Edge cases.
- Brand Guidelines v2, Colour Palette, UI Colour System, Typography, Design System, Mascot components.

---

## 0. Audit findings (read first)

| Area | Finding | Consequence |
|---|---|---|
| Repository | `THREADLINE APP/` is **empty**. No git, no code, no assets. | Nothing to preserve or reuse as code. This is a greenfield monorepo. |
| Website | A Claude **Design artifact** (HTML boards using Vue-style templates and sample data). It is not a deployable codebase. | I reuse the **design decisions, copy, rules and demo storyline** (Naina, Imran Prints, TL-2026-0142, ₹20,160 split 30/30/40). I do not reuse its code. |
| Brand | Complete v2 system: 7 brand colours, 6 Material 3 tonal palettes, light and dark roles, a type scale, 4-pt spacing, radii, elevations, motion tokens and voice rules. | Can be turned directly into code tokens. |
| Mascot | Available only inside a PDF (7 poses, 6 personalities, app-icon head, 3 line icons). | **I need the SVG or PNG exports** (see §9). |
| Logo | Interim lockup: the Young Serif wordmark plus the peacock head. The final logo is "in progress". | Build the logo as one swappable `<Logo/>` component. |
| Photography | The website uses placeholder image wells. The brand says "photos carry the colour". | I need a source of licensed images (see §9). |
| Tooling | Node 24 and npm are installed. No Docker check yet. No Supabase credentials. | Build a **local development backend** first, with the same interface Supabase will use (see §2.3). |

### Conflicts between the sources, and how I'll resolve them

1. **Designer tab bar.** The IA, the website and your brief say *Home · Discover · Make · Circles · My Book*. The Design System and Brand "In the product" mocks say *Home · Briefs · Makers · Messages · You*. → **I'll follow the IA.** Messages and Notifications go in the header, which matches the website.
2. **Maker tab bar.** Your brief says *Home · Requests · Orders · Growth · Profile*. The website says *Requests · Orders · Posts · Payments · My page*. The Design System says *Requests · Production · Payments · Messages*. → **I'll follow your brief.** Payments is a top card on Home and a section in Profile. This is the **decision I most need you to confirm** (§9, D1).
3. **Inspection window.** IA flow 13 says 48 h (72 h above 100 pcs). The Status map and Problem screen say 3 days. → Two settings: `inspection_window_hours` (48, or 72 above `inspection_large_order_threshold` = 100), and a separate `problem_report_days` (3).
4. **Maker payout SLA.** The IA says within 48 h. The Maker payments screen says within 1 working day. → One setting, `payout_sla_hours`, set to 48 for now.
5. **The "Matched in 48 hours" copy** in the UI Colour System mock conflicts with "quotes within 24 h" in the IA. → I'll use the IA value and drive the copy from settings.

---

## 1. My understanding of Threadline

Threadline is a **trust network that also handles the money and the paperwork** for small-run fashion production in India.

- **The problem.** Early-stage labels find makers through WhatsApp whispers. Quotes are not comparable, money moves on trust alone, and nothing is written down.
- **The loop** (IA 01): designers **seed** the network by vouching for makers they already use, labelled *"worked together outside Threadline"*. Next they write a **Vouched Brief** with structured fabric supply. Then:
  - 3–5 makers, **ranked by who you know**, send **like-for-like structured quotes** within 24 h.
  - The designer books into **protected payment**. The maker receives the **full quote**, and the designer pays the fee separately.
  - The **Order Thread** holds staged releases (advance, then sample approval, then delivery acceptance), the inspection and any dispute.
  - The vouch becomes **order-backed**, and the maker, price, lead time and notes are saved to **My Book**.
  - A **one-tap reorder** has a lower fee.
- **Makers** get complete briefs matched to their craft, MOQ and free monthly capacity. They quote in a fixed form, are paid in stages, and build a portable reputation: New → Verified, vouches, and a page they can share on WhatsApp. Many makers work on mid-range Android phones with patchy data and prefer Hindi or voice. That is why the system caps motion at 300 ms, uses 48 dp targets, and has Indian number formats.
- **Threadline Ops** makes *"Threadline takes responsibility"* true. A Production Manager runs Managed orders. The team decides disputes from the order record. Repeat faults remove the Verified badge, and false claims lower a designer's request priority.
- **Non-negotiables** I'll encode as invariants:
  - Declined quotes are never shown to the designer.
  - Reviews come only from Threadline orders.
  - No one can vouch for themselves or quote on their own brief (this includes one account that runs both modes).
  - Sponsored content never appears in vouched shortlists or request matching.
  - Verified is never automatic.
  - No money is moved from a chat or notification button.
  - Each money adjustment has a traceable ledger entry.

**What is IN PROTOTYPE versus a concept.** The IN PROTOTYPE flows are 06–08, 10, 11, 13, 15, 16 and 18. Project mode (09) is one concept screen. Find and evaluate (12), Problem (14), Maker onboarding (17), Posts and growth (19) and Ops (20) are documented only. Paid Boost, Pro plan, WhatsApp buttons, voice translation and Project mode are **not confirmed business decisions**. I'll build them as flagged foundations, not as finished features (§8).

---

## 2. Proposed architecture

### 2.1 Stack

| Concern | Choice | Why |
|---|---|---|
| App | **Expo (current SDK) + React Native + TypeScript (strict)** | As requested. Runs on Android first (makers), iOS and web. |
| Navigation | **Expo Router** (file-based) with role-gated route groups | As requested. Deep links work for WhatsApp-shared maker pages. |
| Data fetching | **TanStack Query v5** with persisted cache (MMKV) | Offline reads, optimistic save/follow, and retry for patchy data. |
| Forms | **React Hook Form + Zod**. Schemas live in a shared package. | The same Zod schemas validate on the client, in local mode and in Edge Functions. |
| Backend | **Supabase**: Postgres, Auth (phone OTP + Google), Storage, Realtime, Edge Functions | As requested. |
| Local dev backend | **expo-sqlite** with the same schema and a seed, behind the same repository interface | Fully working without credentials, with real persistence (§2.3). |
| Motion | Reanimated, capped at 300 ms, crossfade under Reduce Motion | Brand rule 03. |
| Media | expo-image, expo-image-picker, expo-document-picker, expo-image-manipulator (compresses before upload) | For tech packs (≤10 MB), stage photos and the portfolio. |
| Notifications | expo-notifications plus an in-app notification centre | WhatsApp is a later channel (§8). |
| Maps | react-native-maps, with a list fallback when no key is set | Craft-cluster map. |
| Secure storage | expo-secure-store for the session; payout details are never cached | Privacy. |
| Testing | Vitest for domain logic, React Native Testing Library for components, **Maestro** for end-to-end flows | §7. |
| Ops dashboard | A **`(ops)` route group in the same Expo app, built for the web**, protected by role | One codebase, one set of components. Never present in the mobile tab bars. |

### 2.2 Monorepo layout (npm workspaces)

```
THREADLINE APP/
  apps/
    mobile/                 Expo app (designer + maker + ops-on-web)
      app/                  Expo Router routes (see §4)
      src/features/<area>/  screens' hooks, view-models, feature components
      assets/               fonts, mascot, icons, seed images
  packages/
    tokens/                 brand → M3 roles → spacing/radius/motion/type (single source)
    ui/                     component library built only from tokens
    domain/                 pure TS: order state machine, fee + payment-split calc,
                            matching/ranking, budget check, quote validation, invariants
    schemas/                Zod schemas + generated DB types
    data/                   Repository interfaces + two adapters: supabase/ and local/
  supabase/
    migrations/             SQL schema, enums, indexes, RLS policies
    functions/              Edge Functions importing packages/domain (transitions, payments, matching)
    seed.sql                demo data (flagged is_demo = true)
  docs/
```

### 2.3 The key architectural decision: one domain core, two adapters

All business rules live once, in `packages/domain`: the state machine, fee maths, staged releases, ranking and inspection.

- **Supabase mode.** Reads go through RLS. Every **state-changing action that touches money or trust** goes through an Edge Function (`order-transition`, `quote-submit`, `book-and-pay`, `inspection-submit`, `dispute-decide`, `vouch-create`). These functions import the same domain package. Clients can never write `orders.status` or `transactions` directly.
- **Local mode.** `LocalRepository` runs the same domain functions in-process against SQLite. Data persists across restarts.
- A dev **"Demo switcher"** signs in as Naina, Imran or an Ops user. This is how one phone can test every role end to end.
- Mode is chosen by environment: if `EXPO_PUBLIC_SUPABASE_URL` is set, the app uses Supabase. Otherwise it runs locally. A persistent **"Local demo data"** ribbon makes the mode obvious.

### 2.4 Payments

There is a `PaymentGateway` interface with a **SandboxGateway**. It produces real `payments` and `transactions` rows, simulates success, failure, timeout and a 30-minute quote lock, and **labels every screen "Test mode — no real money moves"**. It is designed so Razorpay (UPI, cards, Route escrow-style payouts) or another licensed partner can drop in later. The partner name is a setting (`[PARTNER NAME]` in the prototype).

The ledger is append-only and covers:
- holds
- releases (advance, sample, delivery, pro rata)
- refunds
- frozen disputed amounts
- the platform fee
- change-request top-ups

### 2.5 Auth

- Supabase phone OTP and Google sign-in. One login per phone number, with **several profiles** on it (designer and/or maker, as on the website's Account board). The active profile decides the tab bar: a navy bar for designer mode, a teal bar for maker mode.
- **Dev OTP.** In local mode, and with Supabase test phone numbers, the code is `123456`. A banner labels it.
- OTP rules from the website: 10-minute expiry, 5 attempts, and a resend cooldown.
- Ops accounts are created only by an admin. Ops role claims are checked in RLS and in Edge Functions.

---

## 3. Navigation structure

```
Root
├─ (public)        welcome · login · otp · role-select · public maker page (deep link /m/[slug])
├─ (onboarding)    designer/* · maker/*
├─ (designer)      Tabs: Home │ Discover │ Make │ Circles │ My Book
│                  Header: Messages · Notifications · Avatar (profile, switch mode, settings)
├─ (maker)         Tabs: Home │ Requests │ Orders │ Growth │ Profile
│                  Header: Messages · Notifications · Avatar
├─ shared stacks   order/[id] (Order Thread, role-aware) · chat/[id] · notifications · settings
└─ (ops)  web-only, role=ops|pm|admin: left rail — Overview, Users, Verification, Orders,
                   Managed, Disputes, Payments, Reports, Settings
```

Navigation rules from the Design System:
- At most five tabs.
- The active tab shows a teal-tint pill, a filled icon and a bold label. Colour is never the only signal.
- The top bar shows back, a title that names the *thing*, and one overflow menu.
- Switching mode swaps the whole tab bar.
- Bottom sheets handle filters and quick decisions. Anything that commits money is a full screen.

---

## 4. Screen inventory

Legend: ★ = IN PROTOTYPE in the IA · ◇ = documented-only or concept (built as a working foundation) · ⚙ = new, required by your brief.

### 4.1 Shared / public (13)
1. Splash (Main pose)
2. Welcome: what Threadline does, Sign up / Log in
3. Phone entry
4. OTP verify (resend, invalid, locked)
5. Google continue
6. Role select ⚙
7. Public maker page from a WhatsApp link ★ (browse without login; sign in only to act)
8. Notifications centre (Needs you / All, mark read)
9. Messages inbox; pre-booking chat (numbers hidden until booking)
10. Profile switcher sheet
11. Settings: notifications, language, dark mode, privacy, log out, close account
12. Help, protection and policies
13. Offline / error / maintenance states

### 4.2 Designer onboarding (8) ★
1. Name and basics
2. Intent (starting a label / working in fashion / student)
3. What you make
4. Fabrics and crafts you love
5. City
6. Cohort or invite code
7. Suggested circles
8. Vouch makers you already work with (add an existing maker, or invite by name, craft, city and phone, which sends a claim link). Then "Done, take me in". Every step after 1 can be skipped.

### 4.3 Designer app (≈38)
**Home**
- Home dashboard: Needs you first, projects, live orders, new from followed makers, Circle Pulse, recently viewed, saved, guides, Start a brief

**Discover**
- Discover hub with segments: Makers · Work · Materials · Map
- Search results with trust chips
- Filter sheet (MOQ, price, lead time, fabric supplied, vouched by my network, Verified, city, craft)
- Sort sheet
- Category browse
- Maker profile, signed in: trust summary, working terms, portfolio, vouches split into order-backed and outside Threadline, Ask, Save, Request quote, Follow
- Work post detail (Made With tags, like, save, follow maker)
- Material list and material detail (related makers, save, request swatch)
- Swatch / sample request
- Craft-cluster map with a list fallback
- Empty-network fallback state

**Make**
- Projects list (filter by whose turn it is)
- Brief builder, 8 steps:
  1. What and category
  2. References
  3. Quantity and sizes
  4. Budget
  5. Deadline and location
  6. Fabric supply and preferences
  7. Tech pack upload or guided spec
  8. Self-run or Managed, then review
- AI budget check sheet ⚙ (optional, separated)
- Vouched shortlist ★
- Waiting for quotes (who opened, clarification Q&A, auto-widen notice)
- Quotes compare (up to 3) ★
- Quote detail
- Trial sample order
- Book and pay summary ★
- Payment processing / failure / success
- Managed request and the Managed quote approval ◇
- Project mode overview ◇ (concept, behind a flag)

**Order Thread** (shared stack, designer view) ★
- Overview
- Timeline
- Chat and files
- Sample approval and the change-request sheet
- Delay decision
- Payment panel
- Delivery inspection (accept all or part, photo checklist) ★
- Report a problem and the dispute timeline ◇
- Change request after the sample
- Cancel order (amounts by stage)
- Vouch / review after delivery
- Share with Made With tags

**Circles**
- My circles
- Circle detail (feed, members, recommended makers, ask)
- Suggested circles
- Join with a code
- Vouches feed
- Circle Pulse
- Ask the circle
- Vouch a maker
- Invite friends

**My Book**
- Segments: Makers · Materials · Orders · Quotes · Boards · Notes
- Saved maker record
- Order record (maker, price, quantity, lead time, materials, Made With, notes)
- Board detail / create board
- Reorder (prefilled, editable) ★

**Account**
- Profile edit
- Payments and invoices
- GST details
- Plan
- Circles and vouches summary

### 4.4 Maker onboarding (≈11) ◇
1. Name
2. Business type, chosen by pictures (weaver, dyer, printer, tailor, finisher…)
3. Craft and service categories
4. City and location
5. Contact
6. Services offered
7. MOQ, price range and lead time
8. Monthly capacity in pieces and fabric sourcing capability
9. Portfolio (5 or more real photos)
10. Verification documents (ID, business proof)
11. UPI / bank payout

Then "Live with a New label". There is also a claim flow for a page that a designer started for you.

### 4.5 Maker app (≈26)
**Home**
- Welcome
- Verification status
- New requests
- Pending actions with deadlines (for example "Confirm within 17 h")
- Active orders
- Capacity meter
- Payment summary
- Performance snapshot

**Requests** ★
- Inbox (New · Asked · Quoted · Won · Lost, showing your position, e.g. "2nd lowest of 4")
- Request detail ("why this reached you")
- Ask a question
- Decline (with reason, never shown to the designer)
- Structured quote builder with live total, validity and "you receive in full"
- Accept at budget
- Withdraw and resend a quote

**Orders** ★
- Orders list
- Order Thread, maker view:
  - Confirm order or "I cannot take this"
  - Fabric received (count and photo)
  - Stage update (photos, video, note)
  - Submit pre-production sample
  - Respond to corrections
  - Post delay (new date and reason)
  - Price a change request
  - Respond to a problem
  - Dispatch: count, packed photo, carrier, tracking. Or request Threadline pickup.

**Payments** (from Home and Profile) ★
- Totals: earned / pending / advance received / balance due / released
- Transaction history
- Monthly statement
- Payout account (changes need re-verification)

**Growth** ◇
- Stats: views, requests, quotes won, completed
- Insights and tips
- Posts (product / swatch / process video, with "from" price and MOQ)
- Share profile to WhatsApp
- Promotion (behind a flag; only if well rated; always labelled Sponsored)

**Profile**
- Business details
- Portfolio
- Services, MOQ, lead times, prices
- Capacity
- Documents
- Contact
- Payouts
- Verification progress checklist
- View public page

### 4.6 Ops web (≈14) ◇
- Overview: SLA breaches, delayed orders, open disputes
- Users
- Maker verification queue: documents, unit visit or video check, approve or reject with notes
- Orders monitor (filter by state, by whose turn)
- Order detail (read the full thread)
- Managed requests board → PM assignment → brief confirmation → maker shortlist → capacity check → visit log → managed quote builder → coordination → QC visit
- Disputes, with a decision tool (maker at fault / not at fault / shared → refund, rework, replacement, split)
- Refunds and adjustments ledger
- Payouts oversight
- Reports
- **Business settings editor** (every provisional value)
- Audit log

Total: about 125 screens and states, built from about 35 shared components.

---

## 5. User journey map

### 5.1 Designer hero path (IA 06/07/08/13/15)
```
Arrive (WhatsApp link / invite / Instagram / Google)
 → public maker page (browse, no login) → action needs login → phone OTP / Google
 → role: Designer → onboarding (skippable) → vouch makers you know [external vouch, labelled]
 → Home → Make → Brief builder (fabric supply branch: I supply / maker sources / help me source)
      ↳ optional AI budget check → realistic? no → show range + options (fewer pcs / other fabric / longer date)
 → Vouched shortlist 3–5, each "why": vouched by people you know → friends of circle → Verified only
      ↳ none fit → widen honestly · or Let Threadline manage
 → Send in parallel (declines never shown) → Waiting (≥3 quotes in 24h? no → auto-widen, tell designer; 72h → Ops call)
 → Quotes compare (≤3, like-for-like, landed cost/pc, valid 7d) → [trial sample] | [edit brief] | [managed] | Book
 → Book & pay: first order fee waived / repeat fee / standard → approve material advance ≤30% → GST at first payment
 → Pay into protected payment → maker confirms ≤24h? no → full refund + next-best quotes
 → Order Thread: advance released → fabric (ship / Threadline pickup; maker counts) → sampling
      → sample OK? approve (release) | changes (annotate; 1 free revision) | reject
      → production stage updates → late? new date+reason → accept | cancel unstarted part
      → QC (self-run photo checklist | PM visit) → dispatch with tracking
 → Delivery inspection (window: 48h, 72h >100pcs): all good / silence → balance released
      ↳ some faulty → accept part (pro-rata release), report rest → disputed amount frozen
        → maker replies ≤48h → fix agreed? rework/refund/replacement : escalate → Ops decides (default designer)
 → Vouch (order-backed) or review only → Share with Made-with tags → auto-saved to My Book
 → Weeks later: Reorder (brief prefilled, sent straight to maker, lower fee) → new Order Thread
```

### 5.2 Maker path (IA 16/17/18/19)
```
Enter via field visit / designer invite (claim) / referral / request → phone OTP (own language)
 → business type by pictures → services, MOQ, lead time, price, capacity → photos → UPI/bank
 → Live with New label (can quote) → ID + business proof → unit visit/video → (first orders well) → Verified
 → Request matched to capacity (push; WhatsApp later) → Quote | Accept at budget | Ask | Decline (invisible)
 → Structured quote sent (valid 7d; you receive the full amount) → not chosen: see your position
 → Booked → confirm ≤24h → advance released → fabric received (count+photo) → sample → designer response
 → production updates every stage → post delay early if needed → QC → ship with photos, count, tracking
 → designer accepts / part-accepts / window ends → paid within SLA → rating updated
 → Growth: posts reach followers, Work feed, Circle Pulse → stats + tips → share to WhatsApp → (Boost, flagged)
```

### 5.3 Circles / retention (IA 15)
Weekly Circle Pulse (new vouches + new from followed makers) → open a maker or fabric → useful now? (add to an open brief / ask a friend who vouched) : later (save to My Book with a note, follow the fabric).

### 5.4 Managed order (IA 20)
Managed request (or switch from quotes) → PM call confirms brief, fabric, budget, deadline → PM shortlists vouched makers and checks capacity → unit visit or video check → one managed quote (maker cost + Managed fee) → designer approves? (no → revise scope or makers) → PM books makers, arranges fabric and pickups → PM checks pre-production sample and the designer approves → weekly stage check, PM handles delays → PM QC visit → delivery and inspection → problem? PM resolves, and Threadline covers if a maker fails → close: vouch, report, My Book.

### 5.5 Dispute (IA 14)
Report (late / wrong quantity / quality / damaged; whole order or part; photos) → disputed amount frozen and the rest released → maker replies ≤48 h → agree on a fix? → rework / partial refund / replacement : escalate → Threadline reviews quote, chat, updates and photos → maker at fault (refund or rework; rating affected) / not at fault (release) / shared (split refund) → payment adjusted and released. Repeat faults remove Verified. False claims lower request priority.

---

## 6. Database schema (Postgres / Supabase)

Conventions:
- `uuid` primary keys and `created_at` / `updated_at` on every table.
- Money is stored as `bigint` paise. It is never a float.
- Every seeded row has `is_demo boolean`.
- Soft delete is used where records must be kept for tax.
- Enums are Postgres enums, mirrored in Zod.

### 6.1 Identity and profiles
| Table | Key columns | Notes |
|---|---|---|
| `users` | = `auth.users` | Phone and email live here only. |
| `user_profiles` | id → auth.users, full_name, preferred_language, city, avatar_path, app_role `user\|ops\|pm\|admin`, active_profile_id | One per person. `app_role` can be changed only by admin. |
| `designer_profiles` | id, user_id, display_name, studio_name, intent, makes[], interests_crafts[], interests_materials[], city, cohort_code, gstin (private), fee_waiver_used bool | A user can have 0–n. |
| `maker_profiles` | id, user_id **nullable** (unclaimed pages), slug unique, business_name, business_type, crafts[], city, geo point, about, moq, lead_time_days, price_min/max_paise, price_unit, monthly_capacity_pcs, fabric_sourcing `none\|on_spec\|full`, languages[], verification_status `unclaimed\|new\|pending\|verified\|suspended`, verified_at, verified_by, response_time_hrs, rating_avg, orders_completed, created_by_designer_id | `verification_status` is writable **only by Ops functions**. |
| `maker_contacts` | maker_id, phone, whatsapp, email | Private. Revealed to a designer only after booking. |
| `maker_services` | maker_id, service, category, moq, price_min/max, lead_time_days | |
| `maker_portfolio` | maker_id, media_path, kind photo/video, caption, made_with_tags[] | |
| `verification_documents` | maker_id, doc_type, storage_path (private bucket), status, reviewed_by, notes | Visible to the owner and Ops only. |
| `verification_checks` | maker_id, check `id\|business\|unit_visit\|video_call\|first_orders`, passed, by, at | Powers the progress UI. |
| `payout_accounts` | maker_id, method upi/bank, upi_id / account_last4 + encrypted ref, name_on_account, name_match bool, verified | Changes need OTP re-verification. Never public. |
| `production_managers` | user_id, region, capacity, active | |

### 6.2 Network and trust
| Table | Key columns | Notes |
|---|---|---|
| `circles` | id, name, kind `cohort\|city\|craft\|alumni`, city, join_code, created_by | |
| `circle_members` | circle_id, profile_id, profile_kind designer/maker, role member/moderator | |
| `vouches` | id, voucher_designer_id, maker_id, kind `external\|order_backed`, order_id (null when external), line, strengths[], status active/removed, removed_reason | **Check:** the voucher's `user_id` ≠ the maker's `user_id`. External vouches per designer ≤ `max_external_vouches`. Unique (voucher, maker). An order closing upgrades the kind to order_backed. |
| `reviews` | id, order_id unique, designer_id, maker_id, rating, text, maker_reply | **Only** insertable for a completed order the designer owns. |
| `follows` | follower_profile_id, target_type maker/material/circle, target_id | |
| `posts` | maker_id, kind `product\|swatch\|process_video\|work`, media[], caption, from_price, moq, made_with_tags[], is_sponsored, promotion_id | |
| `post_likes` | post_id, profile_id | |
| `materials` | name, kind, fibre, weave, gsm, origin_city, price_range, supplier_maker_id, images[] | |
| `saved_items` | designer_id, item_type maker/material/post/quote/answer, item_id, board_id, note | My Book. |
| `boards` | designer_id, name, is_shared, share_slug | |
| `circle_posts` | circle_id, author_profile_id, kind ask/vouch/new_maker, body, maker_id | Circle feed and Ask. |
| `circle_pulse_digests` | circle_id, week, payload | Generated weekly. |
| `promotions` | maker_id, slot region/term, budget, starts/ends, status | **Behind a flag.** Excluded from matching and shortlist queries by design. |

### 6.3 Briefs, matching, quotes
| Table | Key columns | Notes |
|---|---|---|
| `briefs` | id, designer_id, title, category, product_type, quantity, sizes jsonb, spec jsonb, target_price_paise, deadline, deliver_city, fabric_supply `designer\|maker_on_spec\|help_source`, fabric_prefs, material_id, has_tech_pack, tech_pack_path, run_mode `self\|managed`, status `draft\|sent\|quoting\|quotes_ready\|booked\|expired\|cancelled`, parent_order_id (reorder), budget_check jsonb | |
| `brief_attachments` | brief_id, path, kind reference/sketch/tech_pack | |
| `brief_makers` | brief_id, maker_id, rank, reason `network_vouch\|friend_of_circle\|verified\|my_book\|direct_reorder\|widened`, reason_detail, status `shortlisted\|sent\|opened\|asked\|quoted\|declined\|removed`, sent_at, declined_reason | **RLS hides `declined` from the designer.** |
| `brief_questions` | brief_id, maker_id, question, answer | Clarifications. |
| `quotes` | id, brief_id, maker_id, version, status `submitted\|withdrawn\|expired\|accepted\|not_chosen`, price_per_piece, fabric_cost, sample_cost, production_cost, delivery_cost, gst_rate, gst_amount, other_charges jsonb, inclusions[], exclusions[], moq, lead_time_days, valid_until, total_paise, landed_per_piece_paise, is_complete | Immutable once submitted (re-quoting means withdraw and insert a new version). `is_complete` is false if a required line is missing. Incomplete quotes are flagged and never ranked as equivalent. |

### 6.4 Orders, production, communication
| Table | Key columns | Notes |
|---|---|---|
| `orders` | id, code `TL-YYYY-NNNN`, brief_id, quote_id, designer_id, maker_id, managed_order_id, kind `standard\|repeat\|trial_sample\|managed`, status (§6.6), quantity, accepted_quantity, agreed_total_paise, platform_fee_paise, fee_rule_applied, due_date, revised_due_date, payment_plan `full\|staged`, inspection_deadline | `status` changes only via the `order-transition` function. |
| `order_items` | order_id, description, size, quantity, unit_price | |
| `order_stages` | order_id, stage_key, seq, status `pending\|active\|done\|skipped`, due_at, completed_at, release_pct | Created from a template when the order is booked. |
| `stage_updates` | order_id, stage_id, author_profile_id, kind `progress\|sample\|delay\|fabric_count\|dispatch\|qc`, note, original_language, translated_note, new_due_date, delay_reason, tracking jsonb | |
| `sample_reviews` | order_id, stage_update_id, decision `approved\|changes\|rejected`, notes, annotations jsonb, revision_no | |
| `change_requests` | order_id, description, maker_price_paise, new_due_date, status, expires_at | |
| `order_messages` | order_id **or** conversation_id, sender_profile_id, body, original_language, translated_body | Realtime. |
| `conversations` | designer_id, maker_id, brief_id | Pre-booking chat. |
| `attachments` | owner_type, owner_id, storage_path, mime, size, uploaded_by | Polymorphic, with private bucket paths. |
| `inspections` | order_id, accepted_qty, faulty_qty, checklist jsonb, decision `accept_all\|accept_part\|auto_accepted` | |
| `disputes` | id, order_id, code `P-NNN`, type `late\|wrong_quantity\|quality\|damaged\|other`, pieces_affected, frozen_amount_paise, status `open\|maker_replied\|fix_agreed\|escalated\|decided\|closed`, requested_remedy `rework\|replacement\|partial_refund\|full_refund`, decision `maker_fault\|not_fault\|shared`, decided_by, resolution jsonb | |
| `dispute_events` | dispute_id, actor, kind, body, attachments | The traceable history. |
| `managed_orders` | id, brief_id, designer_id, pm_id, status (12 steps, §5.4), call_notes, capacity_checks jsonb, visit jsonb, managed_fee_paise, quote_total_paise, approved_at | |
| `notifications` | recipient_profile_id, event, title, body, deep_link, needs_action, read_at, channel_mask | |

### 6.5 Money
| Table | Key columns | Notes |
|---|---|---|
| `payments` | order_id, payer_designer_id, gateway sandbox/razorpay, gateway_ref, amount_paise, fee_paise, gst_paise, status `initiated\|authorized\|captured\|failed\|refunded`, method, is_test | |
| `transactions` | **append-only ledger**: order_id, payment_id, type `hold\|release_advance\|release_sample\|release_delivery\|release_prorata\|freeze\|unfreeze\|refund\|fee\|change_topup\|adjustment`, amount_paise, direction, counterparty, reason, actor, dispute_id | Balances are derived, never stored alone. |
| `payouts` | maker_id, transaction_ids[], amount_paise, payout_account_id, status, sla_due_at, paid_at, is_test | |
| `app_settings` | key, value jsonb, is_provisional bool, note, updated_by | §6.7. Readable by all. Writable by admin only. |
| `audit_log` | actor, action, entity, entity_id, before, after | Every Ops action. |

### 6.6 Order state machine (from the website's Status map)
- **Main path:** `draft → sent → quoting → quotes_ready → maker_chosen → paid_protected → confirmed → fabric_in_transit → fabric_received → sampling → sample_ready → sample_approved → in_production → quality_check → ready_to_send → dispatched → delivered → accepted → reviewed → closed`.
- **Side states:** `quotes_expired`, `maker_not_confirmed`, `declined_by_maker`, `changes_requested`, `delayed`, `problem_reported`, `fix_in_progress`, `with_threadline`, `part_refunded`, `cancelled`.
- **Mapping to your 12 stages.** Order confirmed = confirmed. Advance payment = release_advance. Fabric/material = fabric_*. Production = in_production. Pre-production sample = sampling/sample_ready. Sample approval = sample_approved. Next stage = in_production (2). QC = quality_check. Dispatch = dispatched. Delivery = delivered. Inspection = inspection window. Completion = accepted → closed.
- Every state declares **whose turn it is** (Designer / Maker / Threadline / no one) and **where the money sits**. The UI's "who acts next" banner reads from this.

### 6.7 Business settings (provisional values marked in the IA as "guessed")
| Key | Default | Status |
|---|---|---|
| `platform_fee_pct` | **unset → displayed as "[FEE %]"**; sandbox uses `demo_platform_fee_pct` | Open |
| `first_order_fee_waived` | true | Proposed |
| `repeat_fee_pct` | unset ("[REPEAT FEE %]") | Open |
| `managed_fee` | unset ("[MANAGED FEE]") | Open |
| `pro_plan_enabled` | false | Open |
| `quote_validity_days` | 7 | Guessed |
| `quotes_target_count` / `quotes_window_hours` / `ops_call_after_hours` | 3 / 24 / 72 | Guessed |
| `maker_confirm_hours` | 24 (field call at 18) | Guessed |
| `advance_max_pct` | 30 | Guessed |
| `staged_split` | advance 30 / sample 30 / delivery 40 | Prototype assumption |
| `inspection_window_hours` / `_large` / threshold | 48 / 72 / 100 pcs | Guessed |
| `problem_report_days` / `maker_dispute_reply_hours` / `ops_decision_working_days` | 3 / 48 / 3 | Proposed |
| `payout_sla_hours` | 48 | Guessed |
| `shortlist_min` / `max` | 3 / 5 | Proposed |
| `free_sample_revisions` | 1 | Open |
| `max_external_vouches` | 10 (placeholder) | Open |
| `quote_lock_minutes` / `draft_retention_days` | 30 / 90 | Proposed |
| `maker_quiet_nudge_days` | 4 / 5 / 6 | Proposed |
| `quiet_hours` | 21:00–08:00 except money | Proposed |
| `demo_city` | Jaipur | Placeholder |
| `budget_check_min_datapoints` | 5 | ⚙ mine |

### 6.8 Row-level security (summary)
- **Designer.** Sees only their own briefs, brief_makers (without `declined`), quotes on their briefs, their orders, payments, disputes, saved items and boards.
- **Maker.** Sees briefs only through a `brief_makers` row for their maker_id. Sees only their own quotes, orders, payouts and documents. Cannot see other makers' quotes, only the computed position.
- **Public.** Can read: maker public fields (a view `maker_public` with no contacts or payout data), active vouches, reviews, posts, materials and circles metadata.
- **Contacts.** `maker_contacts` is readable only by a designer with an order in `confirmed` or later.
- **Storage buckets:**
  - `public-media` (portfolio, posts)
  - `brief-files` (designer plus makers sent the brief)
  - `order-files` (order parties plus Ops)
  - `verification-docs` (owner plus Ops; signed URLs, 5-minute expiry)
- **Ops / PM / admin.** Read via `is_ops()`. Writes only through audited functions. A PM sees only the managed orders assigned to them.
- No client role can insert into `transactions`, update `orders.status` or `maker_profiles.verification_status`, or insert a `review` without a completed order.

**Indexes:**
- brief_makers(maker_id, status)
- quotes(brief_id, status)
- orders(designer_id, status), orders(maker_id, status)
- stage_updates(order_id, created_at)
- vouches(maker_id, kind)
- circle_members(profile_id)
- maker_profiles GIN(crafts), GIST(geo), trigram(business_name)
- notifications(recipient_profile_id, read_at)

---

## 7. Design system requirements (extracted from the brand files)

**Tokens (`packages/tokens`)**
- **Brand.** Paper `#FEF6EE`, Feather Cream `#FCE8CF`, Peacock Navy `#1A3C7B`, Midnight `#0C1D3D`, Peacock Teal `#0F5D6C`, Marigold `#F99C21`, Sindoor `#C8432A`.
- **Tonal palettes.** All six M3 palettes, 0–100, exactly as in the UI Colour System.
- **Roles, light / dark.**
  - `primary` #1A3C7B / #B0C6FF
  - `primary-container` #D9E2FF / #244584
  - `secondary-container` #C2E9F4 / #264C55
  - `tertiary-container` #F99C21 (both)
  - `tertiary` #895100 / #FFB86C
  - `surface` #FEF6EE / #04122E
  - `surface-container` #FBECDA / #111F3B
  - `on-surface` #0C1D3D / #EFE0CF
  - `on-surface-variant` #3A4664 / #B9C6EA
  - `outline` #6A7797 / #8390B2
  - `outline-variant` #D2C4B4 / #3A4664
  - `error` #AE311A / #FFB4A5
  - plus the remaining M3 roles and a 32% scrim
- **Type.**
  - Young Serif: display, headline and title-large only. Never below 22 pt, never in buttons.
  - DM Sans: everything you read or tap.
  - Roboto Mono with tabular figures: prices, MOQ, quantities, lead times, order IDs.
  - The full M3 scale (57/64 … 11/16), Dynamic Type up to 200%.
  - Noto Sans Devanagari, Gujarati and Tamil as fallbacks.
- **Space.** 4-pt grid: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64. Phone margin 16, card gap 12, section gap 32.
- **Radius.** 0 / 4 badges / 8 inputs and chips / 12 image wells / 16 cards / 28 sheets / full for buttons and pills.
- **Elevation.** e0 flat, e1 card, e2 sheet, e3 dialog. **e-press** is a hard, unblurred shadow under primary and marigold actions only, and it collapses on press.
- **Motion.** instant 80, quick 140, base 200, emphasized 280 ms. Hard cap 300 ms. Standard and emphasized curves. Reduce Motion → 140 ms crossfade. The only loop allowed is the typing dots.
- **Icons.** Material Symbols Rounded, 24 dp, weight 400, outlined. Filled only for the active tab. Bundled as a font with a glyph map.

**Rules enforced in components (not left to discipline):**
1. **One filled primary per view**, and **one marigold moment** (key CTA or a New badge). A dev-mode warning fires if two render.
2. Anything that commits (send, accept, pay, approve) uses a **Large 52 / Medium 44 button**. `Button size="sm"` cannot be `intent="commit"`. That is enforced by the types.
3. Sindoor is for errors and destructive actions only.
4. Status = glyph + word + colour, never colour alone.
5. **The peacock appears only in empty, waiting and success states, at most one per screen, and never on money screens** (quotes, deposits, payments, contracts).
6. Prices never wrap. On a card, the name truncates first.
7. Each card shows one badge (strongest state wins).
8. Indian formats (₹1,20,000, 12 Nov 2026).
9. Voice: sentence case. Buttons start with a verb. Status says who, what and when.

**Components (≈35):**
- **Basics:** Text (role-bound), Button (5 styles × 3 sizes × 5 states), IconButton, Input, TextArea, Select, SearchBar (incl. offline state), FilterChip, Switch, SegmentedControl (≤3), Stepper, AvatarStack, Badge, TrustChip (vouched by people you know · friend of circle · Verified · order-backed · outside Threadline · New · Sponsored).
- **Cards:** MakerCard (Verified/Quoted/Shortlisted/None), BriefCard (navy, always leads), MaterialCard, PostCard, QuoteColumn / QuoteCompareTable.
- **Order and money:** OrderTimeline (with whose-turn and money-per-stage), WhoActsNext banner, MoneyBreakdown (mono, aligned), ProtectedPaymentPanel, CapacityMeter, StatCard.
- **Overlays:** BottomSheet, FilterSheet, ConfirmDialog (destructive variant), Toast / Snackbar (with Undo).
- **States:** EmptyState (mascot pose + one way forward), Skeletons (shape-holding), ErrorState (says why and what to do), OfflineBanner.
- **Media and chat:** MediaUploader (progress, size limit, leave-the-screen), PhotoAnnotator, ChatBubble / Composer.
- **Brand and navigation:** Mascot (`pose` prop: main, cool, happy, swatches, working, shopping, love), Logo, TabBar (designer navy / maker teal), TopBar.

---

## 8. Phased development plan

Each phase ends with a demo, passing automated tests, and an updated `docs/STATUS.md` that lists what remains.

| Phase | Scope | Exit criteria |
|---|---|---|
| **2. Foundation** (first) | Monorepo; Expo app; fonts; icon font; tokens; light and dark; ~35 components with a **component gallery screen**; Expo Router skeleton with role gates; Zod schemas; SQL migrations + RLS; local SQLite adapter + seed; domain package (state machine, fees, split, ranking, budget check) with unit tests; auth (dev OTP, Supabase-ready); role select; demo switcher | Gallery renders in both modes. Domain tests green. Log in as each role and land on the right tab bar. |
| **3. Designer** | Onboarding + vouching → Home → Discover (search, filters, sort, profiles, work feed, materials, map) → Brief builder + budget check → shortlist → waiting → compare → trial sample → book and pay (sandbox) → Order Thread (designer side) → inspection → dispute → vouch/review → My Book → reorder → Circles | Designer can do everything against **simulated maker actions** (a dev "act as maker" control). |
| **4. Maker** | Onboarding + verification submission → Home → Requests (ask, decline, quote, accept at budget) → Orders (confirm, stages, sample, delay, change pricing, dispatch, dispute reply) → Payments → Growth/posts/share → Profile | The two-device cross-role loop works on one database. |
| **5. Ops** | Web `(ops)`: verification queue, orders monitor, Managed flow (all 12 steps), PM assignment, disputes + decisions + ledger adjustments, payouts, settings editor, reports, audit log | A managed order runs end to end. A dispute is decided with a traceable ledger. |
| **6. Integration** | Maestro E2E for the 14 checks in your brief plus permission tests (a maker can't read another maker's quote; declined requests are hidden; no self-vouch; non-Ops can't verify); error, offline and empty states; accessibility pass (200% text, contrast, labels); Android mid-range performance | All flows green. Results are written into `docs/STATUS.md`. |

**Built as flagged, working foundations, not as confirmed features:** Project mode (multi-maker), paid promotion/Boost, Pro plan, WhatsApp delivery of notifications, voice notes and translation (the schema stores `original_language` and `translated_*`; translation is a stub until a provider is chosen), live payment gateway, Threadline pickup logistics.

**AI budget check.** It is deterministic, not an LLM guess. It computes a range from maker price ranges plus quotes and orders in the same category, quantity band and fabric supply. Below `budget_check_min_datapoints`, it says **"Not enough pricing data to estimate yet."** Suggestions (fewer pieces, other fabric, longer deadline, one colour fewer) come from rules. An optional Claude-written explanation can come later, but numbers would never come from the model.

---

## 9. Missing information and decisions I need from you

**Blocking or near-blocking**
- **D1. Maker tab bar.** Keep your *Home · Requests · Orders · Growth · Profile* (Payments inside Home and Profile)? Or use *Home · Requests · Orders · Payments · Profile* with Growth inside Profile? The website gives Payments its own tab, and for makers getting paid is a primary job. **My recommendation: the Payments tab.**
- **D2. Mascot and logo assets.** Please export the 7 poses, the app-icon head and the wordmark lockups from Figma as **SVG** (preferred) or 3× PNG. If you can't, I can crop them out of the PDF render, but the quality will be lower.
- **D3. Photography.** Should I use licensed stock (Unsplash or Pexels, credited and marked demo), or do you have shoot images? The brand says no stock photos on maker pages, so stock would appear only in demo seed data, clearly flagged.
- **D4. Supabase.** Do you have a project (URL + anon key), or should I build fully in local mode first and connect later? Phone OTP in production needs an SMS provider (Twilio / MSG91), and Google sign-in needs OAuth client IDs.

**Business (kept configurable; no permanent values will be invented)**
- Platform fee %, repeat fee %, Managed fee, whether a Pro plan exists, the demo city (Jaipur placeholder), the licensed payment partner, all the "guessed" timings in §6.7, the cancellation refund rules after confirmation (marked Open), who pays for fabric spoiled during printing, sample rejected twice, transit loss, design-copy protection, and the max external vouches per designer.

**Scope**
- Is Android-first OK for the demo build (most makers use Android)? iOS and web come from the same code.
- Should the **Ops dashboard** stay a web route group inside this Expo app (my recommendation), or should it be a separate web app?
- Which languages are in scope for v1 of the maker UI: Hindi only, or Hindi + Gujarati + Tamil?
- The map needs a Google Maps API key for Android. Until there is one, I'll ship the list fallback.

Once you approve (with answers to D1–D4, or "use your defaults"), I'll start Phase 2.
