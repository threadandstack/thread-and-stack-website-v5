import type { Env } from "../env";
import { adminOnly } from "../lib/admin";
import { syncBlogCache } from "../sync/notion/sync-blog-cache";
import { syncPortfolioCache } from "../sync/notion/sync-portfolio-cache";
import { adminLogin, adminLogout, adminPageSeo, adminPortfolioAccess, adminSession, adminUploadImage, adminVerify, getAnalytics } from "./admin";
import { buildData } from "./build-data";
import { confirmPowerHourCheckout, createPowerHourCheckout, paymentsWebhook } from "./checkout";
import { fetchBlogPost } from "./fetch-blog-post";
import { fetchBookDetails } from "./fetch-book-details";
import { fetchBlogPosts } from "./fetch-blog-posts";
import { fetchBuilds } from "./fetch-builds";
import { fetchEvents } from "./fetch-events";
import { fetchNotionPage } from "./fetch-notion-page";
import { fetchPortfolio } from "./fetch-portfolio";
import { fetchPortfolioPage } from "./fetch-portfolio-page";
import { geoAiTest, geoScanPage } from "./geo";
import { handleEmailUnsubscribe } from "./handle-email-unsubscribe";
import { sendTransactionalEmailFunction } from "./send-transactional-email";
import { fetchPageSeo, fictionFavorites, fictionRetired, verifyPortfolioPassword } from "./site-data";
import { subscribeNewsletter } from "./subscribe-newsletter";
import { syncLeadToNotion } from "./sync-lead-to-notion";

export type FunctionHandler = (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;

// Every backend function the site can call, by the name the frontend uses.
// Names match the old Supabase edge functions so the frontend calls stay the same.
export const functions: Record<string, FunctionHandler> = {
  "build-data": buildData,
  "confirm-power-hour-checkout": confirmPowerHourCheckout,
  "create-power-hour-checkout": createPowerHourCheckout,
  "payments-webhook": paymentsWebhook,
  "celebrate-fiction": fictionRetired,
  "enrich-fiction": fictionRetired,
  "fetch-blog-post": fetchBlogPost,
  "fetch-book-details": fetchBookDetails,
  "fetch-blog-posts": fetchBlogPosts,
  "fetch-builds": fetchBuilds,
  "fetch-events": fetchEvents,
  "fetch-notion-page": fetchNotionPage,
  "fetch-page-seo": fetchPageSeo,
  "fiction-favorites": fictionFavorites,
  "fetch-portfolio": fetchPortfolio,
  "fetch-portfolio-page": fetchPortfolioPage,
  "handle-email-unsubscribe": handleEmailUnsubscribe,
  "send-transactional-email": sendTransactionalEmailFunction,
  "subscribe-newsletter": subscribeNewsletter,
  "sync-lead-to-notion": syncLeadToNotion,
  "verify-portfolio-password": verifyPortfolioPassword,

  // Admin sign-in (email link, no password).
  "admin-login": adminLogin,
  "admin-verify": adminVerify,
  "admin-session": adminSession,
  "admin-logout": adminLogout,

  // Admin screens. Each of these refuses anyone who is not signed in as an admin.
  "admin-page-seo": adminOnly(adminPageSeo),
  "admin-upload-image": adminOnly(adminUploadImage),
  "admin-portfolio-access": adminOnly(adminPortfolioAccess),
  "geo-ai-test": adminOnly(geoAiTest),
  "geo-scan-page": adminOnly(geoScanPage),
  "get-analytics": adminOnly(getAnalytics),
  "sync-blog-cache": adminOnly(syncBlogCache),
  "sync-portfolio-cache": adminOnly(syncPortfolioCache),
};
