-- Clover incremental upgrade: shared diary activity, invitation codes,
-- persistent notifications, and circle chat.
-- Run after 202612040001_clover_backend.sql and 202612050001_grant_authenticated_tables.sql.

alter table public.circle_invitations
  add column if not exists code_hash text,
  add column if not exists code_attempts integer not null default 0,
  add column if not exists code_used_at timestamptz;

create unique index if not exists circle_invitations_code_hash_idx
  on public.circle_invitations(code_hash)
  where code_hash is not null;

alter table public.notifications
  add column if not exists dedupe_key text;

drop index if exists notifications_profile_dedupe_idx;
create unique index if not exists notifications_profile_dedupe_idx
  on public.notifications(profile_id, dedupe_key);

create table if not exists public.circle_messages (
  id uuid primary key default extensions.gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.circle_message_reads (
  message_id uuid not null references public.circle_messages(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, profile_id)
);

create index if not exists circle_messages_circle_created_idx
  on public.circle_messages(circle_id, created_at desc);
create index if not exists circle_message_reads_profile_idx
  on public.circle_message_reads(profile_id, read_at desc);

drop trigger if exists circle_messages_set_updated_at on public.circle_messages;
create trigger circle_messages_set_updated_at before update on public.circle_messages
for each row execute function public.set_updated_at();

create or replace function public.notify_circle_members(
  p_circle_id uuid,
  p_kind text,
  p_payload jsonb,
  p_dedupe_suffix text,
  p_exclude_profile uuid default null
)
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.notifications (profile_id, kind, payload, dedupe_key)
  select cm.profile_id, p_kind, p_payload,
    p_kind || ':' || p_dedupe_suffix || ':' || cm.profile_id::text
  from public.circle_members cm
  where cm.circle_id = p_circle_id
    and (p_exclude_profile is null or cm.profile_id <> p_exclude_profile)
  on conflict (profile_id, dedupe_key) do nothing;
end;
$$;

create or replace function public.notify_shared_diary_entry()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  should_notify boolean := false;
begin
  if tg_op = 'INSERT' then
    should_notify := true;
  elsif old.visibility is distinct from 'shared' or old.circle_id is distinct from new.circle_id then
    should_notify := true;
  end if;
  if new.visibility = 'shared' and new.circle_id is not null and should_notify then
    perform public.notify_circle_members(
      new.circle_id,
      'shared_diary_entry',
      jsonb_build_object('entry_id', new.id, 'circle_id', new.circle_id, 'sender_id', new.owner_id),
      new.id::text,
      new.owner_id
    );
  end if;
  return new;
end;
$$;

drop trigger if exists diary_entry_shared_notification on public.diary_entries;
create trigger diary_entry_shared_notification
after insert or update of visibility, circle_id on public.diary_entries
for each row execute function public.notify_shared_diary_entry();

create or replace function public.notify_circle_message()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  perform public.notify_circle_members(
    new.circle_id,
    'chat_message',
    jsonb_build_object('message_id', new.id, 'circle_id', new.circle_id, 'sender_id', new.sender_id),
    new.id::text,
    new.sender_id
  );
  return new;
end;
$$;

drop trigger if exists circle_message_notification on public.circle_messages;
create trigger circle_message_notification
after insert on public.circle_messages
for each row execute function public.notify_circle_message();

drop function if exists public.create_circle_invitation(uuid, text);
create function public.create_circle_invitation(p_circle_id uuid, p_email text)
returns table (token text, code text, expires_at timestamptz)
language plpgsql
security definer set search_path = ''
as $$
declare
  raw_token text := encode(extensions.gen_random_bytes(24), 'hex');
  raw_code text := upper(encode(extensions.gen_random_bytes(6), 'hex'));
  expiry timestamptz := now() + interval '7 days';
  invited_email extensions.citext := lower(trim(p_email));
  invite_id uuid;
  recipient_id uuid;
  circle_name text;
  inviter_name text;
begin
  if not public.is_circle_member(p_circle_id) then
    raise exception 'You are not a member of this circle';
  end if;
  if nullif(trim(p_email), '') is null then
    raise exception 'An email address is required';
  end if;

  insert into public.circle_invitations (circle_id, email, token_hash, code_hash, invited_by, expires_at)
  values (
    p_circle_id,
    invited_email,
    encode(extensions.digest(raw_token, 'sha256'), 'hex'),
    encode(extensions.digest(raw_code, 'sha256'), 'hex'),
    auth.uid(),
    expiry
  )
  returning id into invite_id;

  select c.name into circle_name from public.circles c where c.id = p_circle_id;
  select p.display_name into inviter_name from public.profiles p where p.id = auth.uid();
  select p.id into recipient_id from public.profiles p
  join auth.users u on u.id = p.id
  where lower(u.email) = lower(invited_email::text)
  limit 1;

  if recipient_id is not null and recipient_id <> auth.uid() then
    insert into public.notifications (profile_id, kind, payload, dedupe_key)
    values (
      recipient_id,
      'circle_invitation',
      jsonb_build_object('invitation_id', invite_id, 'circle_id', p_circle_id, 'circle_name', circle_name, 'sender_id', auth.uid(), 'sender_name', inviter_name),
      'circle_invitation:' || invite_id::text
    )
    on conflict (profile_id, dedupe_key) do nothing;
  end if;

  return query select raw_token, raw_code, expiry;
end;
$$;

create or replace function public.accept_circle_invitation_code(p_code text)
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
  where code_hash = encode(extensions.digest(upper(trim(p_code)), 'sha256'), 'hex')
    and accepted_at is null
    and code_used_at is null
    and expires_at > now()
    and code_attempts < 5
  for update;

  if not found then
    raise exception 'This invitation code is invalid, expired, or temporarily locked';
  end if;

  update public.circle_invitations
  set code_attempts = code_attempts + 1
  where id = invitation.id;

  if invitation.email <> current_email::extensions.citext then
    -- Returning null after incrementing keeps the five-attempt lockout durable
    -- without revealing whether the code belongs to a different email.
    return null;
  end if;

  insert into public.circle_members (circle_id, profile_id, role)
  values (invitation.circle_id, auth.uid(), 'member')
  on conflict (circle_id, profile_id) do nothing;

  update public.circle_invitations
  set accepted_at = now(), code_used_at = now()
  where id = invitation.id;
  return invitation.circle_id;
end;
$$;

create or replace function public.respond_to_circle_invitation(p_invitation_id uuid, p_accept boolean)
returns uuid
language plpgsql
security definer set search_path = ''
as $$
declare
  invitation public.circle_invitations%rowtype;
  current_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  responder_name text;
begin
  select * into invitation
  from public.circle_invitations
  where id = p_invitation_id
    and accepted_at is null
    and expires_at > now()
    and email = current_email::extensions.citext
  for update;

  if not found then
    raise exception 'This invitation is invalid, expired, or belongs to another email address';
  end if;

  if p_accept then
    insert into public.circle_members (circle_id, profile_id, role)
    values (invitation.circle_id, auth.uid(), 'member')
    on conflict (circle_id, profile_id) do nothing;
    update public.circle_invitations set accepted_at = now() where id = invitation.id;
    select display_name into responder_name from public.profiles where id = auth.uid();
    perform public.notify_circle_members(
      invitation.circle_id,
      'invitation_accepted',
      jsonb_build_object('circle_id', invitation.circle_id, 'sender_id', auth.uid(), 'sender_name', responder_name),
      invitation.id::text,
      auth.uid()
    );
    return invitation.circle_id;
  end if;

  update public.circle_invitations set accepted_at = now() where id = invitation.id;
  return null;
end;
$$;

revoke execute on function public.create_circle_invitation(uuid, text) from public;
grant execute on function public.create_circle_invitation(uuid, text) to authenticated;
revoke execute on function public.accept_circle_invitation_code(text) from public;
grant execute on function public.accept_circle_invitation_code(text) to authenticated;
revoke execute on function public.respond_to_circle_invitation(uuid, boolean) from public;
grant execute on function public.respond_to_circle_invitation(uuid, boolean) to authenticated;
revoke execute on function public.notify_circle_members(uuid, text, jsonb, text, uuid) from public;

alter table public.circle_messages enable row level security;
alter table public.circle_message_reads enable row level security;

drop policy if exists circle_messages_select on public.circle_messages;
create policy circle_messages_select on public.circle_messages for select to authenticated
using (public.is_circle_member(circle_id));
drop policy if exists circle_messages_insert on public.circle_messages;
create policy circle_messages_insert on public.circle_messages for insert to authenticated
with check (sender_id = auth.uid() and public.is_circle_member(circle_id));
drop policy if exists circle_messages_update on public.circle_messages;
create policy circle_messages_update on public.circle_messages for update to authenticated
using (sender_id = auth.uid() and public.is_circle_member(circle_id)) with check (sender_id = auth.uid() and public.is_circle_member(circle_id));
drop policy if exists circle_messages_delete on public.circle_messages;
create policy circle_messages_delete on public.circle_messages for delete to authenticated
using (sender_id = auth.uid() and public.is_circle_member(circle_id));

drop policy if exists circle_message_reads_select on public.circle_message_reads;
create policy circle_message_reads_select on public.circle_message_reads for select to authenticated
using (profile_id = auth.uid());
drop policy if exists circle_message_reads_insert on public.circle_message_reads;
create policy circle_message_reads_insert on public.circle_message_reads for insert to authenticated
with check (profile_id = auth.uid() and exists (
  select 1 from public.circle_messages m
  where m.id = message_id and public.is_circle_member(m.circle_id)
));
drop policy if exists circle_message_reads_update on public.circle_message_reads;
create policy circle_message_reads_update on public.circle_message_reads for update to authenticated
using (profile_id = auth.uid()) with check (profile_id = auth.uid() and exists (
  select 1 from public.circle_messages m
  where m.id = message_id and public.is_circle_member(m.circle_id)
));
drop policy if exists circle_message_reads_delete on public.circle_message_reads;
create policy circle_message_reads_delete on public.circle_message_reads for delete to authenticated
using (profile_id = auth.uid());

grant select, insert, update, delete on table public.circle_messages to authenticated;
grant select, insert, update, delete on table public.circle_message_reads to authenticated;
grant select, update, delete on table public.notifications to authenticated;
revoke insert on table public.notifications from authenticated;

drop policy if exists notifications_delete on public.notifications;
create policy notifications_delete on public.notifications for delete to authenticated
using (profile_id = auth.uid());

do $$
begin
  begin
    alter publication supabase_realtime add table public.circle_messages;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.notifications;
  exception when duplicate_object then null;
  end;
end;
$$;
