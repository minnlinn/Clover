# Supabase setup for Clover

The application code is ready for the schema in `supabase/migrations/202612040001_clover_backend.sql`. Run the migration once before deploying this branch.

## 1. Run the database migration

1. Sign in to [Supabase](https://supabase.com/dashboard) and open the Clover project.
2. In the left sidebar, choose **SQL Editor**.
3. Choose **New query**.
4. Open `supabase/migrations/202612040001_clover_backend.sql` from this repository and copy the entire file.
5. Paste it into the SQL Editor.
6. Choose **Run**. Wait for the green success message. The migration creates the tables, indexes, triggers, RLS policies and two private Storage buckets.

## 2. Configure authentication redirects

1. In the Supabase sidebar, choose **Authentication**.
2. Open **URL Configuration**.
3. Set **Site URL** to `https://clover-one-self.vercel.app`.
4. Under **Redirect URLs**, add:
   - `https://clover-one-self.vercel.app/auth`
   - `http://localhost:5173/auth`
5. Choose **Save changes**.
6. Open **Providers → Email** and make sure email sign-ups are enabled. Turn on email confirmations if you want every new account verified before first login.

## 3. Add Shared Diary, invitations, notifications and chat

After the first migration succeeds, run the incremental migration at `supabase/migrations/202612070001_shared_diary_notifications_chat.sql`:

1. Stay in **Supabase → SQL Editor** and choose **New query**.
2. Copy the entire incremental migration file into the editor.
3. Choose **Run** and wait for the green success message.
4. Confirm that the query did not show an error before deploying the frontend branch.

This migration adds circle chat messages, read tracking, notification delivery, invitation codes and invitation responses. It keeps RLS enabled, does not grant anonymous access, and does not require a service-role key in the browser.

## 4. Confirm Vercel variables

1. Open the Clover project in [Vercel](https://vercel.com/dashboard).
2. Choose **Settings → Environment Variables**.
3. Confirm these variables exist for **Production** and **Preview**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
4. Return to **Deployments** and redeploy the latest branch after the migration has succeeded.

## 5. Manual smoke test

1. Open the deployed site and create Account A with an email you control.
2. Verify the email if confirmation is enabled, then log in.
3. Create a private diary entry, refresh the page, log out and log back in. The entry should still be present.
4. Upload a photo or record a voice note. Refresh and confirm it plays or displays.
5. Create a Clover Circle, create an invitation link, and send it to a second email address.
6. Create Account B with exactly the invited email, open the link, and confirm the circle appears.
7. From Account B, confirm the private entry from Account A is not visible. Share a new diary entry to the circle and confirm Account B can see only that shared entry.
8. Create and edit a circle appointment from both accounts. Confirm the appointment remains after refresh.
9. Use **Settings** to change the name, leaf colour, profile photo and accessibility setting. Log in from another browser or device and confirm they persist.
10. Use **Forgot your password?** on the login page and complete the reset link.
11. Create an invitation for an existing Clover account. Confirm the recipient sees it in the bell panel and can accept or decline it.
12. Create an invitation for a new account. Confirm both the link and code work only after the invited email verifies/signs in.
13. Open a shared diary, share a text entry, photo and voice note, and confirm the circle member receives a notification and can view them.
14. Open Clover chat from a shared diary, send messages from two accounts, refresh, and confirm realtime delivery and unread badges.
15. Remove a member in Supabase for a controlled test, then confirm that account can no longer read the circle diary or chat.

The repository build can verify compilation, but live authentication, Storage, RLS and cross-account privacy require the migration and the manual test above against your Supabase project.
