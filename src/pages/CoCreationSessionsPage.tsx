import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { Check, Moon, Sun } from "lucide-react";
import { Navigation } from "@/components/Navigation";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { CTA } from "@/components/home-draft2/CTA";
import { DiagnosticDrawer } from "@/components/home-draft2/DiagnosticDrawer";
import type { CoCreationVariant } from "../../supabase/functions/_shared/co-creation-plans";

const description = "Weekly one-hour sessions where you build your own Notion and AI system with Brendan Rodgers beside you. Two-month minimum.";
const canonical = "https://threadandstack.com/services/co-creation-sessions";
const features = [
  "One 60-minute session every week, working live in your own workspace",
  "A written write-up after every call",
  "Resources and templates as we go",
  "Your own Slack channel with me between sessions",
  "A two-month minimum, so there is time to build something that holds",
];
const examples = [
  { title: "One home for scattered work", body: "A single hub in Notion for the notes, tasks and meetings that currently live in notebooks and browser tabs." },
  { title: "An agent that takes a job off your plate", body: "For example, moving new starter information from a Notion form into your HR system without anyone typing it twice." },
  { title: "Skills your AI follows every time", body: "A tasks skill, a meeting-notes skill or a client onboarding skill, written once and reused by every agent you work with." },
];

export default function CoCreationSessionsPage() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [variant, setVariant] = useState<CoCreationVariant>("monthly");
  const [introOpen, setIntroOpen] = useState(false);
  const openCheckout = (plan: CoCreationVariant) => { setVariant(plan); setCheckoutOpen(true); };
  return (
    <>
      <Helmet>
        <title>Co-Creation Sessions | Thread &amp; Stack</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={canonical} />
        <meta property="og:title" content="Co-Creation Sessions | Thread & Stack" />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={canonical} />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
      </Helmet>
      <div className="notion-canvas min-h-screen overflow-x-hidden" data-theme={theme}>
        <Navigation variant={theme === "dark" ? "image-hero" : "default"} themeToggle={
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full bg-muted/60 text-foreground/70" aria-label="Toggle theme" onClick={() => setTheme(t => t === "light" ? "dark" : "light")}>
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        } />
        <main>
          <section className="pt-32 md:pt-40">
            <div className="mx-auto max-w-3xl px-6 text-center md:px-10">
              <Link to="/services" className="mb-5 inline-block text-sm text-ink-soft underline underline-offset-4">Services</Link>
              <h1 className="font-serif-pro text-4xl font-normal italic leading-[1.05] text-balance md:text-[64px]">Build the system yourself, with me beside you every week.</h1>
              <p className="mx-auto mt-6 max-w-xl text-[15.5px] leading-relaxed text-ink-soft">Co-Creation Sessions are for founders and team leads who want to own what they build. We meet for an hour each week, you build between sessions, and the system that comes out of it is yours to run.</p>
            </div>
          </section>
          <div className="mx-auto max-w-3xl space-y-16 px-6 pt-16 md:px-10 md:pt-20">
            <section>
              <h2 className="font-serif-pro text-3xl font-normal italic">Who this is for</h2>
              <p className="mt-5 text-[15.5px] leading-relaxed text-ink-soft">You have a clear goal and you're ready to build. What you need is structure, a thinking partner, and someone who can help you through the harder parts. If you would sooner hand the whole build over, one of the build engagements on the <Link to="/services" className="underline underline-offset-4">Services page</Link> will suit you better.</p>
            </section>
            <section>
              <h2 className="font-serif-pro text-3xl font-normal italic">What you get</h2>
              <ul className="mt-5 flex flex-col gap-3 text-[15.5px] text-ink-soft">{features.map(feature => <li key={feature} className="flex items-start gap-2.5"><Check className="mt-1 h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={2.5} /><span>{feature}</span></li>)}</ul>
            </section>
            <section>
              <h2 className="font-serif-pro text-3xl font-normal italic">The kind of thing we build together</h2>
              <div className="mt-6 space-y-7">{examples.map(example => <div key={example.title}><h3 className="text-lg font-medium">{example.title}</h3><p className="mt-2 text-[15.5px] leading-relaxed text-ink-soft">{example.body}</p></div>)}</div>
            </section>
            <section>
              <h2 className="font-serif-pro text-3xl font-normal italic">How the sessions work</h2>
              <div className="mt-6 space-y-7">
                <div>
                  <h3 className="text-lg font-medium">Sessions are one-to-one</h3>
                  <p className="mt-2 text-[15.5px] leading-relaxed text-ink-soft">It's you and me in the room. If you'd like to bring in a colleague, that becomes team consulting and is priced differently, so <Button variant="link" className="h-auto p-0 text-inherit text-[15.5px] underline underline-offset-4" onClick={() => setIntroOpen(true)}>talk to me first</Button>.</p>
                </div>
                <div>
                  <h3 className="text-lg font-medium">Slack for the length of the engagement</h3>
                  <p className="mt-2 text-[15.5px] leading-relaxed text-ink-soft">You get a Slack user and a dedicated channel with me. Access is removed when the engagement ends.</p>
                </div>
                <div>
                  <h3 className="text-lg font-medium">Workshops and other services</h3>
                  <p className="mt-2 text-[15.5px] leading-relaxed text-ink-soft">If you're also thinking about a workshop or a larger build, that's worth <Button variant="link" className="h-auto p-0 text-inherit text-[15.5px] underline underline-offset-4" onClick={() => setIntroOpen(true)}>a discovery call</Button>.</p>
                </div>
              </div>
            </section>
            <section>
              <h2 className="font-serif-pro text-3xl font-normal italic">Two ways to pay</h2>
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <div className="flex flex-col rounded-2xl bg-card p-6 text-card-foreground shadow-md">
                  <h3 className="text-xl font-medium">Monthly</h3><p className="mt-4 text-2xl font-medium">£1,600 a month</p><p className="mt-3 text-sm text-ink-soft">Two-month minimum.</p>
                  <Button className="mt-6 w-full" onClick={() => openCheckout("monthly")}>Start monthly</Button>
                </div>
                <div className="flex flex-col rounded-2xl bg-card p-6 text-card-foreground shadow-md">
                  <h3 className="text-xl font-medium">Upfront</h3><p className="mt-4 text-2xl font-medium">£3,000</p><p className="mt-3 text-sm text-ink-soft">Covers your first two months.</p>
                  <Button className="mt-6 w-full" onClick={() => openCheckout("upfront")}>Pay upfront</Button>
                </div>
              </div>
              <p className="mt-6 text-sm leading-relaxed text-ink-soft">Secure payment via Stripe. I'll be in touch within one working day to book your first session.</p>
              <Button variant="link" className="mt-3 h-auto whitespace-normal p-0 text-left" onClick={() => setIntroOpen(true)}>Not ready to commit? Request an intro call</Button>
            </section>
          </div>
          <CTA theme={theme} showEyebrow={false} />
        </main>
        <Footer />
        {/* Co-Creation Sessions are invoiced, not paid by card. Both plan buttons book the £395 Stack Diagnostic, which counts towards the engagement. */}
        <DiagnosticDrawer open={checkoutOpen} onOpenChange={setCheckoutOpen} initialMode="diagnostic" theme={theme} source={`co-creation-sessions-${variant}`} />
        <DiagnosticDrawer open={introOpen} onOpenChange={setIntroOpen} initialMode="intro" theme={theme} source="co-creation-sessions-intro" />
      </div>
    </>
  );
}