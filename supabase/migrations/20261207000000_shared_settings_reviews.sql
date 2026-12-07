-- 여러 PC가 함께 쓰는 데이터: 설정(요율·규칙)과 처리 기록(승인·보류·원인·메모·처리 시간)
-- 급여 원본(엑셀 내용)과 점검 결과는 저장하지 않는다. 그것들은 각자의 브라우저(IndexedDB)에만 있다.

-- 설정: 한 줄(id = 'app')
create table public.app_settings (
  id text primary key default 'app' check (id = 'app'),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null
);

-- 처리 기록: 같은 급여 대장 쌍(session_fp)의 항목(item_key)별 한 줄
-- session_fp는 두 파일의 내용으로 만든 SHA-256 지문이라 같은 파일을 올린 PC끼리 기록을 공유한다
create table public.reviews (
  session_fp text not null check (session_fp ~ '^[0-9a-f]{64}$'),
  item_key text not null check (char_length(item_key) between 1 and 200),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  primary key (session_fp, item_key)
);

create index reviews_updated_at_idx on public.reviews (session_fp, updated_at desc);

-- updated_at·updated_by는 서버가 채운다 (클라이언트 값 무시)
create function public.touch_row() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

create trigger app_settings_touch before insert or update on public.app_settings
  for each row execute function public.touch_row();
create trigger reviews_touch before insert or update on public.reviews
  for each row execute function public.touch_row();

-- 접근 제한: 로그인한 사용자만. 가입이 막혀 있어 관리자가 만든 계정만 로그인할 수 있다
alter table public.app_settings enable row level security;
alter table public.reviews enable row level security;

revoke all on public.app_settings, public.reviews from anon;
grant select, insert, update on public.app_settings to authenticated;
grant select, insert, update, delete on public.reviews to authenticated;

create policy "로그인 사용자 설정 읽기" on public.app_settings for select to authenticated using (true);
create policy "로그인 사용자 설정 쓰기" on public.app_settings for insert to authenticated with check (true);
create policy "로그인 사용자 설정 고치기" on public.app_settings for update to authenticated using (true) with check (true);

create policy "로그인 사용자 기록 읽기" on public.reviews for select to authenticated using (true);
create policy "로그인 사용자 기록 쓰기" on public.reviews for insert to authenticated with check (true);
create policy "로그인 사용자 기록 고치기" on public.reviews for update to authenticated using (true) with check (true);
create policy "로그인 사용자 기록 지우기" on public.reviews for delete to authenticated using (true);
