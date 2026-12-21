// Bindings and variables available to the Worker. Secrets are added in Cloudflare, never in the repo.
export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MEDIA: R2Bucket;
  AI: Ai;

  // Secrets, set in Cloudflare.
  ADMIN_EMAILS?: string; // who may sign in to /admin, comma-separated
  NOTION_API_KEY?: string;
  PORTFOLIO_PASSWORD?: string; // optional master password for the private portfolio
  RESEND_KEY?: string;
  STRIPE_KEY?: string; // live payments
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_TEST_KEY?: string; // Stripe test mode, optional
  STRIPE_TEST_WEBHOOK_SECRET?: string;
  GA4_API_SECRET?: string;

  // The site's public address, used in links inside emails.
  SITE_URL?: string;

  // Temporary, public values for mirroring content from the old Lovable backend (see worker/sync).
  LOVABLE_SUPABASE_URL?: string;
  LOVABLE_SUPABASE_PUBLISHABLE_KEY?: string;
}
