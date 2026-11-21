-- Row-level security. Principle: clients READ through RLS; anything that moves money, changes
-- order status, verification or trust is WRITTEN by Edge Functions using the service role.

-- ── Helpers (security definer, stable) ─────────────────────────────────────
create or replace function is_ops() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_profiles where id = auth.uid() and app_role in ('ops', 'admin', 'pm'));
$$;
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_profiles where id = auth.uid() and app_role = 'admin');
$$;
create or replace function my_designer_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  select id from designer_profiles where user_id = auth.uid();
$$;
create or replace function my_maker_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  select id from maker_profiles where user_id = auth.uid();
$$;
create or replace function my_profile_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  select id from designer_profiles where user_id = auth.uid() union select id from maker_profiles where user_id = auth.uid();
$$;
create or replace function pm_managed_order_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  select mo.id from managed_orders mo join production_managers pm on pm.id = mo.pm_id where pm.user_id = auth.uid();
$$;
create or replace function can_see_order(o uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from orders where id = o and (
      designer_id in (select my_designer_ids()) or maker_id in (select my_maker_ids())
      or (select app_role from user_profiles where id = auth.uid()) in ('ops', 'admin')
      or managed_order_id in (select pm_managed_order_ids())
    ));
$$;

-- Enable RLS on every table.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- ── Identity ───────────────────────────────────────────────────────────────
create policy own_user_read on user_profiles for select using (id = auth.uid() or is_ops());
create policy own_user_update on user_profiles for update using (id = auth.uid())
  with check (id = auth.uid() and app_role = (select app_role from user_profiles where id = auth.uid())); -- cannot self-promote

-- Designer profiles: public basics are read via the designer_public view; full row is owner/ops.
create policy designer_own on designer_profiles for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy designer_ops_read on designer_profiles for select using (is_ops());

-- Maker profiles: anyone may read (public page, no login). Contacts and payout data live elsewhere.
create policy maker_public_read on maker_profiles for select using (true);
create policy maker_owner_update on maker_profiles for update using (user_id = auth.uid())
  with check (user_id = auth.uid()
    and verification_status = (select verification_status from maker_profiles m2 where m2.id = maker_profiles.id)); -- never self-verify
create policy maker_owner_insert on maker_profiles for insert with check (user_id = auth.uid() and verification_status = 'new');
create policy maker_ops_all on maker_profiles for all using (is_ops());

-- Phone numbers stay hidden until booking.
create policy contacts_owner on maker_contacts for all using (maker_id in (select my_maker_ids()));
create policy contacts_booked on maker_contacts for select using (exists (
  select 1 from orders o where o.maker_id = maker_contacts.maker_id and o.designer_id in (select my_designer_ids())
  and o.status not in ('paid_protected', 'maker_not_confirmed', 'declined_by_maker', 'cancelled')));
create policy contacts_ops on maker_contacts for select using (is_ops());

create policy vcheck_owner_read on verification_checks for select using (maker_id in (select my_maker_ids()) or is_ops());
create policy vcheck_ops_write on verification_checks for all using (is_ops());
create policy vdocs_owner on verification_documents for select using (maker_id in (select my_maker_ids()) or is_ops());
create policy vdocs_owner_insert on verification_documents for insert with check (maker_id in (select my_maker_ids()) and status = 'submitted');
create policy vdocs_ops on verification_documents for update using (is_ops());

create policy payout_owner on payout_accounts for select using (maker_id in (select my_maker_ids()) or is_ops());
-- Inserts/changes go through the payout-account function (OTP re-check + name match).

create policy portfolio_read on maker_portfolio for select using (true);
create policy portfolio_owner on maker_portfolio for all using (maker_id in (select my_maker_ids())) with check (maker_id in (select my_maker_ids()));
create policy pm_read on production_managers for select using (is_ops() or user_id = auth.uid());
create policy pm_admin on production_managers for all using (is_admin());

-- ── Network ────────────────────────────────────────────────────────────────
create policy circles_read on circles for select using (true);
create policy circles_ops on circles for all using (is_ops());
create policy cm_read on circle_members for select using (auth.uid() is not null);
create policy cm_self on circle_members for insert with check (profile_id in (select my_profile_ids()));
create policy cm_leave on circle_members for delete using (profile_id in (select my_profile_ids()));
create policy cp_read on circle_posts for select using (exists (select 1 from circle_members m where m.circle_id = circle_posts.circle_id and m.profile_id in (select my_profile_ids())) or is_ops());
create policy cp_write on circle_posts for insert with check (author_profile_id in (select my_profile_ids())
  and exists (select 1 from circle_members m where m.circle_id = circle_posts.circle_id and m.profile_id = author_profile_id));

create policy vouches_read on vouches for select using (status = 'active' or voucher_designer_id in (select my_designer_ids()) or is_ops());
create policy vouches_write on vouches for insert with check (voucher_designer_id in (select my_designer_ids()) and kind = 'external');
create policy vouches_withdraw on vouches for update using (voucher_designer_id in (select my_designer_ids())) with check (status = 'removed');
create policy vouches_ops on vouches for update using (is_ops());

create policy reviews_read on reviews for select using (true);
create policy reviews_write on reviews for insert with check (designer_id in (select my_designer_ids()));
create policy reviews_reply on reviews for update using (maker_id in (select my_maker_ids()));

create policy follows_own on follows for all using (follower_profile_id in (select my_profile_ids())) with check (follower_profile_id in (select my_profile_ids()));
create policy materials_read on materials for select using (true);
create policy materials_ops on materials for all using (is_ops());
create policy posts_read on posts for select using (true);
create policy posts_owner on posts for all using (maker_id in (select my_maker_ids())) with check (maker_id in (select my_maker_ids()) and is_sponsored = false);
create policy likes_own on post_likes for all using (profile_id in (select my_profile_ids())) with check (profile_id in (select my_profile_ids()));
create policy likes_read on post_likes for select using (true);
create policy promo_owner_read on promotions for select using (maker_id in (select my_maker_ids()) or is_ops());
create policy boards_own on boards for all using (designer_id in (select my_designer_ids())) with check (designer_id in (select my_designer_ids()));
create policy boards_shared on boards for select using (is_shared);
create policy saved_own on saved_items for all using (designer_id in (select my_designer_ids())) with check (designer_id in (select my_designer_ids()));
create policy recent_own on recent_views for all using (designer_id in (select my_designer_ids())) with check (designer_id in (select my_designer_ids()));

-- ── Briefs and quotes ──────────────────────────────────────────────────────
-- A designer sees only their own briefs. A maker sees a brief only if it was sent to them.
create policy briefs_owner on briefs for all using (designer_id in (select my_designer_ids())) with check (designer_id in (select my_designer_ids()));
create policy briefs_maker_read on briefs for select using (exists (
  select 1 from brief_makers bm where bm.brief_id = briefs.id and bm.maker_id in (select my_maker_ids()) and bm.status <> 'shortlisted'));
create policy briefs_ops on briefs for select using (is_ops());

create policy battach_owner on brief_attachments for all using (brief_id in (select id from briefs where designer_id in (select my_designer_ids())));
create policy battach_maker on brief_attachments for select using (exists (select 1 from brief_makers bm where bm.brief_id = brief_attachments.brief_id and bm.maker_id in (select my_maker_ids()) and bm.status <> 'shortlisted'));

-- Declined makers are never shown to the designer.
create policy bm_designer_read on brief_makers for select using (
  brief_id in (select id from briefs where designer_id in (select my_designer_ids())) and status <> 'declined');
create policy bm_maker_read on brief_makers for select using (maker_id in (select my_maker_ids()));
create policy bm_ops on brief_makers for all using (is_ops());
-- Status changes (send, decline, quote) go through Edge Functions.

create policy bq_designer on brief_questions for all using (brief_id in (select id from briefs where designer_id in (select my_designer_ids())));
create policy bq_maker on brief_questions for all using (maker_id in (select my_maker_ids())) with check (maker_id in (select my_maker_ids()));

-- Quotes: the designer sees quotes on their brief (never withdrawn drafts); a maker sees only their own.
create policy quotes_designer on quotes for select using (brief_id in (select id from briefs where designer_id in (select my_designer_ids())) and status <> 'withdrawn');
create policy quotes_maker on quotes for select using (maker_id in (select my_maker_ids()));
create policy quotes_ops on quotes for select using (is_ops());
-- Insert via quote-submit function (validates completeness, totals and validity window).

-- ── Orders and everything inside them ──────────────────────────────────────
create policy orders_read on orders for select using (can_see_order(id));
create policy items_read on order_items for select using (can_see_order(order_id));
create policy stages_read on order_stages for select using (can_see_order(order_id));
create policy updates_read on stage_updates for select using (can_see_order(order_id));
create policy samples_read on sample_reviews for select using (can_see_order(order_id));
create policy changes_read on change_requests for select using (can_see_order(order_id));
create policy inspections_read on inspections for select using (can_see_order(order_id));
create policy disputes_read on disputes for select using (can_see_order(order_id));
create policy devents_read on dispute_events for select using (exists (select 1 from disputes d where d.id = dispute_id and can_see_order(d.order_id)));
create policy notes_own on order_notes for all using (designer_id in (select my_designer_ids())) with check (designer_id in (select my_designer_ids()));

create policy conv_read on conversations for select using (designer_id in (select my_designer_ids()) or maker_id in (select my_maker_ids()) or is_ops());
create policy conv_start on conversations for insert with check (designer_id in (select my_designer_ids()));
create policy msg_read on order_messages for select using (exists (select 1 from conversations c where c.id = conversation_id
  and (c.designer_id in (select my_designer_ids()) or c.maker_id in (select my_maker_ids()) or is_ops())));
create policy msg_send on order_messages for insert with check (sender_profile_id in (select my_profile_ids()) and exists (
  select 1 from conversations c where c.id = conversation_id and (c.designer_id = sender_profile_id or c.maker_id = sender_profile_id)));

create policy attach_read on attachments for select using (uploaded_by = auth.uid() or is_ops()
  or (owner_type = 'order' and can_see_order(owner_id)));
create policy attach_insert on attachments for insert with check (uploaded_by = auth.uid());

create policy managed_designer on managed_orders for select using (designer_id in (select my_designer_ids()));
create policy managed_pm on managed_orders for all using (id in (select pm_managed_order_ids()) or is_ops());

-- ── Money: read-only to the parties; written only by functions ─────────────
create policy payments_read on payments for select using (payer_designer_id in (select my_designer_ids()) or is_ops());
create policy txn_read on transactions for select using (can_see_order(order_id));
create policy payouts_read on payouts for select using (maker_id in (select my_maker_ids()) or is_ops());

-- ── Platform ───────────────────────────────────────────────────────────────
create policy notif_own on notifications for select using (recipient_profile_id in (select my_profile_ids()));
create policy notif_mark on notifications for update using (recipient_profile_id in (select my_profile_ids()));
create policy settings_read on app_settings for select using (true);
create policy settings_admin on app_settings for all using (is_admin());
create policy audit_ops on audit_log for select using (is_ops());

-- ── Public views (no private columns) ──────────────────────────────────────
create view maker_public with (security_invoker = true) as
  select id, slug, business_name, business_type, crafts, services, city, area, about, moq, lead_time_days,
         price_min_paise, price_max_paise, price_unit, monthly_capacity_pcs - capacity_committed_pcs as free_capacity_pcs,
         fabric_sourcing, languages, verification_status, orders_completed, rating_avg, cover_tone
  from maker_profiles where verification_status <> 'suspended';

create view designer_public with (security_invoker = false) as
  select id, display_name, studio_name, city from designer_profiles;   -- name on vouches; no GSTIN, no phone
grant select on designer_public to anon, authenticated;

-- ── Storage buckets ────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit) values
  ('public-media', 'public-media', true, 10485760),
  ('brief-files', 'brief-files', false, 10485760),
  ('order-files', 'order-files', false, 10485760),
  ('verification-docs', 'verification-docs', false, 10485760)
on conflict (id) do nothing;

-- Paths are <owner-id>/<file>. Verification docs: owner and Ops only, served by 5-minute signed URLs.
create policy "media read" on storage.objects for select using (bucket_id = 'public-media');
create policy "media write" on storage.objects for insert with check (bucket_id = 'public-media' and (storage.foldername(name))[1]::uuid in (select my_profile_ids()));
create policy "brief files" on storage.objects for select using (bucket_id = 'brief-files' and (
  (storage.foldername(name))[1]::uuid in (select id from briefs where designer_id in (select my_designer_ids()))
  or exists (select 1 from brief_makers bm where bm.brief_id = (storage.foldername(name))[1]::uuid and bm.maker_id in (select my_maker_ids()) and bm.status <> 'shortlisted')));
create policy "brief files write" on storage.objects for insert with check (bucket_id = 'brief-files' and (storage.foldername(name))[1]::uuid in (select id from briefs where designer_id in (select my_designer_ids())));
create policy "order files" on storage.objects for select using (bucket_id = 'order-files' and can_see_order((storage.foldername(name))[1]::uuid));
create policy "order files write" on storage.objects for insert with check (bucket_id = 'order-files' and can_see_order((storage.foldername(name))[1]::uuid));
create policy "verification docs" on storage.objects for select using (bucket_id = 'verification-docs' and ((storage.foldername(name))[1]::uuid in (select my_maker_ids()) or is_ops()));
create policy "verification docs write" on storage.objects for insert with check (bucket_id = 'verification-docs' and (storage.foldername(name))[1]::uuid in (select my_maker_ids()));
