begin;

create table if not exists public.radar_daily_check_ins (
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_on date not null,
  recorded_at timestamptz not null,
  symptoms text[] not null check (cardinality(symptoms) between 1 and 36),
  moods text[] not null default '{}' check (cardinality(moods) <= 6),
  weather_sample jsonb,
  primary key (user_id, recorded_on),
  check (recorded_on = (recorded_at at time zone 'Asia/Tokyo')::date)
);
alter table public.radar_daily_check_ins enable row level security;
revoke all on public.radar_daily_check_ins from public, anon, authenticated;
grant select, insert, update on public.radar_daily_check_ins to service_role;

alter table public.guest_experiences_v126
  add column if not exists daily_check_in jsonb;

-- The established guest claim copies the entry for today's care. Trial Tokyo
-- weather is not carried into the member's correction data.
create or replace function public.claim_radar_daily_check_in() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.claimed_by is null and new.claimed_by is not null
      and new.daily_check_in is not null and new.expires_at > now() then
    insert into public.radar_daily_check_ins (user_id, recorded_on, recorded_at, symptoms, moods)
    values (
      new.claimed_by,
      (new.daily_check_in->>'recorded_on')::date,
      (new.daily_check_in->>'recorded_at')::timestamptz,
      array(select jsonb_array_elements_text(new.daily_check_in->'symptoms')),
      array(select jsonb_array_elements_text(new.daily_check_in->'moods'))
    )
    on conflict (user_id, recorded_on) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.claim_radar_daily_check_in() from public, anon, authenticated;
drop trigger if exists claim_radar_daily_check_in on public.guest_experiences_v126;
create trigger claim_radar_daily_check_in after update of claimed_by on public.guest_experiences_v126
  for each row execute function public.claim_radar_daily_check_in();

commit;
