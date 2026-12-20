import type { Env } from "../env";
import { fetchBlogPosts } from "./fetch-blog-posts";
import { fetchBuilds } from "./fetch-builds";
import { fetchEvents } from "./fetch-events";
import { fetchPortfolio } from "./fetch-portfolio";

export type FunctionHandler = (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;

// Every backend function the site can call, by the name the frontend uses.
// Names match the old Supabase edge functions so the frontend calls stay the same.
export const functions: Record<string, FunctionHandler> = {
  "fetch-blog-posts": fetchBlogPosts,
  "fetch-builds": fetchBuilds,
  "fetch-events": fetchEvents,
  "fetch-portfolio": fetchPortfolio,
};
