import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Identity = { userId: string };
type Access = "loading" | "signed-out" | "denied" | "ready";

/** Revalidate on auth events and hide the previous session's data immediately. */
export function useAdminAccess(): Access {
  const [identity, setIdentity] = useState<Identity | null | undefined>(undefined);
  const [verification, setVerification] = useState<{ identity: Identity; allowed: boolean } | null>(null);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      // Do not await any Supabase operation inside the auth callback.
      setIdentity(session ? { userId: session.user.id } : null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!identity) return;
    let active = true;
    async function check() {
      if (!identity) return;
      let allowed = false;
      try {
        const { data, error } = await supabase.from("user_roles").select("role")
          .eq("user_id", identity.userId).eq("role", "admin").maybeSingle();
        allowed = !error && data?.role === "admin";
      } catch {
        // Fail closed if the backend cannot verify the role.
      }
      if (active) setVerification({ identity, allowed });
    }
    void check();
    return () => { active = false; };
  }, [identity]);

  if (identity === null) return "signed-out";
  if (!identity || verification?.identity !== identity) return "loading";
  return verification.allowed ? "ready" : "denied";
}
