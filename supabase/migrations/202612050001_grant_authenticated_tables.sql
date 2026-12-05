-- Incremental permission fix for the existing Clover schema.
-- Run this after 202612040001_clover_backend.sql.
-- RLS remains responsible for row-level privacy; these grants only satisfy
-- the table-level ACL required before an RLS policy is evaluated.

begin;

grant usage on schema public to authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.circles,
  public.circle_members,
  public.diary_entries,
  public.diary_media,
  public.appointments,
  public.appointment_access,
  public.reminders,
  public.check_ins,
  public.location_shares,
  public.game_players,
  public.game_wins,
  public.notifications
to authenticated;

-- The browser never reads circle_invitations directly. Invitation creation
-- and acceptance go through the protected RPC functions in the original
-- migration, so token hashes and invitee addresses stay inaccessible.
revoke all on table public.circle_invitations from anon, authenticated;

-- No Clover data table should be reachable by the anonymous API role.
revoke all on table
  public.profiles,
  public.circles,
  public.circle_members,
  public.diary_entries,
  public.diary_media,
  public.appointments,
  public.appointment_access,
  public.reminders,
  public.check_ins,
  public.location_shares,
  public.game_players,
  public.game_wins,
  public.notifications,
  public.circle_invitations
from anon;

commit;
