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

# After the switch (threadandstack.com went live on Cloudflare on 21 December 2026)

Done: the root and `www` are custom domains on the Worker; `SITE_URL` is the live address; the build scripts read journal data from the live site (`/api/fn/build-data`); all data was checked against the old database at the switch (leads, bookings, SEO settings, fiction, access codes, suppression list all matched).

Still to do:
- Stripe: add a webhook for `https://threadandstack.com/api/fn/payments-webhook?env=live` (events `checkout.session.completed`, `checkout.session.async_payment_succeeded`) and save its signing secret as `STRIPE_WEBHOOK_SECRET`. Until then a booking is only recorded when the buyer returns to the thank-you page.
- Render single pages on a cache miss in the Worker, then remove `worker/lib/old-backend.ts` and the `LOVABLE_*` vars. This is the last thing that calls the old backend.
- Remove the `supabase/` folder, the Supabase client and its entries in the Content-Security-Policy in `index.html` once nothing calls the old backend. The old Co-Design drawer and thank-you page still call it and have no offer behind them.
- DNS: remove the Lovable records (`notify` delegation and the four `lovable` verification records); repoint DMARC reports away from Lovable; turn on "Always Use HTTPS".
- Resend: add a bounce and complaint webhook that feeds the suppression list.
- Merge `cloudflare-migration` into `main` and make `main` the production branch in Cloudflare.
- Journal posts share the site's general social image; only the structured data carries the post's own image (as before the move).
