import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { toast } from "sonner";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";

// Sign-in is by emailed link: enter your email, open the link, and you're in. No password.
const AdminLoginPage = () => {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [verifying, setVerifying] = useState(!!token);
  const verifyStarted = useRef(false);
  const navigate = useNavigate();

  // Arriving from the emailed link: exchange its token for a signed-in session.
  useEffect(() => {
    if (!token || verifyStarted.current) return;
    verifyStarted.current = true;
    supabase.functions.invoke("admin-verify", { body: { token } }).then(({ error }) => {
      if (error) {
        toast.error(error.message || "This sign-in link didn't work. Ask for a new one.");
        setSearchParams({}, { replace: true });
        setVerifying(false);
        return;
      }
      toast.success("Signed in");
      navigate("/admin", { replace: true });
    });
  }, [token, navigate, setSearchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.functions.invoke("admin-login", { body: { email: email.trim() } });
    setLoading(false);
    if (error) {
      toast.error("Couldn't send the link. Please try again.");
      return;
    }
    setSent(true);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center gap-2 mb-2">
            <Link to="/">
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
          </div>
          <CardTitle>{sent ? "Check your email" : "Admin Login"}</CardTitle>
          <CardDescription>
            {verifying
              ? "Signing you in…"
              : sent
                ? "If that address is an admin's, a sign-in link is on its way. It works once and lasts 15 minutes."
                : "Enter your email and we'll send you a sign-in link. No password needed."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {verifying ? (
            <div className="flex justify-center py-4">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : sent ? (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setSent(false)}
                className="text-sm text-primary hover:underline"
              >
                Use a different email
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  autoComplete="email"
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Sending...
                  </>
                ) : (
                  "Email me a sign-in link"
                )}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminLoginPage;
