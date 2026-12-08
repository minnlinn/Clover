-- Clover incremental permission repair for shared diary and recent tables.
-- Run after 202612080002_account_settings_notifications.sql.
-- These table grants do not bypass RLS; the policies below and existing policies
-- continue to decide which rows an authenticated user may access.

begin;

grant select, insert, update, delete
  on table public.diary_entry_shares
  to authenticated;

-- The frontend uses an upsert for an existing share relationship. PostgreSQL
-- therefore needs UPDATE privilege and an UPDATE policy even when the normal
-- path is an INSERT. Only the owner who created the share may update it, and
-- the new row must still pass the same owner/circle checks.
drop policy if exists diary_entry_shares_update on public.diary_entry_shares;
create policy diary_entry_shares_update
  on public.diary_entry_shares
  for update
  to authenticated
  using (
    shared_by = auth.uid()
    and public.can_share_diary_entry_to_circle(entry_id, circle_id)
  )
  with check (
    shared_by = auth.uid()
    and exists (
      select 1
      from public.diary_entries e
      where e.id = entry_id
        and e.owner_id = auth.uid()
        and e.visibility = 'shared'
    )
    and public.is_circle_member(circle_id)
  );

grant select, insert, update, delete
  on table public.circle_messages, public.circle_message_reads
  to authenticated;

-- Notifications are created only by protected database functions/triggers.
-- Authenticated users may read, mark read, and dismiss their own rows via RLS.
grant select, update, delete
  on table public.notifications
  to authenticated;
revoke insert on table public.notifications from authenticated;

-- Account settings use the existing profiles table. Reassert only the browser
-- operations required by profile loading and saving.
grant select, insert, update
  on table public.profiles
  to authenticated;

revoke all on table
  public.diary_entry_shares,
  public.circle_messages,
  public.circle_message_reads,
  public.notifications,
  public.profiles
from anon;

alter table public.diary_entry_shares enable row level security;
alter table public.circle_messages enable row level security;
alter table public.circle_message_reads enable row level security;
alter table public.notifications enable row level security;
alter table public.profiles enable row level security;

commit;
