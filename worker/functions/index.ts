import type { Env } from "../env";
import { fetchBlogPost } from "./fetch-blog-post";
import { fetchBlogPosts } from "./fetch-blog-posts";
import { fetchBuilds } from "./fetch-builds";
import { fetchEvents } from "./fetch-events";
import { fetchNotionPage } from "./fetch-notion-page";
import { fetchPortfolio } from "./fetch-portfolio";
import { fetchPortfolioPage } from "./fetch-portfolio-page";
import { syncLeadToNotion } from "./sync-lead-to-notion";

export type FunctionHandler = (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;

// Every backend function the site can call, by the name the frontend uses.
// Names match the old Supabase edge functions so the frontend calls stay the same.
export const functions: Record<string, FunctionHandler> = {
  "fetch-blog-post": fetchBlogPost,
  "fetch-blog-posts": fetchBlogPosts,
  "fetch-builds": fetchBuilds,
  "fetch-events": fetchEvents,
  "fetch-notion-page": fetchNotionPage,
  "fetch-portfolio": fetchPortfolio,
  "fetch-portfolio-page": fetchPortfolioPage,
  "sync-lead-to-notion": syncLeadToNotion,
};
