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
    (new.id, 'Drink water', '💧', 'daily'),
    (new.id, 'Morning walk', '🚶', 'daily'),
    (new.id, 'Read 20 minutes', '📖', 'daily'),
    (new.id, 'Meditate', '🧘', 'daily'),
    (new.id, 'Sleep by 11pm', '😴', 'daily')
  on conflict do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user ();
