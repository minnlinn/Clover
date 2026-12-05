-- Clover's first production schema.
-- Run this migration in Supabase before deploying the database-backed frontend.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Friend',
  leaf_color text not null default '#f49ab5',
  care_view text not null default 'simple' check (care_view in ('simple', 'family')),
  large_text boolean not null default false,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.circles (
  id uuid primary key default extensions.gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  subtitle text not null default '',
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.circle_members (
  circle_id uuid not null references public.circles(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (circle_id, profile_id)
);

create table if not exists public.circle_invitations (
  id uuid primary key default extensions.gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  email extensions.citext not null,
  token_hash text not null unique,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.diary_entries (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  circle_id uuid references public.circles(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  caption text not null default '',
  entry_date date not null default current_date,
  visibility text not null default 'private' check (visibility in ('private', 'shared')),
  entry_type text not null default 'text' check (entry_type in ('text', 'photo', 'voice')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (visibility = 'private' or circle_id is not null)
);

create table if not exists public.diary_media (
  id uuid primary key default extensions.gen_random_uuid(),
  entry_id uuid not null references public.diary_entries(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null unique,
  media_type text not null check (media_type in ('photo', 'voice')),
  mime_type text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  circle_id uuid references public.circles(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  for_name text not null default '',
  with_person text not null default '',
  location text not null default '',
  appointment_date date not null,
  appointment_time time,
  reminder text not null default '1 day before',
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.appointment_access (
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'viewer' check (role in ('viewer', 'editor')),
  created_at timestamptz not null default now(),
  primary key (appointment_id, profile_id)
);

create table if not exists public.reminders (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  circle_id uuid references public.circles(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  due_on date not null default current_date,
  due_at time,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.check_ins (
  id uuid primary key default extensions.gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  circle_id uuid references public.circles(id) on delete set null,
  checked_on date not null default current_date,
  checked_at timestamptz not null default now(),
  place text not null default '',
  unique (profile_id, circle_id, checked_on)
);

create table if not exists public.location_shares (
  id uuid primary key default extensions.gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy double precision,
  shared_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (circle_id, profile_id)
);

create table if not exists public.game_players (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 48),
  created_at timestamptz not null default now()
);

create table if not exists public.game_wins (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  player_id uuid not null references public.game_players(id) on delete cascade,
  difficulty integer not null check (difficulty between 1 and 10),
  completed_on date not null default current_date,
  points integer not null check (points > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default extensions.gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists diary_entries_owner_date_idx on public.diary_entries(owner_id, entry_date desc);
create index if not exists diary_entries_circle_date_idx on public.diary_entries(circle_id, entry_date desc);
create index if not exists diary_media_entry_idx on public.diary_media(entry_id);
create index if not exists appointments_owner_date_idx on public.appointments(owner_id, appointment_date, appointment_time);
create index if not exists appointments_circle_date_idx on public.appointments(circle_id, appointment_date, appointment_time);
create index if not exists reminders_owner_due_idx on public.reminders(owner_id, due_on);
create index if not exists notifications_profile_created_idx on public.notifications(profile_id, created_at desc);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists circles_set_updated_at on public.circles;
create trigger circles_set_updated_at before update on public.circles
for each row execute function public.set_updated_at();

drop trigger if exists diary_entries_set_updated_at on public.diary_entries;
create trigger diary_entries_set_updated_at before update on public.diary_entries
for each row execute function public.set_updated_at();

drop trigger if exists appointments_set_updated_at on public.appointments;
create trigger appointments_set_updated_at before update on public.appointments
for each row execute function public.set_updated_at();

drop trigger if exists reminders_set_updated_at on public.reminders;
create trigger reminders_set_updated_at before update on public.reminders
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), nullif(split_part(new.email, '@', 1), ''), 'Friend')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.add_circle_owner()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.circle_members (circle_id, profile_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict (circle_id, profile_id) do update set role = 'owner';
  return new;
end;
$$;

drop trigger if exists on_circle_created on public.circles;
create trigger on_circle_created
  after insert on public.circles
  for each row execute function public.add_circle_owner();

create or replace function public.is_circle_member(p_circle_id uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.circle_members
    where circle_id = p_circle_id and profile_id = auth.uid()
  );
$$;

create or replace function public.can_view_profile(p_profile_id uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select p_profile_id = auth.uid() or exists (
    select 1
    from public.circle_members mine
    join public.circle_members theirs on theirs.circle_id = mine.circle_id
    where mine.profile_id = auth.uid() and theirs.profile_id = p_profile_id
  );
$$;

create or replace function public.can_edit_appointment(p_appointment_id uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.appointments a
    where a.id = p_appointment_id and (
      a.owner_id = auth.uid()
      or (a.circle_id is not null and public.is_circle_member(a.circle_id))
      or exists (
        select 1 from public.appointment_access aa
        where aa.appointment_id = a.id and aa.profile_id = auth.uid() and aa.role = 'editor'
      )
    )
  );
$$;

create or replace function public.has_appointment_access(p_appointment_id uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.appointment_access aa
    where aa.appointment_id = p_appointment_id and aa.profile_id = auth.uid()
  );
$$;

create or replace function public.is_appointment_owner(p_appointment_id uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.appointments a
    where a.id = p_appointment_id and a.owner_id = auth.uid()
  );
$$;

create or replace function public.appointment_owner_unchanged(p_appointment_id uuid, p_owner_id uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (select 1 from public.appointments where id = p_appointment_id and owner_id = p_owner_id);
$$;

create or replace function public.appointment_creator_unchanged(p_appointment_id uuid, p_created_by uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (select 1 from public.appointments where id = p_appointment_id and created_by = p_created_by);
$$;

create or replace function public.create_circle_invitation(p_circle_id uuid, p_email text)
returns table (token text, expires_at timestamptz)
language plpgsql
security definer set search_path = ''
as $$
declare
  raw_token text := encode(extensions.gen_random_bytes(24), 'hex');
  expiry timestamptz := now() + interval '7 days';
begin
  if not public.is_circle_member(p_circle_id) then
    raise exception 'You are not a member of this circle';
  end if;
  if nullif(trim(p_email), '') is null then
    raise exception 'An email address is required';
  end if;

  insert into public.circle_invitations (circle_id, email, token_hash, invited_by, expires_at)
  values (p_circle_id, lower(trim(p_email)), encode(extensions.digest(raw_token, 'sha256'), 'hex'), auth.uid(), expiry);

  return query select raw_token, expiry;
end;
$$;

create or replace function public.accept_circle_invitation(p_token text)
returns uuid
language plpgsql
security definer set search_path = ''
as $$
declare
  invitation public.circle_invitations%rowtype;
  current_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  select * into invitation
  from public.circle_invitations
  where token_hash = encode(extensions.digest(trim(p_token), 'sha256'), 'hex')
    and accepted_at is null
    and expires_at > now()
    and email = current_email::extensions.citext
  for update;

  if not found then
    raise exception 'This invitation is invalid, expired, or belongs to another email address';
  end if;

  insert into public.circle_members (circle_id, profile_id, role)
  values (invitation.circle_id, auth.uid(), 'member')
  on conflict (circle_id, profile_id) do nothing;

  update public.circle_invitations set accepted_at = now() where id = invitation.id;
  return invitation.circle_id;
end;
$$;

revoke execute on function public.create_circle_invitation(uuid, text) from public;
grant execute on function public.create_circle_invitation(uuid, text) to authenticated;
revoke execute on function public.accept_circle_invitation(text) from public;
grant execute on function public.accept_circle_invitation(text) to authenticated;
revoke execute on function public.is_circle_member(uuid) from public;
grant execute on function public.is_circle_member(uuid) to authenticated;
revoke execute on function public.can_view_profile(uuid) from public;
grant execute on function public.can_view_profile(uuid) to authenticated;
revoke execute on function public.can_edit_appointment(uuid) from public;
grant execute on function public.can_edit_appointment(uuid) to authenticated;
revoke execute on function public.has_appointment_access(uuid) from public;
grant execute on function public.has_appointment_access(uuid) to authenticated;
revoke execute on function public.is_appointment_owner(uuid) from public;
grant execute on function public.is_appointment_owner(uuid) to authenticated;
revoke execute on function public.appointment_owner_unchanged(uuid, uuid) from public;
grant execute on function public.appointment_owner_unchanged(uuid, uuid) to authenticated;
revoke execute on function public.appointment_creator_unchanged(uuid, uuid) from public;
grant execute on function public.appointment_creator_unchanged(uuid, uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.circle_invitations enable row level security;
alter table public.diary_entries enable row level security;
alter table public.diary_media enable row level security;
alter table public.appointments enable row level security;
alter table public.appointment_access enable row level security;
alter table public.reminders enable row level security;
alter table public.check_ins enable row level security;
alter table public.location_shares enable row level security;
alter table public.game_players enable row level security;
alter table public.game_wins enable row level security;
alter table public.notifications enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
using (public.can_view_profile(id));
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert to authenticated
with check (id = auth.uid());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists circles_select on public.circles;
create policy circles_select on public.circles for select to authenticated
using (created_by = auth.uid() or public.is_circle_member(id));
drop policy if exists circles_insert on public.circles;
create policy circles_insert on public.circles for insert to authenticated
with check (created_by = auth.uid());
drop policy if exists circles_update on public.circles;
create policy circles_update on public.circles for update to authenticated
using (created_by = auth.uid()) with check (created_by = auth.uid());
drop policy if exists circles_delete on public.circles;
create policy circles_delete on public.circles for delete to authenticated
using (created_by = auth.uid());

drop policy if exists circle_members_select on public.circle_members;
create policy circle_members_select on public.circle_members for select to authenticated
using (profile_id = auth.uid() or public.is_circle_member(circle_id));
drop policy if exists circle_members_insert on public.circle_members;
create policy circle_members_insert on public.circle_members for insert to authenticated
with check (exists (
  select 1 from public.circles c where c.id = circle_id and c.created_by = auth.uid()
));
drop policy if exists circle_members_delete on public.circle_members;
create policy circle_members_delete on public.circle_members for delete to authenticated
using (profile_id = auth.uid() or exists (
  select 1 from public.circles c where c.id = circle_id and c.created_by = auth.uid()
));

drop policy if exists invitations_select on public.circle_invitations;
drop policy if exists invitations_insert on public.circle_invitations;
revoke all on table public.circle_invitations from anon, authenticated;

drop policy if exists diary_entries_select on public.diary_entries;
create policy diary_entries_select on public.diary_entries for select to authenticated
using (owner_id = auth.uid() or (visibility = 'shared' and circle_id is not null and public.is_circle_member(circle_id)));
drop policy if exists diary_entries_insert on public.diary_entries;
create policy diary_entries_insert on public.diary_entries for insert to authenticated
with check (owner_id = auth.uid() and (visibility = 'private' or (circle_id is not null and public.is_circle_member(circle_id))));
drop policy if exists diary_entries_update on public.diary_entries;
create policy diary_entries_update on public.diary_entries for update to authenticated
using (owner_id = auth.uid()) with check (owner_id = auth.uid() and (visibility = 'private' or (circle_id is not null and public.is_circle_member(circle_id))));
drop policy if exists diary_entries_delete on public.diary_entries;
create policy diary_entries_delete on public.diary_entries for delete to authenticated
using (owner_id = auth.uid());

drop policy if exists diary_media_select on public.diary_media;
create policy diary_media_select on public.diary_media for select to authenticated
using (owner_id = auth.uid() or exists (
  select 1 from public.diary_entries e
  where e.id = entry_id and e.visibility = 'shared' and e.circle_id is not null and public.is_circle_member(e.circle_id)
));
drop policy if exists diary_media_insert on public.diary_media;
create policy diary_media_insert on public.diary_media for insert to authenticated
with check (owner_id = auth.uid() and exists (select 1 from public.diary_entries e where e.id = entry_id and e.owner_id = auth.uid()));
drop policy if exists diary_media_delete on public.diary_media;
create policy diary_media_delete on public.diary_media for delete to authenticated
using (owner_id = auth.uid());

drop policy if exists appointments_select on public.appointments;
create policy appointments_select on public.appointments for select to authenticated
using (owner_id = auth.uid() or (circle_id is not null and public.is_circle_member(circle_id)) or public.has_appointment_access(id));
drop policy if exists appointments_insert on public.appointments;
create policy appointments_insert on public.appointments for insert to authenticated
with check (owner_id = auth.uid() and created_by = auth.uid() and (circle_id is null or public.is_circle_member(circle_id)));
drop policy if exists appointments_update on public.appointments;
create policy appointments_update on public.appointments for update to authenticated
using (public.can_edit_appointment(id)) with check (
  public.appointment_owner_unchanged(id, owner_id)
  and public.appointment_creator_unchanged(id, created_by)
  and (circle_id is null or public.is_circle_member(circle_id))
);
drop policy if exists appointments_delete on public.appointments;
create policy appointments_delete on public.appointments for delete to authenticated
using (public.can_edit_appointment(id));

drop policy if exists appointment_access_select on public.appointment_access;
create policy appointment_access_select on public.appointment_access for select to authenticated
using (profile_id = auth.uid() or public.is_appointment_owner(appointment_id));
drop policy if exists appointment_access_insert on public.appointment_access;
create policy appointment_access_insert on public.appointment_access for insert to authenticated
with check (public.is_appointment_owner(appointment_id));
drop policy if exists appointment_access_delete on public.appointment_access;
create policy appointment_access_delete on public.appointment_access for delete to authenticated
using (public.is_appointment_owner(appointment_id));

drop policy if exists reminders_select on public.reminders;
create policy reminders_select on public.reminders for select to authenticated
using (owner_id = auth.uid() or (circle_id is not null and public.is_circle_member(circle_id)));
drop policy if exists reminders_insert on public.reminders;
create policy reminders_insert on public.reminders for insert to authenticated
with check (owner_id = auth.uid() and (circle_id is null or public.is_circle_member(circle_id)));
drop policy if exists reminders_update on public.reminders;
create policy reminders_update on public.reminders for update to authenticated
using (owner_id = auth.uid()) with check (owner_id = auth.uid() and (circle_id is null or public.is_circle_member(circle_id)));
drop policy if exists reminders_delete on public.reminders;
create policy reminders_delete on public.reminders for delete to authenticated
using (owner_id = auth.uid());

drop policy if exists check_ins_select on public.check_ins;
create policy check_ins_select on public.check_ins for select to authenticated
using (profile_id = auth.uid() or (circle_id is not null and public.is_circle_member(circle_id)));
drop policy if exists check_ins_insert on public.check_ins;
create policy check_ins_insert on public.check_ins for insert to authenticated
with check (profile_id = auth.uid() and (circle_id is null or public.is_circle_member(circle_id)));
drop policy if exists check_ins_update on public.check_ins;
create policy check_ins_update on public.check_ins for update to authenticated
using (profile_id = auth.uid()) with check (profile_id = auth.uid() and (circle_id is null or public.is_circle_member(circle_id)));
drop policy if exists check_ins_delete on public.check_ins;
create policy check_ins_delete on public.check_ins for delete to authenticated
using (profile_id = auth.uid());

drop policy if exists location_shares_select on public.location_shares;
create policy location_shares_select on public.location_shares for select to authenticated
using (profile_id = auth.uid() or (expires_at > now() and public.is_circle_member(circle_id)));
drop policy if exists location_shares_insert on public.location_shares;
create policy location_shares_insert on public.location_shares for insert to authenticated
with check (profile_id = auth.uid() and public.is_circle_member(circle_id));
drop policy if exists location_shares_update on public.location_shares;
create policy location_shares_update on public.location_shares for update to authenticated
using (profile_id = auth.uid()) with check (profile_id = auth.uid() and public.is_circle_member(circle_id));
drop policy if exists location_shares_delete on public.location_shares;
create policy location_shares_delete on public.location_shares for delete to authenticated
using (profile_id = auth.uid());

drop policy if exists game_players_select on public.game_players;
create policy game_players_select on public.game_players for select to authenticated using (owner_id = auth.uid());
drop policy if exists game_players_insert on public.game_players;
create policy game_players_insert on public.game_players for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists game_players_update on public.game_players;
create policy game_players_update on public.game_players for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists game_players_delete on public.game_players;
create policy game_players_delete on public.game_players for delete to authenticated using (owner_id = auth.uid());

drop policy if exists game_wins_select on public.game_wins;
create policy game_wins_select on public.game_wins for select to authenticated using (owner_id = auth.uid());
drop policy if exists game_wins_insert on public.game_wins;
create policy game_wins_insert on public.game_wins for insert to authenticated with check (owner_id = auth.uid() and exists (select 1 from public.game_players p where p.id = player_id and p.owner_id = auth.uid()));
drop policy if exists game_wins_delete on public.game_wins;
create policy game_wins_delete on public.game_wins for delete to authenticated using (owner_id = auth.uid());

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select to authenticated using (profile_id = auth.uid());
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated using (profile_id = auth.uid()) with check (profile_id = auth.uid());

insert into storage.buckets (id, name, public)
values ('clover-media', 'clover-media', false), ('clover-avatars', 'clover-avatars', false)
on conflict (id) do update set public = excluded.public;

drop policy if exists clover_media_select on storage.objects;
create policy clover_media_select on storage.objects for select to authenticated
using (bucket_id = 'clover-media' and (
  name like auth.uid()::text || '/%'
  or exists (
    select 1
    from public.diary_media dm
    join public.diary_entries e on e.id = dm.entry_id
    where dm.storage_path = name
      and (e.owner_id = auth.uid() or (e.visibility = 'shared' and e.circle_id is not null and public.is_circle_member(e.circle_id)))
  )
));
drop policy if exists clover_media_insert on storage.objects;
create policy clover_media_insert on storage.objects for insert to authenticated
with check (bucket_id = 'clover-media' and name like auth.uid()::text || '/%');
drop policy if exists clover_media_update on storage.objects;
create policy clover_media_update on storage.objects for update to authenticated
using (bucket_id = 'clover-media' and owner_id = (select auth.uid()::text));
drop policy if exists clover_media_delete on storage.objects;
create policy clover_media_delete on storage.objects for delete to authenticated
using (bucket_id = 'clover-media' and owner_id = (select auth.uid()::text));

drop policy if exists clover_avatars_select on storage.objects;
create policy clover_avatars_select on storage.objects for select to authenticated
using (bucket_id = 'clover-avatars' and name like auth.uid()::text || '/%');
drop policy if exists clover_avatars_insert on storage.objects;
create policy clover_avatars_insert on storage.objects for insert to authenticated
with check (bucket_id = 'clover-avatars' and name like auth.uid()::text || '/%');
drop policy if exists clover_avatars_update on storage.objects;
create policy clover_avatars_update on storage.objects for update to authenticated
using (bucket_id = 'clover-avatars' and owner_id = (select auth.uid()::text));
drop policy if exists clover_avatars_delete on storage.objects;
create policy clover_avatars_delete on storage.objects for delete to authenticated
using (bucket_id = 'clover-avatars' and owner_id = (select auth.uid()::text));
