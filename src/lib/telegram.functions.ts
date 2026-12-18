import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const LEASE_SECONDS = 30;
const MAX_AGE_HOURS = 168;

// Public endpoint: accepts only a request id. City/category are read from the DB.
// telegram_notified_at is set only after Telegram accepts the message;
// telegram_last_attempt_at is a short lease against parallel duplicates, cleared on failure.
export const notifyNewRequest = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { buildMessage, sendTelegram } = await import("./telegram.server");
    const origin = process.env["APP_PUBLIC_URL"];
    if (!origin) return { sent: false };
    const now = Date.now();
    const leaseCutoff = new Date(now - LEASE_SECONDS * 1000).toISOString();
    const minCreated = new Date(now - MAX_AGE_HOURS * 3600 * 1000).toISOString();

    const { data: claimed, error } = await supabaseAdmin
      .from("requests")
      .update({ telegram_last_attempt_at: new Date(now).toISOString() })
      .eq("id", data.requestId)
      .is("telegram_notified_at", null)
      .gte("created_at", minCreated)
      .or(`telegram_last_attempt_at.is.null,telegram_last_attempt_at.lt.${leaseCutoff}`)
      .select("id, city, category, created_at")
      .maybeSingle();
    if (error) {
      console.error("[telegram] claim failed:", error.message);
      return { sent: false };
    }
    if (!claimed) return { sent: false };

    try {
      const url = new URL(origin);
      if (url.protocol !== "https:") throw new Error("Invalid public URL");
      const adminUrl = `${url.origin}/admin`;
      await sendTelegram(buildMessage({ ...claimed, adminUrl }));
      const { error: markError } = await supabaseAdmin
        .from("requests")
        .update({ telegram_notified_at: new Date().toISOString() })
        .eq("id", claimed.id)
        .eq("telegram_last_attempt_at", new Date(now).toISOString());
      if (markError) return { sent: false };
      return { sent: true };
    } catch (e) {
      console.error("[telegram] send failed:", e instanceof Error ? e.message : e);
      // Keep the lease on failure to prevent immediate retry storms.
      return { sent: false };
    }
  });
