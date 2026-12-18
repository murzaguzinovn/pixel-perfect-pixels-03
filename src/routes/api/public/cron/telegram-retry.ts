import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/cron/telegram-retry")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticateCronRequest } = await import("@/integrations/supabase/cron-auth");
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { deliverRequestNotification } = await import("@/lib/telegram-delivery.server");
        const cutoff = new Date(Date.now() - 5 * 60 * 1000).toISOString();
        const minCreated = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
        const { data, error } = await supabaseAdmin.from("requests")
          .select("id").is("telegram_notified_at", null)
          .gte("created_at", minCreated)
          .or(`telegram_last_attempt_at.is.null,telegram_last_attempt_at.lt.${cutoff}`)
          .order("telegram_last_attempt_at", { ascending: true, nullsFirst: true })
          .limit(2);
        if (error) return new Response("Retry query failed", { status: 503 });
        const results = await Promise.allSettled((data ?? []).map(({ id }) => deliverRequestNotification(id)));
        return Response.json({
          attempted: results.length,
          sent: results.filter(r => r.status === "fulfilled" && r.value.sent).length,
        });
      },
    },
  },
});
