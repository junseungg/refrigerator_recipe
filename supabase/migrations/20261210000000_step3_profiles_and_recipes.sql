-- PRD Step 3: 프로필과 저장 레시피. 기존 public.todos 는 건드리지 않는다.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 2 and 20),
  default_servings int not null default 2 check (default_servings between 1 and 6),
  excluded_ingredients text[] not null default '{}'
    check (cardinality(excluded_ingredients) <= 20),
  created_at timestamptz not null default now()
);

create table public.saved_recipes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  summary text check (char_length(summary) <= 200),
  servings int,
  time_minutes int,
  difficulty text,
  ingredients jsonb not null check (pg_column_size(ingredients) <= 20000),
  steps jsonb not null check (pg_column_size(steps) <= 40000),
  tips text check (char_length(tips) <= 300),
  source_ingredients jsonb not null default '[]'
    check (pg_column_size(source_ingredients) <= 10000),
  ingredients_hash text not null,
  created_at timestamptz not null default now(),
  unique (user_id, title, ingredients_hash)
);

create index saved_recipes_user_created_idx
  on public.saved_recipes (user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.saved_recipes enable row level security;

-- 필요한 권한만 준다. 비로그인(anon)은 접근할 수 없다.
revoke all on public.profiles, public.saved_recipes from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.saved_recipes to authenticated;
grant select, insert, update, delete on public.profiles, public.saved_recipes to service_role;

create policy "profiles_select_own" on public.profiles for select
  to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles for insert
  to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles for update
  to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "recipes_select_own" on public.saved_recipes for select
  to authenticated using ((select auth.uid()) = user_id);
create policy "recipes_insert_own" on public.saved_recipes for insert
  to authenticated with check ((select auth.uid()) = user_id);
create policy "recipes_delete_own" on public.saved_recipes for delete
  to authenticated using ((select auth.uid()) = user_id);
