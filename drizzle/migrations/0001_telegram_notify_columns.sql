ALTER TABLE public.requests ADD COLUMN IF NOT EXISTS telegram_notified_at timestamptz;
ALTER TABLE public.requests ADD COLUMN IF NOT EXISTS telegram_last_attempt_at timestamptz;
COMMENT ON COLUMN public.requests.telegram_notified_at IS 'Set only after Telegram accepted the notification';
COMMENT ON COLUMN public.requests.telegram_last_attempt_at IS 'Short lease preventing parallel duplicate sends; cleared on failure';