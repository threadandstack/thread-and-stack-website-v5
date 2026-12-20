import type { Env } from "../env";
import { confirmPowerHourCheckout, createPowerHourCheckout, paymentsWebhook } from "./checkout";
import { fetchBlogPost } from "./fetch-blog-post";
import { fetchBlogPosts } from "./fetch-blog-posts";
import { fetchBuilds } from "./fetch-builds";
import { fetchEvents } from "./fetch-events";
import { fetchNotionPage } from "./fetch-notion-page";
import { fetchPortfolio } from "./fetch-portfolio";
import { fetchPortfolioPage } from "./fetch-portfolio-page";
import { handleEmailUnsubscribe } from "./handle-email-unsubscribe";
import { sendTransactionalEmailFunction } from "./send-transactional-email";
import { subscribeNewsletter } from "./subscribe-newsletter";
import { syncLeadToNotion } from "./sync-lead-to-notion";

export type FunctionHandler = (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;

// Every backend function the site can call, by the name the frontend uses.
// Names match the old Supabase edge functions so the frontend calls stay the same.
export const functions: Record<string, FunctionHandler> = {
  "confirm-power-hour-checkout": confirmPowerHourCheckout,
  "create-power-hour-checkout": createPowerHourCheckout,
  "payments-webhook": paymentsWebhook,
  "fetch-blog-post": fetchBlogPost,
  "fetch-blog-posts": fetchBlogPosts,
  "fetch-builds": fetchBuilds,
  "fetch-events": fetchEvents,
  "fetch-notion-page": fetchNotionPage,
  "fetch-portfolio": fetchPortfolio,
  "fetch-portfolio-page": fetchPortfolioPage,
  "handle-email-unsubscribe": handleEmailUnsubscribe,
  "send-transactional-email": sendTransactionalEmailFunction,
  "subscribe-newsletter": subscribeNewsletter,
  "sync-lead-to-notion": syncLeadToNotion,
};
