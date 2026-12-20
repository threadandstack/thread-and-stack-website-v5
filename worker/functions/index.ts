import type { Env } from "../env";
import {
  confirmCoDesignCheckout,
  confirmPowerHourCheckout,
  createCoDesignCheckout,
  createPowerHourCheckout,
  paymentsWebhook,
} from "./checkout";
import { fetchBlogPost } from "./fetch-blog-post";
import { fetchBlogPosts } from "./fetch-blog-posts";
import { fetchBuilds } from "./fetch-builds";
import { fetchEvents } from "./fetch-events";
import { fetchNotionPage } from "./fetch-notion-page";
import { fetchPortfolio } from "./fetch-portfolio";
import { fetchPortfolioPage } from "./fetch-portfolio-page";
import { handleEmailUnsubscribe } from "./handle-email-unsubscribe";
import { sendTransactionalEmailFunction } from "./send-transactional-email";
import { syncLeadToNotion } from "./sync-lead-to-notion";

export type FunctionHandler = (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;

// Every backend function the site can call, by the name the frontend uses.
// Names match the old Supabase edge functions so the frontend calls stay the same.
export const functions: Record<string, FunctionHandler> = {
  "confirm-co-design-checkout": confirmCoDesignCheckout,
  "confirm-power-hour-checkout": confirmPowerHourCheckout,
  "create-co-design-checkout": createCoDesignCheckout,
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
  "sync-lead-to-notion": syncLeadToNotion,
};
