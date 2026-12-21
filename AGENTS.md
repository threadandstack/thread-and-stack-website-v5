# Architecture

- The Journal calendar groups public writing, events and individual build releases into occupied day tiles under month headings; undated entries stay in card view so the calendar never invents dates or exposes unpublished content.
- Keep session purchase configuration and legacy booking display in the pure shared co-creation-plans module so checkout, invoices, emails and the browser agree without exposing server credentials.
- Preserve existing checkout function names, template keys and thank-you URLs for historic bookings; accept only current variants when creating new purchases.
- Keep authored crawler content and sitemap/admin page inventories aligned with public service detail routes so new offers remain discoverable before and after prerendering.
# Hosting and backend (move off Lovable, in progress on `cloudflare-migration`)

- The site is a Vite build served as static files by a Cloudflare Worker (`wrangler.jsonc`); `worker/index.ts` handles only `/api/*`. Cloudflare builds and deploys on every push to the production branch; `bun.lock` is the only lockfile.
- Backend functions live in `worker/functions/`, one file per function, registered in `worker/functions/index.ts` under the same name the old Supabase edge function had, and must return the same JSON so call sites do not change.
- The frontend still calls `supabase.functions.invoke(name)`. `src/integrations/supabase/client.ts` routes names listed in `CLOUDFLARE_FUNCTIONS` to `/api/fn/<name>`; add a name there only once its Worker function is verified against the old one. Do not add new direct `supabase.from(...)` queries; add a Worker function instead.
- Notion is the record for anything a person reads or acts on. D1 (`migrations/`) holds only what Notion cannot do: content caches for fast pages, payment state, email suppression, admin data. Arrays are stored as JSON text and booleans as 0/1; use `worker/lib/db.ts` to convert.
- The Notion syncs run in the Worker on a schedule (`worker/sync/schedule.ts`, one cron line each). The sync code in `worker/sync/notion/` is ported as-is from the old backend and talks to D1 and R2 through `worker/sync/store.ts`; change it with care and compare output before and after. Media is stored as `__MEDIA__/<key>` and the API swaps in the real address.
- Admin screens (`/admin`): sign-in is by emailed one-time link, no passwords (`worker/lib/admin.ts`, `worker/functions/admin.ts`). Who may sign in is the `ADMIN_EMAILS` secret (comma-separated); with it unset, nobody can. Wrap any new admin endpoint in `adminOnly(...)` in `worker/functions/index.ts`. To try it locally, run `wrangler dev --var ADMIN_EMAILS:you@example.test`; the sign-in link is printed in the terminal.
- Secrets are added in Cloudflare (or `.dev.vars` locally, which is ignored), never committed. The repo is public: no personal data, exports or keys in it.
- Test locally with `bun run build` then `bun run dev:worker`, and check pages in a real browser, not only with curl.

# Cutover checklist (switching threadandstack.com from Lovable to Cloudflare)

- Render single pages on a cache miss in the Worker, then remove `worker/lib/old-backend.ts` and the `LOVABLE_*` vars.
- Re-import the suppression list and unsubscribe tokens from the old database just before the switch, so anyone who opted out in the meantime stays opted out.
- Set `SITE_URL` in `wrangler.jsonc` to `https://threadandstack.com`.
- Point the build scripts in `scripts/` (sitemap, llms-full, prerender) at the new API instead of the old database.
- DNS: point the root and `www` at the Worker; remove the Lovable records (`notify` delegation and the four `lovable` verification records); repoint DMARC reports away from Lovable.
- Merge `cloudflare-migration` into `main`, make `main` the production branch in Cloudflare, and disconnect Lovable from the repo.
- Remove the `supabase/` folder and the Supabase client once nothing calls the old backend.
