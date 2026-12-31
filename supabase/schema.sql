-- Habit Tracker schema
-- Run in the Supabase SQL Editor or via `supabase db push`.

-- ============================================================
-- Tables
-- ============================================================

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  icon text,
  color text,
  frequency text not null default 'daily',
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create index idx_habits_user_id on public.habits (user_id);

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  completed_on date not null default current_date,
  note text,
  created_at timestamptz not null default now(),
  unique (habit_id, completed_on)
);

create index idx_habit_logs_user_id on public.habit_logs (user_id);
create index idx_habit_logs_habit_id on public.habit_logs (habit_id, completed_on);

create table public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  habit_id uuid references public.habits (id) on delete set null,
  duration_minutes integer not null,
  started_at timestamptz not null default now(),
  completed boolean not null default true
);

create index idx_focus_sessions_user_id on public.focus_sessions (user_id);

-- ============================================================
-- Row Level Security
-- ============================================================

alter table public.profiles enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.focus_sessions enable row level security;

-- profiles
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid () = id);
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid () = id);
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid () = id) with check (auth.uid () = id);

-- habits
create policy "habits_select_own" on public.habits
  for select using (auth.uid () = user_id);
create policy "habits_insert_own" on public.habits
  for insert with check (auth.uid () = user_id);
create policy "habits_update_own" on public.habits
  for update using (auth.uid () = user_id) with check (auth.uid () = user_id);
create policy "habits_delete_own" on public.habits
  for delete using (auth.uid () = user_id);

-- habit_logs
create policy "habit_logs_select_own" on public.habit_logs
  for select using (auth.uid () = user_id);
create policy "habit_logs_insert_own" on public.habit_logs
  for insert with check (auth.uid () = user_id);
create policy "habit_logs_update_own" on public.habit_logs
  for update using (auth.uid () = user_id) with check (auth.uid () = user_id);
create policy "habit_logs_delete_own" on public.habit_logs
  for delete using (auth.uid () = user_id);

-- focus_sessions
create policy "focus_sessions_select_own" on public.focus_sessions
  for select using (auth.uid () = user_id);
create policy "focus_sessions_insert_own" on public.focus_sessions
  for insert with check (auth.uid () = user_id);
create policy "focus_sessions_update_own" on public.focus_sessions
  for update using (auth.uid () = user_id) with check (auth.uid () = user_id);
create policy "focus_sessions_delete_own" on public.focus_sessions
  for delete using (auth.uid () = user_id);

-- ============================================================
-- on_auth_user_created trigger: profile + 5 starter habits
-- ============================================================

create or replace function public.handle_new_user ()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;

  insert into public.habits (user_id, name, icon, frequency)
  values
    (new.id, 'Drink water', 'ðŸ’§', 'daily'),
    (new.id, 'Morning walk', 'ðŸš¶', 'daily'),
    (new.id, 'Read 20 minutes', 'ðŸ“–', 'daily'),
    (new.id, 'Meditate', 'ðŸ§˜', 'daily'),
    (new.id, 'Sleep by 11pm', 'ðŸ˜´', 'daily')
  on conflict do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user ();

-- ============================================================
-- Burden modules (also available standalone in supabase/burden_modules.sql)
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

create index if not exists idx_daily_logs_user_date on public.daily_logs (user_id, log_date);

create table if not exists public.quit_streaks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  slip_count integer not null default 0 check (slip_count >= 0),
  last_reset_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_quit_streaks_user_id on public.quit_streaks (user_id);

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

create table if not exists public.focus_nodes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  parent_id uuid references public.focus_nodes (id) on delete cascade,
  label text not null,
  completed boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_focus_nodes_user_parent on public.focus_nodes (user_id, parent_id);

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

create index if not exists idx_time_blocks_user_day on public.time_blocks (user_id, day_of_week, start_hour);

alter table public.daily_logs enable row level security;
alter table public.quit_streaks enable row level security;
alter table public.life_wheel enable row level security;
alter table public.focus_nodes enable row level security;
alter table public.time_blocks enable row level security;

create policy "daily_logs_select_own" on public.daily_logs for select using (auth.uid () = user_id);
create policy "daily_logs_insert_own" on public.daily_logs for insert with check (auth.uid () = user_id);
create policy "daily_logs_update_own" on public.daily_logs for update using (auth.uid () = user_id) with check (auth.uid () = user_id);
create policy "daily_logs_delete_own" on public.daily_logs for delete using (auth.uid () = user_id);
create policy "quit_streaks_select_own" on public.quit_streaks for select using (auth.uid () = user_id);
create policy "quit_streaks_insert_own" on public.quit_streaks for insert with check (auth.uid () = user_id);
create policy "quit_streaks_update_own" on public.quit_streaks for update using (auth.uid () = user_id) with check (auth.uid () = user_id);
create policy "quit_streaks_delete_own" on public.quit_streaks for delete using (auth.uid () = user_id);
create policy "life_wheel_select_own" on public.life_wheel for select using (auth.uid () = user_id);
create policy "life_wheel_insert_own" on public.life_wheel for insert with check (auth.uid () = user_id);
create policy "life_wheel_update_own" on public.life_wheel for update using (auth.uid () = user_id) with check (auth.uid () = user_id);
create policy "life_wheel_delete_own" on public.life_wheel for delete using (auth.uid () = user_id);
create policy "focus_nodes_select_own" on public.focus_nodes for select using (auth.uid () = user_id);
create policy "focus_nodes_insert_own" on public.focus_nodes for insert with check (auth.uid () = user_id);
create policy "focus_nodes_update_own" on public.focus_nodes for update using (auth.uid () = user_id) with check (auth.uid () = user_id);
create policy "focus_nodes_delete_own" on public.focus_nodes for delete using (auth.uid () = user_id);
create policy "time_blocks_select_own" on public.time_blocks for select using (auth.uid () = user_id);
create policy "time_blocks_insert_own" on public.time_blocks for insert with check (auth.uid () = user_id);
create policy "time_blocks_update_own" on public.time_blocks for update using (auth.uid () = user_id) with check (auth.uid () = user_id);
create policy "time_blocks_delete_own" on public.time_blocks for delete using (auth.uid () = user_id);


