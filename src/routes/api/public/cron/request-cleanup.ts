import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/cron/request-cleanup")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticateCronRequest } = await import("@/integrations/supabase/cron-auth");
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
        const { error: expiryError } = await db.rpc("expire_request_submissions");
        if (expiryError) return new Response("Expiry failed", { status: 503 });
        // Signed upload tokens may remain valid after reservation expiry.
        // Wait an additional three hours before removing any object.
        const cutoff = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
        const { data, error } = await db.from("request_submissions")
          .select("id,photo_manifest").eq("state", "expired").is("cleaned_at", null)
          .lt("expires_at", cutoff).order("expires_at").limit(10);
        if (error) return new Response("Cleanup query failed", { status: 503 });
        let cleaned = 0;
        for (const row of data ?? []) {
          const { data: existing, error: lookupError } = await supabaseAdmin.from("requests")
            .select("id").eq("id", row.id).maybeSingle();
          if (lookupError || existing) continue;
          const manifest = row.photo_manifest as { path: string }[];
          if (!Array.isArray(manifest) || manifest.some(p =>
            typeof p?.path !== "string" || !p.path.startsWith(row.id + "/") ||
            !/^[1-5]\.(jpeg|png|webp)$/.test(p.path.slice(row.id.length + 1))
          )) continue;
          if (manifest.length) {
            const { error: removeError } = await supabaseAdmin.storage.from("request-photos")
              .remove(manifest.map(p => p.path));
            if (removeError) continue;
          }
          const { error: markError } = await db.from("request_submissions")
            .update({ cleaned_at: new Date().toISOString(), photo_manifest: [] })
            .eq("id", row.id).eq("state", "expired");
          if (!markError) cleaned++;
        }
        return Response.json({ cleaned });
      },
    },
  },
});
