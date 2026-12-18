import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";


// Public endpoint: accepts only a request id. City/category are read from the DB.
// telegram_notified_at is set only after Telegram accepts the message;
// telegram_last_attempt_at is a short lease against parallel duplicates, cleared on failure.
export const notifyNewRequest = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { deliverRequestNotification } = await import("./telegram-delivery.server");
    return deliverRequestNotification(data.requestId);
  });
