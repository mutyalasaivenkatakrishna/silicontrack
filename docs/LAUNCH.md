# Launch SiliconTrack for KYROS Semi (free tiers)

Total cost: **₹0 / $0**. About 45–60 minutes the first time. You need: a browser, a GitHub account, and (for emails) someone who can add DNS records to a KYROS Semi domain.

| Service | What it does | Free-tier limits that matter |
|---|---|---|
| **GitHub** (free) | Stores the code (private repo) | Unlimited private repos |
| **Supabase Free** | Database, login, file storage | 500 MB database, 1 GB files, 50 MB max per file, 50,000 users/month. **Pauses after 1 week with no activity** (daily use keeps it awake; you can restore a paused project from the dashboard). |
| **Vercel Hobby** | Hosts the website | 100 GB transfer, 1M function calls/month. Vercel's Hobby plan is intended for personal, non‑commercial projects, so treat it as a pilot and move to Vercel Pro (or another host) if the company adopts it officially. |
| **Resend Free** | Sends login/verification and notification emails | 100 emails/day, 3,000/month, needs a domain you can add DNS records to |

> Why an email service is required: Supabase's built-in email only delivers to members of your Supabase team, at about 2 emails per hour. Engineers would never get their verification links. A custom SMTP sender (Resend) fixes this.

---

## Step 1 — Put the code on GitHub
1. Go to https://github.com/new → name `silicontrack` → **Private** → Create.
2. Upload the code (or let Claude push it for you once the repo exists).

## Step 2 — Create the Supabase project
1. https://supabase.com → **Start your project** → sign in with GitHub.
2. **New project**: name `silicontrack`, set a strong database password (save it), region **closest to your engineers** (e.g. Mumbai `ap-south-1`). Plan: **Free**.
3. Wait ~2 minutes for it to finish.

## Step 3 — Create the database (one paste)
1. In Supabase: left menu → **SQL Editor** → **New query**.
2. Open `supabase/setup_all_in_one.sql` from the code, copy everything, paste, click **Run**. You should see "Success".
3. New query again → paste `supabase/first_admin.sql`, **change the email to your real company email** (add one line per admin), **Run**.

That's the only time you touch SQL. Everyone else is added from the Admin Console.

## Step 4 — Turn on email sending (Resend)
1. https://resend.com → sign up (free).
2. **Domains → Add domain**. Use a subdomain such as `mail.kyros-semi.com`. Resend shows 3–4 DNS records; ask KYROS IT to add them. Wait until the domain shows **Verified**.
3. **API Keys → Create API key** (Sending access). Copy it.
4. In Supabase: **Authentication → Emails → SMTP Settings → Enable custom SMTP**:
   - Sender email: `silicontrack@mail.kyros-semi.com` · Sender name: `SiliconTrack`
   - Host `smtp.resend.com` · Port `465` · Username `resend` · Password = the Resend API key
   - Save.
5. **Authentication → Rate Limits**: set "emails sent per hour" to about 60.

*No DNS access?* Brevo (brevo.com) has a free SMTP plan too: host `smtp-relay.brevo.com`, port 587, your Brevo login, and an SMTP key. Deliverability is better once a domain is authenticated, so still ask IT when you can.

## Step 5 — Lock down sign-up and set email templates
In Supabase **Authentication**:
1. **Sign In / Providers → Email**: keep Email enabled, **Confirm email = ON**. Under password settings set minimum length **8** and require letters + digits.
2. Turn **off** every other provider (Google, GitHub, phone, anonymous).
3. **Emails → Templates**: for **Confirm signup**, **Magic Link** and **Reset Password**, paste the matching file from `supabase/templates/` (`confirm.html`, `magic_link.html`, `recovery.html`) and use the subject on the first line of each file. These links work even if an engineer opens the email on a different device.

(Self-registration is safe: the database rejects any email not on the allowlist, so "sign up" only works for people an admin added.)

## Step 6 — Copy your Supabase keys
Supabase → **Project Settings → API keys** (or the **Connect** button). Note:
- Project URL → `NEXT_PUBLIC_SUPABASE_URL`
- `anon` / publishable key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `service_role` / secret key → `SUPABASE_SERVICE_ROLE_KEY` (**secret**, never share or put in the browser)

## Step 7 — Deploy on Vercel
1. https://vercel.com → sign up with GitHub (Hobby, free).
2. **Add New → Project** → import `silicontrack`. Framework is detected as Next.js.
3. **Environment Variables** — add:
   ```
   NEXT_PUBLIC_SUPABASE_URL      = (step 6)
   NEXT_PUBLIC_SUPABASE_ANON_KEY = (step 6)
   SUPABASE_SERVICE_ROLE_KEY     = (step 6)
   NEXT_PUBLIC_SITE_URL          = https://<your-project>.vercel.app
   RESEND_API_KEY                = (step 4, optional – emails for notifications)
   EMAIL_FROM                    = SiliconTrack <silicontrack@mail.kyros-semi.com>
   ```
4. **Deploy**. Copy the URL Vercel gives you; if it differs from what you typed, fix `NEXT_PUBLIC_SITE_URL` and **Redeploy**.

## Step 8 — Tell Supabase your website address
Supabase → **Authentication → URL Configuration**:
- **Site URL**: `https://<your-project>.vercel.app`
- **Redirect URLs**: add `https://<your-project>.vercel.app/**`

## Step 9 — First login
1. Open the site → **Activate your account** → your admin email + a password.
2. Click the verification link in your inbox → you land on the dashboard as **Admin**.
3. **Admin Console → Users & allowlist**: paste engineers, one per line:
   `ravi.k@kyros-semi.com, rtl_engineer, Ravi Kumar, RTL Design`
   Roles: `admin`, `lead`, `dv_engineer`, `rtl_engineer`, `pd_engineer`.
4. **Projects → New project**, add IPs and modules (e.g. USB2 → USB Protocol Layer → Packet Assembler).
5. Send engineers the site link and tell them to click **Activate your account**.

## Step 10 — Housekeeping
- **Backups**: the free plan has no downloadable automatic backups. Once a week run, from any PC with Node installed:
  `npx supabase db dump --db-url "<Session pooler connection string>" -f backup.sql`
  (copy the **Session pooler** string from Supabase → **Connect**, and put your database password in it), then keep the file on a company drive. Download important attachments from Storage the same way if needed. (Supabase Pro adds daily backups if you upgrade later.)
- **Overdue reminders** run automatically every day at 09:00 IST (pg_cron). If Supabase → Database → Extensions shows `pg_cron` disabled, enable it and re-run the "Daily overdue reminders" pg_cron block of `setup_all_in_one.sql`.
- **Storage**: 1 GB total on free. Ask engineers to attach compressed logs and screenshots rather than full FSDB/VCD dumps. Max file size is set in Admin Console → Application settings (≤ 50 MB).
- **Later**: if KYROS uses Microsoft Entra ID / Google Workspace, Supabase supports SSO on paid plans; the allowlist and roles keep working.

## Optional: try it locally first
```bash
npm install
npx supabase start            # needs Docker
cp .env.example .env.local    # fill values printed by `supabase start`
DEMO_SEED=yes node --env-file=.env.local scripts/seed-demo.mjs   # demo users, password Demo12345
npm run dev                   # http://localhost:3000
```
Never run the demo seed against the production project.
