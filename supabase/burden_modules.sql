-- The Burden â€” module tables
-- Run this against an existing project (safe to re-run). Fresh installs can
-- run schema.sql, which already contains these definitions.

-- ============================================================
-- daily_logs â€” Daily Bento (hydration, sleep, one thing, damage report)
-- ============================================================
create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null default current_date,
  water_count smallint not null default 0 check (water_count between 0 and 8),
  sleep_hours numeric(3, 1) not null default 7.0 check (sleep_hours between 0 and 12),
  non_negotiables jsonb not null default '["","",""]'::jsonb,
  damage_report text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);

alter table public.daily_logs
  add column if not exists log_date date not null default current_date,
  add column if not exists water_count smallint not null default 0,
  add column if not exists sleep_hours numeric(3, 1) not null default 7.0,
  add column if not exists non_negotiables jsonb not null default '["","",""]'::jsonb,
  add column if not exists damage_report text not null default '',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_daily_logs_user_date
  on public.daily_logs (user_id, log_date);

-- ============================================================
-- quit_streaks â€” HELD THE LINE
-- ============================================================
create table if not exists public.quit_streaks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  slip_count integer not null default 0 check (slip_count >= 0),
  last_reset_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_quit_streaks_user_id
  on public.quit_streaks (user_id);

-- ============================================================
-- life_wheel â€” Balance & Year radar scores
-- ============================================================
create table if not exists public.life_wheel (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  mind smallint not null default 5 check (mind between 0 and 10),
  body smallint not null default 5 check (body between 0 and 10),
  craft smallint not null default 5 check (craft between 0 and 10),
  money smallint not null default 5 check (money between 0 and 10),
  discipline smallint not null default 5 check (discipline between 0 and 10),
  peace smallint not null default 5 check (peace between 0 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================
-- focus_nodes â€” 2027 Focus mind map (pillars + sub-goals)
-- ============================================================
create table if not exists public.focus_nodes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  parent_id uuid references public.focus_nodes (id) on delete cascade,
  label text not null,
  completed boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.focus_nodes
  add column if not exists parent_id uuid references public.focus_nodes (id) on delete cascade,
  add column if not exists label text not null default '',
  add column if not exists completed boolean not null default false,
  add column if not exists position integer not null default 0,
  add column if not exists created_at timestamptz not null default now();

create index if not exists idx_focus_nodes_user_parent
  on public.focus_nodes (user_id, parent_id);

-- ============================================================
-- time_blocks â€” Weekly time-blocking schedule
-- day_of_week: 0 = Monday â€¦ 6 = Sunday
-- ============================================================
create table if not exists public.time_blocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_hour numeric(4, 1) not null check (start_hour >= 5 and start_hour <= 23.5),
  duration_hours numeric(3, 1) not null default 1.0 check (duration_hours >= 0.5 and duration_hours <= 4),
  category text not null default 'work' check (category in ('work', 'body', 'recovery', 'burden')),
  created_at timestamptz not null default now()
);

alter table public.time_blocks
  add column if not exists title text not null default '',
  add column if not exists day_of_week smallint not null default 0,
  add column if not exists start_hour numeric(4, 1) not null default 9.0,
  add column if not exists duration_hours numeric(3, 1) not null default 1.0,
  add column if not exists category text not null default 'work',
  add column if not exists created_at timestamptz not null default now();

create index if not exists idx_time_blocks_user_day
  on public.time_blocks (user_id, day_of_week, start_hour);

-- ============================================================
-- Row Level Security â€” every row is owned by auth.uid()
-- ============================================================
alter table public.daily_logs enable row level security;
alter table public.quit_streaks enable row level security;
alter table public.life_wheel enable row level security;
alter table public.focus_nodes enable row level security;
alter table public.time_blocks enable row level security;

-- daily_logs
drop policy if exists "daily_logs_select_own" on public.daily_logs;
create policy "daily_logs_select_own" on public.daily_logs
  for select using (auth.uid () = user_id);
drop policy if exists "daily_logs_insert_own" on public.daily_logs;
create policy "daily_logs_insert_own" on public.daily_logs
  for insert with check (auth.uid () = user_id);
drop policy if exists "daily_logs_update_own" on public.daily_logs;
create policy "daily_logs_update_own" on public.daily_logs
  for update using (auth.uid () = user_id) with check (auth.uid () = user_id);
drop policy if exists "daily_logs_delete_own" on public.daily_logs;
create policy "daily_logs_delete_own" on public.daily_logs
  for delete using (auth.uid () = user_id);

-- quit_streaks
drop policy if exists "quit_streaks_select_own" on public.quit_streaks;
create policy "quit_streaks_select_own" on public.quit_streaks
  for select using (auth.uid () = user_id);
drop policy if exists "quit_streaks_insert_own" on public.quit_streaks;
create policy "quit_streaks_insert_own" on public.quit_streaks
  for insert with check (auth.uid () = user_id);
drop policy if exists "quit_streaks_update_own" on public.quit_streaks;
create policy "quit_streaks_update_own" on public.quit_streaks
  for update using (auth.uid () = user_id) with check (auth.uid () = user_id);
drop policy if exists "quit_streaks_delete_own" on public.quit_streaks;
create policy "quit_streaks_delete_own" on public.quit_streaks
  for delete using (auth.uid () = user_id);

-- life_wheel
drop policy if exists "life_wheel_select_own" on public.life_wheel;
create policy "life_wheel_select_own" on public.life_wheel
  for select using (auth.uid () = user_id);
drop policy if exists "life_wheel_insert_own" on public.life_wheel;
create policy "life_wheel_insert_own" on public.life_wheel
  for insert with check (auth.uid () = user_id);
drop policy if exists "life_wheel_update_own" on public.life_wheel;
create policy "life_wheel_update_own" on public.life_wheel
  for update using (auth.uid () = user_id) with check (auth.uid () = user_id);
drop policy if exists "life_wheel_delete_own" on public.life_wheel;
create policy "life_wheel_delete_own" on public.life_wheel
  for delete using (auth.uid () = user_id);

-- focus_nodes
drop policy if exists "focus_nodes_select_own" on public.focus_nodes;
create policy "focus_nodes_select_own" on public.focus_nodes
  for select using (auth.uid () = user_id);
drop policy if exists "focus_nodes_insert_own" on public.focus_nodes;
create policy "focus_nodes_insert_own" on public.focus_nodes
  for insert with check (auth.uid () = user_id);
drop policy if exists "focus_nodes_update_own" on public.focus_nodes;
create policy "focus_nodes_update_own" on public.focus_nodes
  for update using (auth.uid () = user_id) with check (auth.uid () = user_id);
drop policy if exists "focus_nodes_delete_own" on public.focus_nodes;
create policy "focus_nodes_delete_own" on public.focus_nodes
  for delete using (auth.uid () = user_id);

-- time_blocks
drop policy if exists "time_blocks_select_own" on public.time_blocks;
create policy "time_blocks_select_own" on public.time_blocks
  for select using (auth.uid () = user_id);
drop policy if exists "time_blocks_insert_own" on public.time_blocks;
create policy "time_blocks_insert_own" on public.time_blocks
  for insert with check (auth.uid () = user_id);
drop policy if exists "time_blocks_update_own" on public.time_blocks;
create policy "time_blocks_update_own" on public.time_blocks
  for update using (auth.uid () = user_id) with check (auth.uid () = user_id);
drop policy if exists "time_blocks_delete_own" on public.time_blocks;
create policy "time_blocks_delete_own" on public.time_blocks
  for delete using (auth.uid () = user_id);

