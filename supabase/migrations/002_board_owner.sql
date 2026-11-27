-- 002: 커뮤니티 보드 — 내 글 고치기·거두기, 신고, 오늘의 노동요
-- 이미 schema.sql 을 실행한 프로젝트에 한 번 더 실행해요. (여러 번 실행해도 안전)

-- 글쓴이 확인용: 브라우저에만 있는 무작위 키의 sha256 (키 자체는 서버에 없음)
alter table public.lazy_board add column if not exists owner_hash text check (owner_hash is null or char_length(owner_hash) = 64);

-- 종류 추가: song(노동요), report(신고)
alter table public.lazy_board drop constraint if exists lazy_board_kind_check;
alter table public.lazy_board add constraint lazy_board_kind_check
  check (kind in ('daily','photo','tree','lunch','join','profile','rolling','news','like','feedback','song','report'));

-- 바라는 점·신고는 호스트만 읽어요
drop policy if exists "lazy_board read" on public.lazy_board;
create policy "lazy_board read" on public.lazy_board for select to anon, authenticated using (kind not in ('feedback','report'));

-- 내 글 고치기 (글 내용만)
create or replace function public.lazy_board_edit(p_id uuid, p_key text, p_text text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  if p_key is null or char_length(p_key) < 16 then return false; end if;
  update public.lazy_board
     set text = left(coalesce(p_text, ''), 300)
   where id = p_id
     and owner_hash = encode(digest(p_key, 'sha256'), 'hex')
     and kind in ('news','rolling','song','lunch','daily');
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- 내 글 거두기
create or replace function public.lazy_board_remove(p_id uuid, p_key text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  if p_key is null or char_length(p_key) < 16 then return false; end if;
  delete from public.lazy_board
   where id = p_id and owner_hash = encode(digest(p_key, 'sha256'), 'hex');
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- 호스트: 바라는 점 + 신고 읽기, 신고된 글 내리기
create or replace function public.lazy_admin_feedback(p_pin text, p_room_id uuid)
returns setof public.lazy_board
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from public.lazy_admin a where a.pin_hash = crypt(p_pin, a.pin_hash)) then
    raise exception 'invalid pin';
  end if;
  return query select * from public.lazy_board b
    where b.kind in ('feedback','report') and (p_room_id is null or b.room_id = p_room_id)
    order by b.created_at desc limit 300;
end $$;

create or replace function public.lazy_admin_remove(p_pin text, p_id uuid)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  if not exists (select 1 from public.lazy_admin a where a.pin_hash = crypt(p_pin, a.pin_hash)) then
    raise exception 'invalid pin';
  end if;
  delete from public.lazy_board where id = p_id;
  get diagnostics n = row_count;
  return n > 0;
end $$;

revoke all on function public.lazy_board_edit(uuid, text, text) from public;
revoke all on function public.lazy_board_remove(uuid, text) from public;
revoke all on function public.lazy_admin_remove(text, uuid) from public;
grant execute on function public.lazy_board_edit(uuid, text, text) to anon, authenticated;
grant execute on function public.lazy_board_remove(uuid, text) to anon, authenticated;
grant execute on function public.lazy_admin_remove(text, uuid) to anon, authenticated;
