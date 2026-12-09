const clientToken = import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN as string | undefined;

export function PaymentTestModeBanner() {
  if (!clientToken || (!clientToken.startsWith("pk_test_") && !clientToken.startsWith("pk_live_"))) {
    return <div role="status" className="w-full bg-destructive/10 px-4 py-2 text-center text-sm text-destructive">Production checkout is not configured. Complete Stripe go-live in your Lovable project to accept real payments.</div>;
  }
  if (!clientToken.startsWith("pk_test_")) return null;
  return (
    <div className="w-full bg-muted border-b border-border px-4 py-2 text-center text-sm text-foreground">
      All payments made in the preview are in test mode.{" "}
      <a
        href="https://docs.lovable.dev/features/payments#test-and-live-environments"
        target="_blank"
        rel="noopener noreferrer"
        className="underline font-medium"
      >
        Read more
      </a>
    </div>
  );
}
