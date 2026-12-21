import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface AdminUser {
  email: string;
}

/**
 * Who is signed in to the admin screens.
 * Sign-in is by emailed link; the backend keeps the session in a cookie and decides who is an admin.
 */
export const useAdminAuth = () => {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    supabase.functions.invoke("admin-session").then(({ data }) => {
      if (cancelled) return;
      setUser(data?.user ?? null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.functions.invoke("admin-logout");
    setUser(null);
  }, []);

  // Anyone with a session is an admin: the backend only ever creates sessions for admins.
  return { user, loading, isAdmin: !!user, signOut };
};
