-- Clover incremental upgrade: persistent invitation responses and diary defaults.
-- Run after 202612080001_chat_diary_links.sql.

alter table public.profiles
  add column if not exists default_diary_visibility text not null default 'private';

alter table public.profiles
  drop constraint if exists profiles_default_diary_visibility_check;

alter table public.profiles
  add constraint profiles_default_diary_visibility_check
  check (default_diary_visibility in ('private', 'shared'));

-- Existing members whose invitation was accepted can be shown as completed after
-- this migration. Pending or declined historical notifications remain unchanged.
update public.notifications n
set payload = coalesce(n.payload, '{}'::jsonb) || jsonb_build_object('invitation_status', 'accepted')
where n.kind = 'circle_invitation'
  and n.payload ? 'invitation_id'
  and not (n.payload ? 'invitation_status')
  and (n.payload ->> 'invitation_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  and exists (
    select 1
    from public.circle_invitations i
    join public.circle_members cm
      on cm.circle_id = i.circle_id
     and cm.profile_id = n.profile_id
    where i.id = (n.payload ->> 'invitation_id')::uuid
      and i.accepted_at is not null
  );

create or replace function public.respond_to_circle_invitation(p_invitation_id uuid, p_accept boolean)
returns uuid
language plpgsql
security definer set search_path = ''
as $$
declare
  invitation public.circle_invitations%rowtype;
  current_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  responder_name text;
  response_status text := case when p_accept then 'accepted' else 'declined' end;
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
  else
    update public.circle_invitations set accepted_at = now() where id = invitation.id;
  end if;

  update public.notifications
  set payload = coalesce(payload, '{}'::jsonb) || jsonb_build_object(
        'invitation_status', response_status,
        'circle_id', invitation.circle_id
      ),
      read_at = coalesce(read_at, now())
  where profile_id = auth.uid()
    and kind = 'circle_invitation'
    and payload ->> 'invitation_id' = invitation.id::text;

  return case when p_accept then invitation.circle_id else null end;
end;
$$;

revoke execute on function public.respond_to_circle_invitation(uuid, boolean) from public;
grant execute on function public.respond_to_circle_invitation(uuid, boolean) to authenticated;
