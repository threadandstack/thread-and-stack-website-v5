/// <reference types="node" />
import { test } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { z } from "zod";
import { CO_CREATION_PLANS } from "../../supabase/functions/_shared/co-creation-plans";

// Exercise the actual undeployed handler with isolated payment/storage doubles.
for (const variant of ["monthly", "upfront"] as const) {
  test(`${variant} checkout uses the exact GBP price without tax or price replacement`, async () => {
    const plan = CO_CREATION_PLANS[variant];
    let handler: ((request: Request) => Promise<Response>) | undefined;
    let sessionParams: Record<string, unknown> | undefined;
    let priceCreates = 0;
    const stripe = {
      prices: {
        list: async () => ({ data: [{ id: "price_test", product: "product_test", unit_amount: plan.price, currency: "gbp", tax_behavior: "unspecified", type: variant === "monthly" ? "recurring" : "one_time", recurring: variant === "monthly" ? { interval: "month", interval_count: 1 } : null }] }),
        create: async () => { priceCreates++; throw new Error("Price replacement is not permitted"); },
      },
      products: { retrieve: async () => ({ name: "Co-Creation Sessions" }) },
      customers: { list: async () => ({ data: [] }), create: async () => ({ id: "customer_test" }) },
      checkout: { sessions: { create: async (params: Record<string, unknown>) => { sessionParams = params; return { id: "session_test", client_secret: "test_secret" }; } } },
    };
    const storage = { from: () => ({ insert: () => ({ select: () => ({ single: async () => ({ data: { id: "booking_test" }, error: null }) }) }), update: () => ({ eq: async () => ({ error: null }) }) }) };
    const source = readFileSync(new URL("../../supabase/functions/create-co-design-checkout/index.ts", import.meta.url), "utf8").replace(/^import .*;\n/gm, "");
    const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2022 } });
    runInNewContext(outputText, { z, CO_CREATION_PLANS, createClient: () => storage, createStripeClient: () => stripe, corsHeaders: {}, URL, Response, console, Deno: { env: { get: () => "test-only" }, serve: (fn: typeof handler) => { handler = fn; } } });
    if (!handler) throw new Error("Checkout handler did not register");
    const response = await handler(new Request("https://example.test", { method: "POST", body: JSON.stringify({ variant, name: "Test Buyer", email: "buyer@example.test", consent: true, environment: "sandbox", returnUrl: "https://threadandstack.com/co-design/thank-you?session_id={CHECKOUT_SESSION_ID}" }) }));
    strictEqual(response.status, 200);
    if (!sessionParams) throw new Error("Checkout session was not created");
    strictEqual(sessionParams.mode, plan.mode);
    deepStrictEqual(JSON.parse(JSON.stringify(sessionParams.line_items)), [{ price: "price_test", quantity: 1 }]);
    strictEqual("automatic_tax" in sessionParams, false);
    strictEqual("managed_payments" in sessionParams, false);
    strictEqual(priceCreates, 0);
  });
}