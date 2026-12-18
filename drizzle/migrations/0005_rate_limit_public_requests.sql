-- Rate-limit public requests by normalized phone number.
-- A transaction-scoped advisory lock makes the check safe against concurrent
-- inserts using the same phone number.
CREATE INDEX IF NOT EXISTS requests_phone_created_at_idx
  ON public.requests (customer_phone, created_at DESC);

CREATE OR REPLACE FUNCTION public.limit_request_submission_rate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  recent_hour_count integer;
  recent_day_count integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.customer_phone, 0));

  SELECT
    count(*) FILTER (WHERE created_at >= now() - interval '1 hour'),
    count(*) FILTER (WHERE created_at >= now() - interval '24 hours')
  INTO recent_hour_count, recent_day_count
  FROM public.requests
  WHERE customer_phone = NEW.customer_phone
    AND created_at >= now() - interval '24 hours';

  IF recent_hour_count >= 3 THEN
    RAISE EXCEPTION 'Too many requests for this phone number. Try again later.'
      USING ERRCODE = 'PT429';
  END IF;

  IF recent_day_count >= 10 THEN
    RAISE EXCEPTION 'Daily request limit reached for this phone number.'
      USING ERRCODE = 'PT429';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS requests_submission_rate_limit ON public.requests;
CREATE TRIGGER requests_submission_rate_limit
  BEFORE INSERT ON public.requests
  FOR EACH ROW
  EXECUTE FUNCTION public.limit_request_submission_rate();

REVOKE EXECUTE ON FUNCTION public.limit_request_submission_rate() FROM PUBLIC, anon, authenticated;
