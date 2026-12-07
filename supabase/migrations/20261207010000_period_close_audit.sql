-- 월 마감과 감사 기록
-- - period_closes: 급여 대장 쌍(session_fp)의 점검을 끝냈다는 표시. 있으면 그 쌍의 처리 기록(reviews)은 서버에서 고칠 수 없다
-- - audit_log: 누가 언제 무엇을 바꿨는지. 쓰기·읽기만 되고 고치거나 지울 수 없다 (추가 전용)

create table public.period_closes (
  session_fp text primary key check (session_fp ~ '^[0-9a-f]{64}$'),
  closed_at timestamptz not null default now(),
  closed_by uuid default auth.uid() references auth.users (id) on delete set null,
  closed_by_email text,
  summary jsonb not null default '{}'::jsonb
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  session_fp text not null check (session_fp ~ '^[0-9a-f]{64}$'),
  item_key text check (item_key is null or char_length(item_key) between 1 and 200),
  action text not null check (action in ('statusChanged', 'causeChanged', 'memoEdited', 'bulkHold', 'closed', 'reopened')),
  detail jsonb not null default '{}'::jsonb check (pg_column_size(detail) < 4096),
  -- 화면에서 일어난 시각 (오프라인이었다 나중에 올라와도 실제 시각을 남김)
  client_at text not null check (char_length(client_at) between 10 and 40),
  -- 서버가 받은 시각·사용자 (클라이언트 값 무시)
  recorded_at timestamptz not null default now(),
  actor uuid default auth.uid() references auth.users (id) on delete set null,
  actor_email text
);

create index audit_log_fp_idx on public.audit_log (session_fp, id);

-- 누가·언제는 서버가 채운다
create function public.stamp_close() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.closed_at := now();
  new.closed_by := auth.uid();
  new.closed_by_email := auth.jwt() ->> 'email';
  return new;
end;
$$;

create function public.stamp_audit() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.recorded_at := now();
  new.actor := auth.uid();
  new.actor_email := auth.jwt() ->> 'email';
  return new;
end;
$$;

create trigger period_closes_stamp before insert on public.period_closes
  for each row execute function public.stamp_close();
create trigger audit_log_stamp before insert on public.audit_log
  for each row execute function public.stamp_audit();

alter table public.period_closes enable row level security;
alter table public.audit_log enable row level security;

-- 기본 권한을 모두 빼고 필요한 것만 준다
revoke all on public.period_closes, public.audit_log from anon, authenticated;
grant select, insert, delete on public.period_closes to authenticated;
grant select, insert on public.audit_log to authenticated;

create policy "로그인 사용자 마감 읽기" on public.period_closes for select to authenticated using (true);
create policy "로그인 사용자 마감" on public.period_closes for insert to authenticated with check (true);
create policy "로그인 사용자 마감 해제" on public.period_closes for delete to authenticated using (true);

create policy "로그인 사용자 감사 기록 읽기" on public.audit_log for select to authenticated using (true);
create policy "로그인 사용자 감사 기록 쓰기" on public.audit_log for insert to authenticated with check (true);
-- update·delete 정책이 없으므로 감사 기록은 고치거나 지울 수 없다

-- 마감된 쌍의 처리 기록은 고칠 수 없다
create function public.is_closed(fp text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.period_closes c where c.session_fp = fp);
$$;
revoke all on function public.is_closed(text) from public, anon;
grant execute on function public.is_closed(text) to authenticated;

drop policy "로그인 사용자 기록 쓰기" on public.reviews;
drop policy "로그인 사용자 기록 고치기" on public.reviews;
drop policy "로그인 사용자 기록 지우기" on public.reviews;

create policy "로그인 사용자 기록 쓰기 (마감 전)" on public.reviews for insert to authenticated
  with check (not public.is_closed(session_fp));
create policy "로그인 사용자 기록 고치기 (마감 전)" on public.reviews for update to authenticated
  using (not public.is_closed(session_fp)) with check (not public.is_closed(session_fp));
create policy "로그인 사용자 기록 지우기 (마감 전)" on public.reviews for delete to authenticated
  using (not public.is_closed(session_fp));
