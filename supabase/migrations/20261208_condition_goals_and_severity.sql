begin;
alter table public.diagnosis_events add column if not exists care_goal text;
alter table public.radar_daily_check_ins add column if not exists severity text check (severity in ('mild','moderate','strong'));

create or replace function public.claim_radar_daily_check_in() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.claimed_by is null and new.claimed_by is not null
      and new.daily_check_in is not null and new.expires_at > now() then
    insert into public.radar_daily_check_ins (user_id, recorded_on, recorded_at, symptoms, moods, severity)
    values (
      new.claimed_by,
      (new.daily_check_in->>'recorded_on')::date,
      (new.daily_check_in->>'recorded_at')::timestamptz,
      array(select jsonb_array_elements_text(new.daily_check_in->'symptoms')),
      array(select jsonb_array_elements_text(new.daily_check_in->'moods')),
      new.daily_check_in->>'severity'
    )
    on conflict (user_id, recorded_on) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.claim_radar_daily_check_in() from public, anon, authenticated;

commit;
