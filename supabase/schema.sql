-- 게으른즈 온라인 작업실 · Supabase 스키마
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run. (여러 번 실행해도 안전)
--
--  * 출석/지각 판정은 DB 서버 시간 now() (KST) 로 트리거가 결정한다. 참가자는 결과를 바꿀 수 없다.
--  * 호스트 기능(Meet 링크·기수 수정)은 PIN 을 서버에서 확인하는 RPC 로만 가능하다.
--  * 실시간 접속자/아바타 위치는 테이블이 아니라 Realtime 채널 `lazy-room-online` (Presence + Broadcast) 을 쓴다.
--
-- ⚠️ 맨 아래 "호스트 PIN 설정" 의 '1234' 를 꼭 바꾸세요.

create extension if not exists pgcrypto;

do $$
begin
  create type public.lazy_status as enum ('present', 'late1', 'late2', 'late3', 'absent');
exception
  when duplicate_object then null;
end $$;

-- 1) 기수(방) ------------------------------------------------------------------
create table if not exists public.lazy_rooms (
  id          uuid primary key default gen_random_uuid(),
  title       text        not null default '게으른즈 온라인 1기',
  meet_url    text,
  start_time  time        not null default '10:30',
  start_date  date,                       -- 기수 시작 월요일 (정산 주간 기준)
  is_active   boolean     not null default true,
  created_at  timestamptz not null default now()
);
alter table public.lazy_rooms add column if not exists start_date date;

-- 2) 출석 기록 -----------------------------------------------------------------
create table if not exists public.lazy_checkins (
  id              uuid primary key default gen_random_uuid(),
  room_id         uuid references public.lazy_rooms (id) on delete cascade,
  user_name       text        not null check (char_length(btrim(user_name)) between 1 and 20),
  date            date        not null default ((now() at time zone 'Asia/Seoul')::date),
  checked_at      timestamptz not null default now(),
  todo_text       text        check (todo_text is null or char_length(todo_text) <= 80),
  is_completed    boolean     not null default false,
  completed_at    timestamptz,
  status          public.lazy_status not null default 'absent',
  penalty_amount  int         not null default 0,
  unique (room_id, date, user_name)
);
create index if not exists lazy_checkins_date_idx on public.lazy_checkins (date);
create index if not exists lazy_checkins_room_idx on public.lazy_checkins (room_id);

-- 3) 서버 시간 기준 자동 판정 트리거 -----------------------------------------------
--   출석 ~10:30:59 0원 / 지각1 10:31~40 3천 / 지각2 10:41~11:00 4천 / 지각3 11:01~30 5천 / 불참 11:31~ 1만
create or replace function public.lazy_judge_checkin()
returns trigger
language plpgsql
as $$
declare
  kst_now    timestamp := now() at time zone 'Asia/Seoul';
  room_start time;
  diff_min   int;
  is_client  boolean := coalesce(auth.role(), '') in ('anon', 'authenticated');
begin
  if new.room_id is not null then
    select start_time into room_start from public.lazy_rooms where id = new.room_id;
  end if;
  room_start := coalesce(room_start, '10:30'::time);

  if tg_op = 'INSERT' then
    new.checked_at   := now();
    new.date         := kst_now::date;
    new.user_name    := btrim(new.user_name);
    new.is_completed := false;
    new.completed_at := null;

    diff_min := (extract(hour from kst_now)::int * 60 + extract(minute from kst_now)::int)
              - (extract(hour from room_start)::int * 60 + extract(minute from room_start)::int);

    new.status := case
      when diff_min <= 0  then 'present'
      when diff_min <= 10 then 'late1'
      when diff_min <= 30 then 'late2'
      when diff_min <= 60 then 'late3'
      else 'absent'
    end::public.lazy_status;

    new.penalty_amount := case new.status
      when 'present' then 0
      when 'late1'   then 3000
      when 'late2'   then 4000
      when 'late3'   then 5000
      else 10000
    end;
    return new;
  end if;

  if is_client then
    new.status         := old.status;
    new.penalty_amount := old.penalty_amount;
    new.checked_at     := old.checked_at;
    new.date           := old.date;
    new.user_name      := old.user_name;
    new.room_id        := old.room_id;
    -- 완주 체크는 2교시 종료(시작 + 115분 = 12:25) 이후 같은 날에만
    if new.is_completed and not old.is_completed then
      if kst_now::date <> old.date or kst_now::time < (room_start + interval '115 minutes') then
        raise exception '완주 인증은 2교시 종료 후(12:25~)에만 가능합니다';
      end if;
    end if;
  end if;

  if new.is_completed and not old.is_completed then
    new.completed_at := now();
  elsif not new.is_completed then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists lazy_checkins_judge on public.lazy_checkins;
create trigger lazy_checkins_judge
  before insert or update on public.lazy_checkins
  for each row execute function public.lazy_judge_checkin();

-- 4) 호스트 PIN + 호스트 전용 RPC --------------------------------------------------
create table if not exists public.lazy_admin (
  id       int primary key default 1 check (id = 1),
  pin_hash text not null
);

create or replace function public.lazy_admin_verify(p_pin text)
returns boolean
language sql
security definer
set search_path = public, extensions
as $$
  select exists (select 1 from public.lazy_admin where pin_hash = crypt(p_pin, pin_hash));
$$;

-- 기수 생성/수정. p_id 가 null 이면 새 기수. p_activate = true 면 이 기수만 활성화.
create or replace function public.lazy_admin_save_room(
  p_pin        text,
  p_id         uuid,
  p_title      text,
  p_meet_url   text,
  p_start_date date,
  p_start_time time,
  p_activate   boolean
)
returns public.lazy_rooms
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  r public.lazy_rooms;
begin
  if not public.lazy_admin_verify(p_pin) then
    raise exception '호스트 PIN 이 올바르지 않습니다';
  end if;

  if p_id is null then
    insert into public.lazy_rooms (title, meet_url, start_date, start_time, is_active)
    values (coalesce(nullif(btrim(p_title), ''), '게으른즈 온라인'), nullif(btrim(p_meet_url), ''),
            p_start_date, coalesce(p_start_time, '10:30'), coalesce(p_activate, true))
    returning * into r;
  else
    update public.lazy_rooms
       set title      = coalesce(nullif(btrim(p_title), ''), title),
           meet_url   = nullif(btrim(p_meet_url), ''),
           start_date = p_start_date,
           start_time = coalesce(p_start_time, start_time),
           is_active  = coalesce(p_activate, is_active)
     where id = p_id
     returning * into r;
  end if;

  if coalesce(p_activate, false) then
    update public.lazy_rooms set is_active = false where id <> r.id and is_active;
  end if;
  return r;
end;
$$;

-- 5) RLS & 권한 -------------------------------------------------------------------
alter table public.lazy_rooms    enable row level security;
alter table public.lazy_checkins enable row level security;
alter table public.lazy_admin    enable row level security;  -- 정책 없음 = anon 접근 불가

drop policy if exists "lazy_rooms read" on public.lazy_rooms;
create policy "lazy_rooms read" on public.lazy_rooms
  for select to anon, authenticated using (true);

drop policy if exists "lazy_checkins read" on public.lazy_checkins;
create policy "lazy_checkins read" on public.lazy_checkins
  for select to anon, authenticated using (true);

drop policy if exists "lazy_checkins insert" on public.lazy_checkins;
create policy "lazy_checkins insert" on public.lazy_checkins
  for insert to anon, authenticated with check (true);

drop policy if exists "lazy_checkins update" on public.lazy_checkins;
create policy "lazy_checkins update" on public.lazy_checkins
  for update to anon, authenticated using (true) with check (true);

-- Supabase 기본 권한에 기대지 않도록 명시
grant usage on schema public to anon, authenticated;
grant select on public.lazy_rooms to anon, authenticated;
grant select, insert on public.lazy_checkins to anon, authenticated;
revoke update on public.lazy_checkins from anon, authenticated;
grant update (todo_text, is_completed) on public.lazy_checkins to anon, authenticated;
revoke delete on public.lazy_checkins from anon, authenticated;
revoke insert, update, delete on public.lazy_rooms from anon, authenticated;
revoke all on public.lazy_admin from anon, authenticated;

grant execute on function public.lazy_admin_verify(text) to anon, authenticated;
grant execute on function public.lazy_admin_save_room(text, uuid, text, text, date, time, boolean) to anon, authenticated;

-- 6) 초기 데이터 -------------------------------------------------------------------
insert into public.lazy_rooms (title, meet_url, start_time, start_date, is_active)
select '게으른즈 온라인 1기', 'https://meet.google.com/', '10:30',
       date_trunc('week', (now() at time zone 'Asia/Seoul'))::date, true
where not exists (select 1 from public.lazy_rooms where is_active);

-- 호스트 PIN 설정 (⚠️ '1234' 를 원하는 PIN 으로 바꿔서 실행)
insert into public.lazy_admin (id, pin_hash)
values (1, crypt('1234', gen_salt('bf')))
on conflict (id) do update set pin_hash = excluded.pin_hash;

-- ---------------------------------------------------------------------------------
-- 다음 사람에게 한마디 (하루 1개는 앱에서 안내, 60자 제한은 DB에서)
-- ---------------------------------------------------------------------------------
create table if not exists public.lazy_notes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.lazy_rooms(id) on delete cascade,
  user_name text not null check (char_length(user_name) between 1 and 20),
  text text not null check (char_length(text) between 1 and 60),
  created_at timestamptz not null default now()
);
create index if not exists lazy_notes_room_idx on public.lazy_notes (room_id, created_at desc);
alter table public.lazy_notes enable row level security;
drop policy if exists "lazy_notes read" on public.lazy_notes;
create policy "lazy_notes read" on public.lazy_notes for select to anon, authenticated using (true);
drop policy if exists "lazy_notes write" on public.lazy_notes;
create policy "lazy_notes write" on public.lazy_notes for insert to anon, authenticated with check (true);
grant select, insert on public.lazy_notes to anon, authenticated;

-- ---------------------------------------------------------------------------------
-- 커뮤니티 보드: 나의 하루 · 착석 인증샷 · 기수 정원 · 점심 · 멤버 프로필 · 롤링페이퍼
--               · 좋은 소식(❤️) · 바라는 점(호스트만 읽기). 종류(kind)로 구분해요.
-- ---------------------------------------------------------------------------------
create table if not exists public.lazy_board (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.lazy_rooms(id) on delete cascade,
  kind text not null check (kind in ('daily','photo','tree','lunch','join','profile','rolling','news','like','feedback')),
  date date not null default (now() at time zone 'Asia/Seoul')::date,
  user_name text not null check (char_length(user_name) between 1 and 20),
  target text check (target is null or char_length(target) <= 64),
  text text not null default '' check (char_length(text) <= 300),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 200000),
  created_at timestamptz not null default now()
);
create index if not exists lazy_board_room_kind_idx on public.lazy_board (room_id, kind, date, created_at desc);
alter table public.lazy_board enable row level security;
drop policy if exists "lazy_board read" on public.lazy_board;
create policy "lazy_board read" on public.lazy_board for select to anon, authenticated using (kind <> 'feedback');
drop policy if exists "lazy_board write" on public.lazy_board;
create policy "lazy_board write" on public.lazy_board for insert to anon, authenticated with check (true);
grant select, insert on public.lazy_board to anon, authenticated;

-- 호스트: 바라는 점 읽기 (PIN 확인)
create or replace function public.lazy_admin_feedback(p_pin text, p_room_id uuid)
returns setof public.lazy_board
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from public.lazy_admin a where a.pin_hash = crypt(p_pin, a.pin_hash)) then
    raise exception 'invalid pin';
  end if;
  return query select * from public.lazy_board b
    where b.kind = 'feedback' and (p_room_id is null or b.room_id = p_room_id)
    order by b.created_at desc limit 200;
end $$;
revoke all on function public.lazy_admin_feedback(text, uuid) from public;
grant execute on function public.lazy_admin_feedback(text, uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------------
-- 이어서: supabase/migrations/002_board_owner.sql 도 함께 실행하세요
--         (내 글 고치기·거두기, 신고, 오늘의 노동요)
-- ---------------------------------------------------------------------------------

