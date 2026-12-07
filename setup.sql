-- PT 스케줄 · Supabase 초기 설정
-- Supabase 대시보드 → SQL Editor → New query 에 전체를 붙여넣고 Run 하세요. (한 번만)

-- 1) 계정 프로필: 가입하면 자동으로 생기고, 원장님이 승인해야 사용할 수 있어요.
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  name text,
  role text not null default 'trainer' check (role in ('trainer','admin')),
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

-- 맨 처음 가입한 사람은 자동으로 원장(관리자) + 승인 상태가 돼요.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare first boolean;
begin
  select not exists(select 1 from public.profiles) into first;
  insert into public.profiles(id,email,name,role,approved)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'name',''),
          case when first then 'admin' else 'trainer' end, first);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved from public.profiles where id = auth.uid()), false) $$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved and role='admin' from public.profiles where id = auth.uid()), false) $$;

alter table public.profiles enable row level security;
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists "profiles admin update" on public.profiles;
create policy "profiles admin update" on public.profiles for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "profiles admin delete" on public.profiles;
create policy "profiles admin delete" on public.profiles for delete using (public.is_admin() and id <> auth.uid());

-- 2) 앱 데이터: 스케줄·회원·정산 등을 경로(path)별로 저장해요.
create table if not exists public.docs (
  path text primary key,
  col text generated always as (split_part(path,'/',1)) stored,
  data jsonb not null default '{}'::jsonb,
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
create index if not exists docs_col_idx on public.docs(col);
alter table public.docs replica identity full;
alter table public.docs enable row level security;

-- 읽기: 승인된 계정만. 정산(pay)은 원장 전체 / 트레이너는 자기 것만.
drop policy if exists "docs read" on public.docs;
create policy "docs read" on public.docs for select using (
  public.is_approved() and (col <> 'pay' or public.is_admin() or path = 'pay/' || auth.uid()::text)
);
-- 쓰기 규칙
--  · 트레이너는 "내 이름"으로 고른(연결한) 트레이너의 일정·반복·회원·비고만 저장할 수 있어요.
--  · 센터 설정(gym)과 추가 매출(adj)은 원장만, 정산(pay)은 원장 또는 본인 것만.
--  · 같은 트레이너 이름을 두 계정이 고를 수 없어요.
create or replace function public.my_tid() returns text
language sql stable security definer set search_path = public as $$
  select data->>'tid' from public.docs where path = 'claims/' || auth.uid()::text $$;

create or replace function public.can_write_doc(p text, d jsonb) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare c text := split_part(p,'/',1); id text := substr(p, length(c)+2); me text;
begin
  if not public.is_approved() then return false; end if;
  if public.is_admin() then return true; end if;
  me := public.my_tid();
  if c = 'logs' then return true; end if;
  if c = 'pay' then return p = 'pay/' || auth.uid()::text; end if;
  if c = 'claims' then
    return p = 'claims/' || auth.uid()::text
      and not exists (select 1 from public.docs x where x.col = 'claims' and x.path <> p and x.data->>'tid' = d->>'tid');
  end if;
  if me is null then return false; end if;
  if c = 'slots'   then return regexp_replace(id, '^[^_]*_', '') = me; end if;
  if c = 'repeats' then return id = me; end if;
  if c = 'notes'   then return split_part(id, '_', 1) = me; end if;
  if c = 'members' then return d->>'tid' = me or d->'from'->>'tid' = me; end if;
  return false;
end $$;

drop policy if exists "docs insert" on public.docs;
create policy "docs insert" on public.docs for insert with check (public.can_write_doc(path, data));
drop policy if exists "docs update" on public.docs;
create policy "docs update" on public.docs for update using (public.can_write_doc(path, data)) with check (public.can_write_doc(path, data));
drop policy if exists "docs delete" on public.docs;
create policy "docs delete" on public.docs for delete using (public.can_write_doc(path, data));

-- 3) 실시간 반영 (다른 사람이 넣은 수업이 바로 보이게)
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;

-- 4) 지금까지 쓰던 센터 이름과 트레이너 8명을 그대로 옮겨요.
insert into public.docs(path, data) values ('gym/config', '{"name":"FITNESS M 충정로점","trainers":[{"id":"t2","name":"김용건","color":"#4fd3e3"},{"id":"t8","name":"채윤진","color":"#62d394"},{"id":"t4","name":"한지숙","color":"#f6cf4f"},{"id":"t9","name":"김푸름","color":"#f6793c"},{"id":"t10","name":"김태욱","color":"#e3c6ea"},{"id":"t11","name":"장영서","color":"#e46a6a"},{"id":"t12","name":"최장원","color":"#8fb4ff"},{"id":"t6","name":"주민종","color":"#ef9b9b"}]}'::jsonb)
on conflict (path) do nothing;
