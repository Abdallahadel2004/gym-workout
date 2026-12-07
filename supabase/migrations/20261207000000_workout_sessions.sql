create table public.workout_sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id text not null,
  payload jsonb,
  primary key (user_id, session_id),
  constraint workout_session_payload check (
    payload is null or (
      jsonb_typeof(payload) = 'object'
      and payload ->> 'id' = session_id
      and jsonb_typeof(payload -> 'exercises') = 'array'
    ) is true
  )
);

alter table public.workout_sessions enable row level security;

revoke all on public.workout_sessions from public, anon, authenticated;
grant select, insert, update on public.workout_sessions to authenticated;

create policy "Read own workout sessions" on public.workout_sessions
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Save own workout sessions" on public.workout_sessions
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "Clear own workout sessions" on public.workout_sessions
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and payload is null);
