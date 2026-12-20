// Pure shared data for checkout, receipts and legacy booking display.
export const CO_CREATION_PLANS = {
  monthly: {
    label: "Monthly",
    price: 160000,
    currency: "gbp",
    mode: "subscription",
    interval: "month",
    minimumMonths: 2,
    sessionMinutes: 60,
    lookupKey: "co_creation_sessions_monthly",
    storedVariant: "co-creation-monthly",
    blurb: "£1,600 a month. Two-month minimum.",
  },
  upfront: {
    label: "Upfront",
    price: 300000,
    currency: "gbp",
    mode: "payment",
    minimumMonths: 2,
    sessionMinutes: 60,
    lookupKey: "co_creation_sessions_upfront",
    storedVariant: "co-creation-upfront",
    blurb: "£3,000 for your first two months.",
  },
} as const;

export type CoCreationVariant = keyof typeof CO_CREATION_PLANS;

export function isCoCreationBooking(variant?: string | null): boolean {
  return variant?.startsWith("co-creation-") === true || variant?.startsWith("co-design-") === true;
}

export function bookingPlan(variant?: string | null) {
  if (variant === "co-creation-monthly") return { label: "Monthly", price: 160000, sessionMinutes: 60, legacy: false };
  if (variant === "co-creation-upfront") return { label: "Upfront", price: 300000, sessionMinutes: 60, legacy: false };
  if (variant === "co-design-six") return { label: "Six-session series", price: 250000, sessionMinutes: 90, legacy: true };
  if (variant === "co-design-single") return { label: "Single session", price: 39500, sessionMinutes: 90, legacy: true };
  return { label: "Booking", price: null, sessionMinutes: null, legacy: true };
}