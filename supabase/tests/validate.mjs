import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import fs from 'node:fs';
const dir = process.argv[2] ?? new URL("../migrations", import.meta.url).pathname;
const db = new PGlite({ extensions: { pg_trgm } });
const stub = `
create schema auth; create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
alter table storage.objects enable row level security;
create role anon; create role authenticated;`;
await db.exec(stub);
for (const f of fs.readdirSync(dir).sort()) {
  let sql = fs.readFileSync(`${dir}/${f}`, 'utf8');
  // PGlite has no PostGIS: validate everything else with a plain type in its place.
  sql = sql.replace('create extension if not exists postgis;', '').replace(/geography\(point\)/g, 'point').replace(/create index maker_profiles_geo .*;\n/, '');
  try { await db.exec(sql); console.log('OK', f); }
  catch (e) { console.log('FAIL', f, '\n', e.message, e.position ? `at ${e.position}: ` + sql.slice(Number(e.position) - 120, Number(e.position) + 80) : ''); process.exit(1); }
}
const t = await db.query("select count(*) from pg_tables where schemaname='public'");
const p = await db.query("select count(*) from pg_policies where schemaname='public'");
const r = await db.query("select count(*) from pg_tables where schemaname='public' and not rowsecurity");
console.log('tables', t.rows[0].count, 'policies', p.rows[0].count, 'tables without RLS', r.rows[0].count);
const u = '00000000-0000-0000-0000-000000000001', u2 = '00000000-0000-0000-0000-000000000002';
await db.exec(`insert into auth.users values ('${u}'),('${u2}');
insert into user_profiles(id) values ('${u}'),('${u2}');
insert into designer_profiles(id,user_id,display_name) values ('10000000-0000-0000-0000-000000000001','${u}','Naina'),('10000000-0000-0000-0000-000000000002','${u2}','Meher');
insert into maker_profiles(id,user_id,slug,business_name,business_type,city) values ('20000000-0000-0000-0000-000000000001','${u}','naina-emb','Naina Emb','embroiderer','Pune');`);
const expectFail = async (label, sql) => { try { await db.exec(sql); console.log('NOT BLOCKED', label); } catch (e) { console.log('blocked:', label, '->', e.message); } };
await expectFail('self-vouch', `insert into vouches(voucher_designer_id,maker_id,kind,line) values ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','external','Great work')`);
await expectFail('order-backed without order', `insert into vouches(voucher_designer_id,maker_id,kind,line,order_id) values ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','order_backed','Great work', gen_random_uuid())`);
await expectFail('review without order', `insert into reviews(order_id,designer_id,maker_id,rating) values (gen_random_uuid(),'10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001',5)`);
await db.exec(`insert into vouches(voucher_designer_id,maker_id,kind,line) values ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','external','Neat finishing')`);
console.log('allowed: external vouch by another designer');
await expectFail('duplicate active vouch', `insert into vouches(voucher_designer_id,maker_id,kind,line) values ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','external','Again')`);
