-- Clover incremental upgrade: authorised diary links inside circle chat.
-- Run after 202612070001_shared_diary_notifications_chat.sql.

create table if not exists public.diary_entry_shares (
  entry_id uuid not null references public.diary_entries(id) on delete cascade,
  circle_id uuid not null references public.circles(id) on delete cascade,
  shared_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (entry_id, circle_id)
);

create index if not exists diary_entry_shares_circle_idx
  on public.diary_entry_shares(circle_id, created_at desc);

insert into public.diary_entry_shares (entry_id, circle_id, shared_by)
select id, circle_id, owner_id
from public.diary_entries
where visibility = 'shared' and circle_id is not null
on conflict (entry_id, circle_id) do nothing;

create or replace function public.can_view_diary_entry(p_entry_id uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.diary_entries e
    where e.id = p_entry_id
      and (
        e.owner_id = auth.uid()
        or (
          e.visibility = 'shared'
          and (
            (e.circle_id is not null and public.is_circle_member(e.circle_id))
            or exists (
              select 1
              from public.diary_entry_shares s
              where s.entry_id = e.id and public.is_circle_member(s.circle_id)
            )
          )
        )
      )
  );
$$;

revoke execute on function public.can_view_diary_entry(uuid) from public;
grant execute on function public.can_view_diary_entry(uuid) to authenticated;

create or replace function public.can_share_diary_entry_to_circle(p_entry_id uuid, p_circle_id uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.diary_entries e
    where e.id = p_entry_id
      and e.owner_id = auth.uid()
      and e.visibility = 'shared'
      and public.is_circle_member(p_circle_id)
      and (
        e.circle_id = p_circle_id
        or exists (
          select 1 from public.diary_entry_shares s
          where s.entry_id = e.id and s.circle_id = p_circle_id
        )
      )
  );
$$;

revoke execute on function public.can_share_diary_entry_to_circle(uuid, uuid) from public;
grant execute on function public.can_share_diary_entry_to_circle(uuid, uuid) to authenticated;

alter table public.diary_entry_shares enable row level security;

drop policy if exists diary_entry_shares_select on public.diary_entry_shares;
create policy diary_entry_shares_select on public.diary_entry_shares for select to authenticated
using (public.can_view_diary_entry(entry_id));
drop policy if exists diary_entry_shares_insert on public.diary_entry_shares;
create policy diary_entry_shares_insert on public.diary_entry_shares for insert to authenticated
with check (shared_by = auth.uid() and public.is_circle_member(circle_id) and exists (
  select 1 from public.diary_entries e
  where e.id = entry_id and e.owner_id = auth.uid() and e.visibility = 'shared'
));
drop policy if exists diary_entry_shares_delete on public.diary_entry_shares;
create policy diary_entry_shares_delete on public.diary_entry_shares for delete to authenticated
using (shared_by = auth.uid());

grant select, insert, delete on table public.diary_entry_shares to authenticated;

drop policy if exists diary_entries_select on public.diary_entries;
create policy diary_entries_select on public.diary_entries for select to authenticated
using (owner_id = auth.uid() or (visibility = 'shared' and (
  (circle_id is not null and public.is_circle_member(circle_id))
  or exists (select 1 from public.diary_entry_shares s where s.entry_id = id and public.is_circle_member(s.circle_id))
)));

drop policy if exists diary_entries_insert on public.diary_entries;
create policy diary_entries_insert on public.diary_entries for insert to authenticated
with check (owner_id = auth.uid() and (visibility = 'private' or (circle_id is not null and public.is_circle_member(circle_id))));

drop policy if exists diary_entries_update on public.diary_entries;
create policy diary_entries_update on public.diary_entries for update to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid() and (visibility = 'private' or (circle_id is not null and public.is_circle_member(circle_id))));

drop policy if exists diary_media_select on public.diary_media;
create policy diary_media_select on public.diary_media for select to authenticated
using (public.can_view_diary_entry(entry_id));

alter table public.circle_messages
  add column if not exists message_type text not null default 'text',
  add column if not exists diary_entry_id uuid references public.diary_entries(id) on delete set null;

alter table public.circle_messages alter column body drop not null;
alter table public.circle_messages drop constraint if exists circle_messages_body_check;
alter table public.circle_messages drop constraint if exists circle_messages_message_type_check;
alter table public.circle_messages add constraint circle_messages_message_type_check
  check (message_type in ('text', 'diary'));
alter table public.circle_messages add constraint circle_messages_body_check
  check ((message_type = 'text' and char_length(trim(coalesce(body, ''))) between 1 and 2000)
    or (message_type = 'diary' and diary_entry_id is not null and char_length(coalesce(body, '')) = 0));

drop policy if exists circle_messages_insert on public.circle_messages;
create policy circle_messages_insert on public.circle_messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and public.is_circle_member(circle_id)
  and (
    (message_type = 'text' and diary_entry_id is null)
    or (
      message_type = 'diary'
      and diary_entry_id is not null
      and public.can_share_diary_entry_to_circle(diary_entry_id, circle_id)
    )
  )
);

drop policy if exists circle_messages_update on public.circle_messages;
create policy circle_messages_update on public.circle_messages for update to authenticated
using (sender_id = auth.uid() and public.is_circle_member(circle_id))
with check (sender_id = auth.uid() and public.is_circle_member(circle_id));

create or replace function public.notify_diary_share()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  entry_owner uuid;
begin
  select owner_id into entry_owner from public.diary_entries where id = new.entry_id;
  if entry_owner is not null then
    perform public.notify_circle_members(
      new.circle_id,
      'shared_diary_entry',
      jsonb_build_object('entry_id', new.entry_id, 'circle_id', new.circle_id, 'sender_id', entry_owner),
      new.entry_id::text,
      entry_owner
    );
  end if;
  return new;
end;
$$;

drop trigger if exists diary_share_notification on public.diary_entry_shares;
create trigger diary_share_notification
after insert on public.diary_entry_shares
for each row execute function public.notify_diary_share();

drop policy if exists clover_media_select on storage.objects;
create policy clover_media_select on storage.objects for select to authenticated
using (bucket_id = 'clover-media' and (
  name like auth.uid()::text || '/%'
  or exists (
    select 1 from public.diary_media dm
    where dm.storage_path = name and public.can_view_diary_entry(dm.entry_id)
  )
));
