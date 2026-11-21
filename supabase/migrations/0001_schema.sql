-- Threadline schema v1. Mirrors mobile/src/domain/types.ts one-to-one.
-- Money is integer paise (bigint). Every seeded row carries is_demo / is_test.
-- State changes that move money or trust go through Edge Functions (service role) that import
-- mobile/src/domain — clients never write orders.status, transactions, verification_status or reviews directly.

create extension if not exists pg_trgm;
create extension if not exists postgis;

-- ── Enums ──────────────────────────────────────────────────────────────────
create type app_role as enum ('user', 'ops', 'pm', 'admin');
create type profile_kind as enum ('designer', 'maker');
create type verification_status as enum ('unclaimed', 'new', 'pending', 'verified', 'suspended');
create type fabric_sourcing as enum ('none', 'on_spec', 'full');
create type fabric_supply as enum ('designer', 'maker_on_spec', 'help_source');
create type run_mode as enum ('self', 'managed');
create type brief_status as enum ('draft', 'sent', 'quoting', 'quotes_ready', 'booked', 'expired', 'cancelled', 'managed');
create type match_reason as enum ('network_vouch', 'friend_of_circle', 'verified', 'my_book', 'direct_request', 'direct_reorder', 'widened', 'pm_selected');
create type brief_maker_status as enum ('shortlisted', 'sent', 'opened', 'asked', 'quoted', 'declined', 'removed');
create type quote_status as enum ('submitted', 'withdrawn', 'expired', 'accepted', 'not_chosen');
create type vouch_kind as enum ('external', 'order_backed');
create type order_kind as enum ('standard', 'repeat', 'trial_sample', 'managed');
create type payment_plan as enum ('full', 'staged');
create type order_status as enum (
  'paid_protected', 'confirmed', 'fabric_in_transit', 'fabric_received',
  'sampling', 'sample_ready', 'changes_requested', 'sample_approved', 'in_production', 'quality_check', 'ready_to_send',
  'dispatched', 'delivered', 'accepted', 'reviewed', 'closed',
  'maker_not_confirmed', 'declined_by_maker', 'problem_reported', 'fix_in_progress', 'with_threadline', 'part_refunded', 'cancelled'
);
create type txn_type as enum ('hold', 'fee', 'release_advance', 'release_sample', 'release_delivery', 'release_prorata', 'freeze', 'unfreeze', 'refund', 'change_topup', 'adjustment');
create type payment_status as enum ('initiated', 'authorized', 'captured', 'failed', 'refunded');
create type dispute_status as enum ('open', 'maker_replied', 'fix_agreed', 'escalated', 'decided', 'closed');
create type managed_step as enum ('requested', 'pm_assigned', 'brief_confirmed', 'checks_done', 'makers_shortlisted', 'capacity_checked', 'unit_checked', 'quote_ready', 'designer_approved', 'booked', 'in_production', 'qc_done', 'delivered', 'closed', 'revise');

-- ── Identity and profiles ──────────────────────────────────────────────────
create table user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  preferred_language text not null default 'en',
  city text,
  app_role app_role not null default 'user',
  active_profile_id uuid,
  active_profile_kind profile_kind,
  onboarded_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table designer_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references user_profiles(id) on delete cascade,
  display_name text not null,
  studio_name text,
  intent text check (intent in ('starting_label', 'working_in_fashion', 'student')),
  makes text[] not null default '{}',
  interest_crafts text[] not null default '{}',
  interest_materials text[] not null default '{}',
  city text,
  cohort_code text,
  gstin text,                               -- private: owner + ops only
  orders_placed int not null default 0,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index on designer_profiles(user_id);

create table maker_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references user_profiles(id) on delete set null,  -- null while unclaimed
  slug text not null unique,
  business_name text not null,
  owner_name text,
  business_type text not null,
  crafts text[] not null default '{}',
  services text[] not null default '{}',
  city text not null,
  area text,
  geo geography(point),
  about text,
  moq int not null default 0 check (moq >= 0),
  lead_time_days int not null default 0 check (lead_time_days >= 0),
  price_min_paise bigint not null default 0,
  price_max_paise bigint not null default 0,
  price_unit text not null default 'pc' check (price_unit in ('pc', 'm')),
  monthly_capacity_pcs int not null default 0,
  capacity_committed_pcs int not null default 0,
  fabric_sourcing fabric_sourcing not null default 'none',
  languages text[] not null default '{}',
  verification_status verification_status not null default 'new',
  verified_at timestamptz,
  verified_by uuid references user_profiles(id),
  response_time_hrs numeric,
  orders_completed int not null default 0,
  rating_avg numeric(2,1),
  created_by_designer_id uuid references designer_profiles(id),
  cover_tone text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  check (price_max_paise >= price_min_paise)
);
create index on maker_profiles(user_id);
create index maker_profiles_crafts_gin on maker_profiles using gin (crafts);
create index maker_profiles_name_trgm on maker_profiles using gin (business_name gin_trgm_ops);
create index maker_profiles_geo on maker_profiles using gist (geo);
create index on maker_profiles(verification_status);

create table maker_contacts (
  maker_id uuid primary key references maker_profiles(id) on delete cascade,
  phone text, whatsapp text, email text
);

create table verification_checks (
  id uuid primary key default gen_random_uuid(),
  maker_id uuid not null references maker_profiles(id) on delete cascade,
  kind text not null check (kind in ('id', 'business', 'unit_visit', 'video_call', 'first_orders')),
  passed boolean not null default false,
  by uuid references user_profiles(id),
  at timestamptz,
  notes text
);
create index on verification_checks(maker_id);

create table verification_documents (
  id uuid primary key default gen_random_uuid(),
  maker_id uuid not null references maker_profiles(id) on delete cascade,
  doc_type text not null check (doc_type in ('id', 'business_proof', 'gst', 'other')),
  storage_path text not null,               -- bucket verification-docs (private)
  file_name text not null,
  status text not null default 'submitted' check (status in ('submitted', 'accepted', 'rejected')),
  reviewed_by uuid references user_profiles(id),
  notes text,
  created_at timestamptz not null default now()
);
create index on verification_documents(maker_id);

create table payout_accounts (
  id uuid primary key default gen_random_uuid(),
  maker_id uuid not null references maker_profiles(id) on delete cascade,
  method text not null check (method in ('upi', 'bank')),
  upi_id text,
  account_last4 text,
  account_ref_encrypted text,               -- full number encrypted (Vault); never returned to clients
  ifsc text,
  name_on_account text not null,
  name_match boolean not null default false,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create index on payout_accounts(maker_id);

create table maker_portfolio (
  id uuid primary key default gen_random_uuid(),
  maker_id uuid not null references maker_profiles(id) on delete cascade,
  media_path text, tone text,
  kind text not null check (kind in ('photo', 'video')),
  caption text not null default '',
  made_with_tags text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index on maker_portfolio(maker_id);

create table production_managers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references user_profiles(id) on delete cascade,
  name text not null, region text not null, active boolean not null default true
);

-- ── Network and trust ──────────────────────────────────────────────────────
create table circles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('cohort', 'city', 'craft', 'alumni')),
  city text, join_code text not null unique, description text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table circle_members (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circles(id) on delete cascade,
  profile_id uuid not null,
  profile_kind profile_kind not null,
  role text not null default 'member' check (role in ('member', 'moderator')),
  joined_at timestamptz not null default now(),
  unique (circle_id, profile_id)
);
create index on circle_members(profile_id);

create table circle_posts (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circles(id) on delete cascade,
  author_profile_id uuid not null, author_kind profile_kind not null,
  kind text not null check (kind in ('ask', 'vouch', 'new_maker', 'answer')),
  parent_id uuid references circle_posts(id) on delete cascade,
  body text not null, maker_id uuid references maker_profiles(id),
  created_at timestamptz not null default now()
);
create index on circle_posts(circle_id, created_at desc);

create table vouches (
  id uuid primary key default gen_random_uuid(),
  voucher_designer_id uuid not null references designer_profiles(id) on delete cascade,
  maker_id uuid not null references maker_profiles(id) on delete cascade,
  kind vouch_kind not null,
  order_id uuid,                              -- fk added after orders
  line text not null check (char_length(line) between 3 and 280),
  strengths text[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'removed')),
  removed_reason text,
  created_at timestamptz not null default now(),
  check ((kind = 'order_backed') = (order_id is not null))
);
create unique index vouches_one_active on vouches(voucher_designer_id, maker_id) where status = 'active';
create index on vouches(maker_id, kind);

create table follows (
  id uuid primary key default gen_random_uuid(),
  follower_profile_id uuid not null,
  target_type text not null check (target_type in ('maker', 'material', 'circle')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  unique (follower_profile_id, target_type, target_id)
);

create table materials (
  id uuid primary key default gen_random_uuid(),
  name text not null, kind text not null, fibre text not null, weave text, gsm int,
  origin_city text not null, price_min_paise bigint not null, price_max_paise bigint not null,
  price_unit text not null check (price_unit in ('m', 'kg')),
  supplier_maker_id uuid references maker_profiles(id), tone text, description text,
  is_demo boolean not null default false
);

create table promotions (
  id uuid primary key default gen_random_uuid(),
  maker_id uuid not null references maker_profiles(id) on delete cascade,
  slot_kind text not null check (slot_kind in ('region', 'term')), slot_value text not null,
  budget_paise bigint not null, starts_at timestamptz not null, ends_at timestamptz not null,
  status text not null default 'draft'
);

create table posts (
  id uuid primary key default gen_random_uuid(),
  maker_id uuid not null references maker_profiles(id) on delete cascade,
  kind text not null check (kind in ('product', 'swatch', 'process_video', 'work')),
  title text not null, caption text, tone text, media_path text,
  from_price_paise bigint, moq int, made_with_tags text[] not null default '{}',
  is_sponsored boolean not null default false,
  promotion_id uuid references promotions(id),
  created_at timestamptz not null default now(),
  check (is_sponsored = (promotion_id is not null))
);
create index on posts(created_at desc);

create table post_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts(id) on delete cascade,
  profile_id uuid not null,
  created_at timestamptz not null default now(),
  unique (post_id, profile_id)
);

create table boards (
  id uuid primary key default gen_random_uuid(),
  designer_id uuid not null references designer_profiles(id) on delete cascade,
  name text not null, is_shared boolean not null default false, share_slug text unique,
  created_at timestamptz not null default now()
);

create table saved_items (
  id uuid primary key default gen_random_uuid(),
  designer_id uuid not null references designer_profiles(id) on delete cascade,
  item_type text not null check (item_type in ('maker', 'material', 'post', 'quote', 'answer')),
  item_id uuid not null, board_id uuid references boards(id) on delete set null, note text,
  created_at timestamptz not null default now(),
  unique (designer_id, item_type, item_id)
);

-- ── Briefs and quotes ──────────────────────────────────────────────────────
create table briefs (
  id uuid primary key default gen_random_uuid(),
  designer_id uuid not null references designer_profiles(id) on delete cascade,
  title text not null, category text not null, product_type text not null, description text,
  quantity int not null check (quantity > 0),
  sizes jsonb not null default '{}', spec jsonb not null default '{}',
  target_price_paise bigint, deadline timestamptz, deliver_city text, production_city text,
  fabric_supply fabric_supply not null, fabric_prefs text, material_id uuid references materials(id),
  has_tech_pack boolean not null default false, tech_pack_path text,
  run_mode run_mode not null default 'self',
  status brief_status not null default 'draft',
  parent_order_id uuid,
  budget_check jsonb,
  sent_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on briefs(designer_id, status);

create table brief_attachments (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid not null references briefs(id) on delete cascade,
  storage_path text not null, name text not null,
  kind text not null check (kind in ('reference', 'sketch', 'tech_pack')),
  created_at timestamptz not null default now()
);

create table brief_makers (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid not null references briefs(id) on delete cascade,
  maker_id uuid not null references maker_profiles(id),
  rank int not null, reason match_reason not null, reason_detail text not null,
  status brief_maker_status not null default 'shortlisted',
  sent_at timestamptz, declined_reason text,
  created_at timestamptz not null default now(),
  unique (brief_id, maker_id)
);
create index on brief_makers(maker_id, status);

create table brief_questions (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid not null references briefs(id) on delete cascade,
  maker_id uuid not null references maker_profiles(id),
  question text not null, answer text,
  created_at timestamptz not null default now(), answered_at timestamptz
);

create table quotes (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid not null references briefs(id) on delete cascade,
  maker_id uuid not null references maker_profiles(id),
  version int not null default 1,
  status quote_status not null default 'submitted',
  quantity int not null check (quantity > 0),
  price_per_piece_paise bigint not null check (price_per_piece_paise >= 0),
  fabric_cost_paise bigint not null default 0,
  sample_cost_paise bigint not null default 0,
  delivery_cost_paise bigint not null default 0,
  other_charges jsonb not null default '[]',
  gst_rate_pct numeric(4,2) not null,
  inclusions text[] not null, exclusions text[] not null,
  moq int not null, lead_time_days int not null check (lead_time_days > 0),
  valid_until timestamptz not null,
  note text,
  total_paise bigint not null, landed_per_piece_paise bigint not null, is_complete boolean not null,
  created_at timestamptz not null default now(),
  unique (brief_id, maker_id, version)
);
create index on quotes(brief_id, status);

-- ── Orders ─────────────────────────────────────────────────────────────────
create table managed_orders (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid not null references briefs(id),
  designer_id uuid not null references designer_profiles(id),
  pm_id uuid references production_managers(id),
  step managed_step not null default 'requested',
  help_with text[] not null default '{}', call_time text, notes text, call_notes text,
  checks jsonb, shortlist_maker_ids uuid[] not null default '{}', capacity_ok jsonb not null default '{}',
  visit jsonb, maker_cost_paise bigint, managed_fee_paise bigint, order_id uuid,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (step in ('requested') or pm_id is not null)    -- every managed order past intake has a PM
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  brief_id uuid not null references briefs(id),
  quote_id uuid not null references quotes(id),
  designer_id uuid not null references designer_profiles(id),
  maker_id uuid not null references maker_profiles(id),
  managed_order_id uuid references managed_orders(id),
  kind order_kind not null,
  status order_status not null default 'paid_protected',
  quantity int not null, accepted_quantity int,
  agreed_total_paise bigint not null,          -- maker receives this in full
  platform_fee_paise bigint not null default 0, -- designer pays separately
  fee_rule text not null,
  payment_plan payment_plan not null default 'staged',
  split jsonb not null,
  advance_approved boolean not null default false,
  pending_delay jsonb, delays_posted int not null default 0,
  due_date timestamptz, revised_due_date timestamptz, confirm_by timestamptz,
  delivered_at timestamptz, inspection_deadline timestamptz,
  sample_revisions int not null default 0,
  fabric_by fabric_supply not null, shipping text not null default 'maker',
  tracking jsonb, closed_at timestamptz,
  is_test boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on orders(designer_id, status);
create index on orders(maker_id, status);
alter table vouches add constraint vouches_order_fk foreign key (order_id) references orders(id);
alter table briefs add constraint briefs_parent_order_fk foreign key (parent_order_id) references orders(id);
alter table managed_orders add constraint managed_order_fk foreign key (order_id) references orders(id);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  description text not null, size text, quantity int not null, unit_price_paise bigint not null
);

create table order_stages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  stage_key text not null, seq int not null,
  status text not null default 'pending' check (status in ('pending', 'active', 'done', 'skipped')),
  due_at timestamptz, completed_at timestamptz, release_pct numeric
);

create table stage_updates (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  author_profile_id uuid, author_kind text not null,
  stage order_status not null,
  kind text not null check (kind in ('progress', 'sample', 'delay', 'fabric_count', 'dispatch', 'qc', 'confirm', 'system')),
  note text not null, photos text[] not null default '{}',
  new_due_date timestamptz, delay_reason text, tracking jsonb, count int,
  original_language text, translated_note text,
  created_at timestamptz not null default now()
);
create index on stage_updates(order_id, created_at);

create table sample_reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  stage_update_id uuid references stage_updates(id),
  decision text not null check (decision in ('approved', 'changes', 'rejected')),
  notes text, annotations jsonb, revision_no int not null,
  created_at timestamptz not null default now()
);

create table change_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  description text not null, maker_price_paise bigint, new_due_date timestamptz,
  status text not null default 'requested' check (status in ('requested', 'priced', 'approved', 'declined', 'expired')),
  created_at timestamptz not null default now()
);

create table conversations (
  id uuid primary key default gen_random_uuid(),
  designer_id uuid not null references designer_profiles(id),
  maker_id uuid not null references maker_profiles(id),
  brief_id uuid references briefs(id), order_id uuid references orders(id),
  created_at timestamptz not null default now(), last_message_at timestamptz
);

create table order_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_profile_id uuid not null, sender_kind text not null,
  body text not null, attachments text[] not null default '{}',
  original_language text, translated_body text,
  created_at timestamptz not null default now(), read_at timestamptz
);
create index on order_messages(conversation_id, created_at);

create table attachments (
  id uuid primary key default gen_random_uuid(),
  owner_type text not null, owner_id uuid not null,
  storage_path text not null, mime text not null, size_bytes int not null check (size_bytes <= 10485760),
  uploaded_by uuid not null references user_profiles(id),
  created_at timestamptz not null default now()
);

create table inspections (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  accepted_qty int not null, faulty_qty int not null, checklist jsonb not null default '{}',
  decision text not null check (decision in ('accept_all', 'accept_part', 'auto_accepted')),
  created_at timestamptz not null default now()
);

create table reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references orders(id),
  designer_id uuid not null references designer_profiles(id),
  maker_id uuid not null references maker_profiles(id),
  rating int not null check (rating between 1 and 5), text text, maker_reply text,
  created_at timestamptz not null default now()
);

create table disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  code text not null unique,
  type text not null check (type in ('late', 'wrong_quantity', 'quality', 'damaged', 'other')),
  pieces_affected int not null, description text not null, photos text[] not null default '{}',
  frozen_amount_paise bigint not null default 0,
  requested_remedy text not null check (requested_remedy in ('rework', 'replacement', 'partial_refund', 'full_refund')),
  status dispute_status not null default 'open',
  maker_response text, maker_respond_by timestamptz,
  decision text check (decision in ('maker_fault', 'not_fault', 'shared')),
  decided_by uuid references user_profiles(id), refund_paise bigint, resolution_note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table dispute_events (
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references disputes(id) on delete cascade,
  actor_id uuid, actor_kind text not null, kind text not null, body text not null,
  created_at timestamptz not null default now()
);

-- ── Money (append-only ledger) ─────────────────────────────────────────────
create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  payer_designer_id uuid not null references designer_profiles(id),
  gateway text not null check (gateway in ('sandbox', 'razorpay')),
  gateway_ref text not null,
  amount_paise bigint not null, fee_paise bigint not null, gst_on_fee_paise bigint not null,
  method text not null, status payment_status not null, failure_reason text,
  is_test boolean not null default true,
  created_at timestamptz not null default now()
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  payment_id uuid references payments(id), dispute_id uuid references disputes(id),
  type txn_type not null, amount_paise bigint not null check (amount_paise >= 0),
  reason text not null, actor_id uuid,
  is_test boolean not null default true,
  created_at timestamptz not null default now()
);
create index on transactions(order_id, created_at);
-- Append-only: no updates or deletes, ever.
create rule transactions_no_update as on update to transactions do instead nothing;
create rule transactions_no_delete as on delete to transactions do instead nothing;

create table payouts (
  id uuid primary key default gen_random_uuid(),
  maker_id uuid not null references maker_profiles(id),
  order_id uuid not null references orders(id),
  transaction_id uuid not null references transactions(id),
  amount_paise bigint not null, payout_account_id uuid references payout_accounts(id),
  status text not null default 'scheduled' check (status in ('scheduled', 'paid', 'failed')),
  sla_due_at timestamptz not null, paid_at timestamptz,
  is_test boolean not null default true,
  created_at timestamptz not null default now()
);
create index on payouts(maker_id, status);

-- ── Platform ───────────────────────────────────────────────────────────────
create table notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_profile_id uuid not null,
  event text not null, title text not null, body text not null, deep_link text,
  needs_action boolean not null default false, read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications(recipient_profile_id, read_at);

create table app_settings (
  key text primary key,
  value jsonb not null,
  status text not null check (status in ('open', 'guessed', 'proposed', 'prototype', 'confirmed')),
  note text,
  updated_by uuid references user_profiles(id),
  updated_at timestamptz not null default now()
);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid, action text not null, entity text not null, entity_id uuid,
  before jsonb, after jsonb,
  created_at timestamptz not null default now()
);
create rule audit_no_update as on update to audit_log do instead nothing;
create rule audit_no_delete as on delete to audit_log do instead nothing;

create table recent_views (
  id uuid primary key default gen_random_uuid(),
  designer_id uuid not null references designer_profiles(id) on delete cascade,
  maker_id uuid not null references maker_profiles(id) on delete cascade,
  at timestamptz not null default now()
);

create table order_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  designer_id uuid not null references designer_profiles(id),
  body text not null,
  created_at timestamptz not null default now()
);

-- ── Integrity triggers ─────────────────────────────────────────────────────
-- Makers cannot vouch for themselves (same login owns both profiles).
create or replace function prevent_self_vouch() returns trigger language plpgsql as $$
begin
  if exists (
    select 1 from designer_profiles d join maker_profiles m on m.id = new.maker_id
    where d.id = new.voucher_designer_id and m.user_id is not null and m.user_id = d.user_id
  ) then
    raise exception 'You cannot vouch for your own maker page.' using errcode = 'P0001';
  end if;
  if new.kind = 'order_backed' and not exists (
    select 1 from orders o where o.id = new.order_id and o.designer_id = new.voucher_designer_id
      and o.maker_id = new.maker_id and o.status in ('accepted', 'reviewed', 'closed')
  ) then
    raise exception 'Order-backed vouches need a completed Threadline order together.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger vouches_guard before insert or update on vouches for each row execute function prevent_self_vouch();

-- Makers cannot quote on their own briefs.
create or replace function prevent_self_quote() returns trigger language plpgsql as $$
begin
  if exists (
    select 1 from briefs b join designer_profiles d on d.id = b.designer_id join maker_profiles m on m.id = new.maker_id
    where b.id = new.brief_id and m.user_id = d.user_id
  ) then
    raise exception 'You cannot quote on your own brief.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger quotes_guard before insert on quotes for each row execute function prevent_self_quote();

-- Reviews only for completed Threadline orders.
create or replace function review_needs_order() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from orders o where o.id = new.order_id and o.designer_id = new.designer_id and o.maker_id = new.maker_id
                 and o.status in ('accepted', 'reviewed', 'closed', 'part_refunded')) then
    raise exception 'Reviews come only from completed Threadline orders.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger reviews_guard before insert on reviews for each row execute function review_needs_order();

-- Sponsored content can never enter matching or shortlists.
create or replace function shortlist_no_sponsored() returns trigger language plpgsql as $$
begin
  if new.reason::text = 'sponsored' then raise exception 'Sponsored placement is not a match reason.'; end if;
  return new;
end $$;
create trigger brief_makers_guard before insert on brief_makers for each row execute function shortlist_no_sponsored();
