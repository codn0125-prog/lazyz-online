-- 003: 닉네임 비밀번호 (숫자 4자리)
--  · 처음 출석할 때 적은 번호가 그 닉네임의 비밀번호가 돼요.
--  · 그 뒤로는 출석·완주·할 일 고치기를 비밀번호가 맞을 때만 할 수 있어요.
--  · 5번 연속 틀리면 그 닉네임은 10분 동안 잠겨요. 호스트가 비밀번호를 초기화할 수 있어요.
--  여러 번 실행해도 안전해요.

create table if not exists public.lazy_members (
  user_name    text primary key check (char_length(user_name) between 1 and 20),
  pin_hash     text not null,
  fail_count   int  not null default 0,
  locked_until timestamptz,
  created_at   timestamptz not null default now()
);
alter table public.lazy_members enable row level security;  -- 정책 없음 = anon 접근 불가
revoke all on public.lazy_members from anon, authenticated;

-- 비밀번호 확인 (없으면 새로 등록). 'claimed' | 'ok', 틀리면 예외
create or replace function public.lazy_member_check(p_name text, p_pin text)
returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  n text := btrim(coalesce(p_name, ''));
  m public.lazy_members;
begin
  if n = '' or char_length(n) > 20 then raise exception '닉네임을 확인해 주세요'; end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then raise exception '비밀번호는 숫자 4자리예요'; end if;
  select * into m from public.lazy_members where user_name = n for update;
  if not found then
    insert into public.lazy_members (user_name, pin_hash) values (n, crypt(p_pin, gen_salt('bf')));
    return 'claimed';
  end if;
  if m.locked_until is not null and m.locked_until > now() then
    raise exception '비밀번호를 여러 번 틀려서 잠겼어요. 10분 뒤 다시 해 주세요';
  end if;
  if m.pin_hash = crypt(p_pin, m.pin_hash) then
    update public.lazy_members set fail_count = 0, locked_until = null where user_name = n;
    return 'ok';
  end if;
  update public.lazy_members
     set fail_count = m.fail_count + 1,
         locked_until = case when m.fail_count + 1 >= 5 then now() + interval '10 minutes' else null end
   where user_name = n;
  return 'wrong';
end $$;

-- 이 닉네임에 비밀번호가 있는지 (안내 문구용)
create or replace function public.lazy_member_exists(p_name text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lazy_members where user_name = btrim(coalesce(p_name, '')));
$$;

-- 출석 (판정은 기존 트리거가 서버 시간으로). 비밀번호가 틀리면 null
create or replace function public.lazy_checkin(p_room uuid, p_name text, p_pin text, p_todo text)
returns public.lazy_checkins
language plpgsql security definer set search_path = public, extensions as $$
declare
  r text;
  c public.lazy_checkins;
  n text := btrim(coalesce(p_name, ''));
begin
  r := public.lazy_member_check(n, p_pin);
  if r = 'wrong' then return null; end if;  -- 틀린 횟수가 저장되도록 예외 대신 null
  if char_length(btrim(coalesce(p_todo, ''))) = 0 then raise exception '오늘 할 일 1줄을 적어 주세요'; end if;
  select * into c from public.lazy_checkins
   where room_id is not distinct from p_room and user_name = n and date = (now() at time zone 'Asia/Seoul')::date;
  if found then return c; end if;
  insert into public.lazy_checkins (room_id, user_name, todo_text)
  values (p_room, n, left(btrim(p_todo), 80))
  returning * into c;
  return c;
end $$;

-- 내 출석 고치기: 할 일 문구, 완주 체크
create or replace function public.lazy_checkin_update(p_id uuid, p_pin text, p_todo text, p_complete boolean)
returns public.lazy_checkins
language plpgsql security definer set search_path = public, extensions as $$
declare
  c public.lazy_checkins;
  r text;
begin
  select * into c from public.lazy_checkins where id = p_id;
  if not found then raise exception '출석 기록을 찾지 못했어요'; end if;
  r := public.lazy_member_check(c.user_name, p_pin);
  if r = 'wrong' then return null; end if;  -- 틀린 횟수가 저장되도록 예외 대신 null
  update public.lazy_checkins
     set todo_text    = coalesce(left(btrim(p_todo), 80), todo_text),
         is_completed = coalesce(p_complete, is_completed)
   where id = p_id
  returning * into c;
  return c;
end $$;

-- 호스트: 닉네임 비밀번호 초기화 (다음 출석 때 새로 정해요)
create or replace function public.lazy_admin_reset_member(p_pin text, p_name text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare k int;
begin
  if not exists (select 1 from public.lazy_admin a where a.pin_hash = crypt(p_pin, a.pin_hash)) then
    raise exception 'invalid pin';
  end if;
  delete from public.lazy_members where user_name = btrim(coalesce(p_name, ''));
  get diagnostics k = row_count;
  return k > 0;
end $$;

-- 이제 출석은 위 함수로만 (직접 쓰기 막기)
drop policy if exists "lazy_checkins insert" on public.lazy_checkins;
drop policy if exists "lazy_checkins update" on public.lazy_checkins;
revoke insert, update, delete on public.lazy_checkins from anon, authenticated;

revoke all on function public.lazy_member_check(text, text) from public, anon, authenticated;
revoke all on function public.lazy_member_exists(text) from public;
revoke all on function public.lazy_checkin(uuid, text, text, text) from public;
revoke all on function public.lazy_checkin_update(uuid, text, text, boolean) from public;
revoke all on function public.lazy_admin_reset_member(text, text) from public;
grant execute on function public.lazy_member_exists(text) to anon, authenticated;
grant execute on function public.lazy_checkin(uuid, text, text, text) to anon, authenticated;
grant execute on function public.lazy_checkin_update(uuid, text, text, boolean) to anon, authenticated;
grant execute on function public.lazy_admin_reset_member(text, text) to anon, authenticated;
