/// <reference types="node" />
import { describe, test } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert";
import { CO_CREATION_PLANS, bookingPlan, isCoCreationBooking } from "../../supabase/functions/_shared/co-creation-plans";

describe("Co-Creation Sessions purchase rules", () => {
  test("monthly is a GBP subscription at £1,600 every month", () => {
    const plan = CO_CREATION_PLANS.monthly;
    deepStrictEqual([plan.price, plan.currency, plan.mode, plan.interval, plan.lookupKey], [160000, "gbp", "subscription", "month", "co_creation_sessions_monthly"]);
  });
  test("upfront is a one-off GBP payment of £3,000", () => {
    const plan = CO_CREATION_PLANS.upfront;
    deepStrictEqual([plan.price, plan.currency, plan.mode, plan.lookupKey], [300000, "gbp", "payment", "co_creation_sessions_upfront"]);
  });
  test("both current plans have a two-month minimum", () => {
    deepStrictEqual(Object.values(CO_CREATION_PLANS).map(plan => plan.minimumMonths), [2, 2]);
  });
  test("both current plans provide 60-minute sessions", () => {
    deepStrictEqual(Object.values(CO_CREATION_PLANS).map(plan => plan.sessionMinutes), [60, 60]);
  });
  test("retired variants cannot be selected for a new checkout", () => {
    deepStrictEqual(Object.keys(CO_CREATION_PLANS), ["monthly", "upfront"]);
    strictEqual("single" in CO_CREATION_PLANS, false);
    strictEqual("six" in CO_CREATION_PLANS, false);
  });
  test("historical single bookings retain their purchased duration and price", () => {
    const plan = bookingPlan("co-design-single");
    deepStrictEqual([plan.price, plan.sessionMinutes, plan.legacy], [39500, 90, true]);
  });
  test("historical six-session bookings retain their purchased duration and price", () => {
    const plan = bookingPlan("co-design-six");
    deepStrictEqual([plan.price, plan.sessionMinutes, plan.legacy], [250000, 90, true]);
  });
  test("both old and new bookings use the session confirmation flow, not diagnostics", () => {
    deepStrictEqual(["co-design-single", "co-design-six", "co-creation-monthly", "co-creation-upfront", "diagnostic", null].map(isCoCreationBooking), [true, true, true, true, false, false]);
  });
});