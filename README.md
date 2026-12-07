# Clover

**Every Leaf Has a Story.** A React application for a personal and shared life journal, backed by Supabase.

## Run it

1. Install [Node.js LTS](https://nodejs.org/).
2. Copy `.env.example` to `.env.local` and add the Supabase project URL and publishable key.
3. In the project folder, run `npm install`.
4. Run `npm run dev` and open the local address Vite prints (normally `http://localhost:5173`).
5. For a production check, run `npm run build`.

## What is included

- Responsive onboarding, Supabase email/password sign-in, email verification, password reset and personalised leaf colour setup.
- Dashboard with connected Clover member leaves and groups.
- Editable local diary with filtering and private/shared labels.
- Photo preview, microphone recording/playback (where browser permissions allow), and local draft saving.
- Editable calendar appointments and a large-text family care view.
- Clearly labelled Moments-to-Actions demonstration suggestions; it does **not** use AI.
- Settings, private profile photos, real circle invitations, validation and database-backed empty states.
- Shared diary composition with private/circle visibility, persistent notifications, invitation codes and realtime circle chat (after the incremental migration).

## Important prototype boundaries

The app requires Supabase at runtime. Diary entries, private media, profiles, circles, invitations, appointments, reminders, care check-ins, location snapshots and game progress are stored through the schema in `supabase/migrations/202612040001_clover_backend.sql`. The app never uses a service-role key.

## Supabase setup

1. Open the Supabase dashboard for the project and choose **SQL Editor → New query**.
2. Copy the complete migration file at `supabase/migrations/202612040001_clover_backend.sql` into the editor and choose **Run**.
3. Open **Authentication → URL Configuration**. Set **Site URL** to `https://clover-one-self.vercel.app` and add `https://clover-one-self.vercel.app/auth` to **Redirect URLs**. Keep `http://localhost:5173/auth` as an additional redirect while developing locally.
4. In **Authentication → Providers → Email**, enable email sign-ups and email confirmations if you want verification before first login.
5. In Vercel, keep `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` set for Preview and Production, then redeploy.

Circle invitations create secure, expiring links and email-bound codes. Existing users receive an in-app invitation notification; new users can continue the invitation through sign-up and email verification.

## GitHub repository (`minnlinn/Clover`)

The canonical repository is [minnlinn/Clover](https://github.com/minnlinn/Clover). Keep backend work on a review branch and open a pull request into `main` after testing.

## VS Code and future Codex work

Install [VS Code](https://code.visualstudio.com/), choose **File → Open Folder**, and select `clover-app`. Install Node.js, then use its terminal for the commands above. Sign in to GitHub in VS Code when prompted. To use Codex or another coding assistant, connect/authenticate it with your GitHub account as that product instructs, open this repository, and ask for focused changes (for example: “add Supabase auth using the plan in SUPABASE-PLANNING.md”). Review diffs and run `npm run build` before committing through Source Control or the terminal.

To invite a teammate: open the GitHub repository → **Settings → Collaborators** → **Add people**, enter their GitHub username or email, choose the appropriate role, and send the invitation.

## Suggested roadmap

1. Confirm ILMUcode: Jom Bina Hackathon rules allow pre-built frontend work before submitting it.
2. Add Supabase auth, the schema/RLS policy, and real-time group sharing.
3. Add private object storage with signed URLs for photos and recordings.
4. Add consent-first AI processing, transparent review controls and audit history.
5. Add tested notifications, PWA offline behaviour, accessibility testing and end-to-end tests.

Never alter commit timestamps or represent pre-existing work as hackathon-week work.

## Team workflow

Use one repository with a stable `main` branch, a shared `frontend` branch for the user interface, and a shared `backend` branch for Supabase and server work. Make each task on a short-lived branch from its relevant shared branch, then submit a Pull Request for review rather than committing straight to `main`. See `CONTRIBUTING.md` for the complete workflow and `.github/pull_request_template.md` for the review checklist.
