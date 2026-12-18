-- Additive migration; existing public form remains available during rollout.
CREATE TABLE public.request_submissions (
  id uuid PRIMARY KEY,
  payload_hash text NOT NULL CHECK (payload_hash ~ '^[a-f0-9]{64}$'),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  photo_manifest jsonb NOT NULL CHECK (
    jsonb_typeof(photo_manifest) = 'array' AND jsonb_array_length(photo_manifest) <= 5
  ),
  state text NOT NULL DEFAULT 'reserved' CHECK (state IN ('reserved', 'committed', 'expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '2 hours'),
  committed_at timestamptz,
  CHECK (expires_at > created_at),
  CHECK ((state = 'committed') = (committed_at IS NOT NULL))
);
ALTER TABLE public.request_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.request_submissions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.request_submissions TO service_role;
CREATE INDEX request_submissions_expiry_idx
  ON public.request_submissions (expires_at) WHERE state = 'reserved';

-- Only the trusted server may call this after verifying uploaded objects.
CREATE FUNCTION public.commit_request_submission(p_id uuid, p_hash text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  reservation public.request_submissions%ROWTYPE;
BEGIN
  SELECT * INTO reservation FROM public.request_submissions
    WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR reservation.payload_hash IS DISTINCT FROM p_hash THEN
    RAISE EXCEPTION 'Submission conflict' USING ERRCODE = 'PT409';
  END IF;
  IF reservation.state = 'committed' THEN
    RETURN reservation.id;
  END IF;
  IF reservation.state <> 'reserved' OR reservation.expires_at <= now() THEN
    RAISE EXCEPTION 'Submission expired' USING ERRCODE = 'PT410';
  END IF;
  INSERT INTO public.requests (
    id, customer_name, customer_phone, city, category, description,
    budget, desired_deadline, district, image_url, wishes, photo_paths
  )
  SELECT p_id, p.customer_name, p.customer_phone, p.city, p.category,
    p.description, p.budget, p.desired_deadline, p.district, p.image_url,
    p.wishes, p.photo_paths
  FROM jsonb_populate_record(NULL::public.requests, reservation.payload) AS p;
  UPDATE public.request_submissions
    SET state = 'committed', committed_at = now(), payload = '{}'::jsonb,
        photo_manifest = '[]'::jsonb
    WHERE id = p_id;
  RETURN p_id;
END;
$$;
REVOKE ALL ON FUNCTION public.commit_request_submission(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.commit_request_submission(uuid, text) TO service_role;

-- Bound reservation creation independently of final request insertion.
ALTER TABLE public.request_submissions ADD COLUMN phone_hash text;
CREATE INDEX request_submissions_phone_created_idx
  ON public.request_submissions (phone_hash, created_at DESC);
CREATE FUNCTION public.guard_request_reservation()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(NEW.id::text, 1));
  IF EXISTS (SELECT 1 FROM public.request_submissions WHERE id = NEW.id) THEN
    RETURN NULL;
  END IF;
  IF NEW.payload->>'customer_phone' IS NULL OR
     NEW.payload->>'customer_phone' !~ '^\+77[0-9]{9}$' THEN
    RAISE EXCEPTION 'Invalid phone' USING ERRCODE = 'PT422';
  END IF;
  -- Serialize the global reservation budget before per-phone accounting.
  PERFORM pg_catalog.pg_advisory_xact_lock(60617, 1);
  IF (SELECT count(*) FROM public.request_submissions WHERE created_at >= now() - interval '1 minute') >= 30 THEN
    RAISE EXCEPTION 'Global reservation limit reached' USING ERRCODE = 'PT429';
  END IF;
  NEW.phone_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(NEW.payload->>'customer_phone', 'UTF8')), 'hex');
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(NEW.phone_hash, 2));
  IF (SELECT count(*) FROM public.request_submissions
      WHERE phone_hash = NEW.phone_hash AND created_at >= now() - interval '1 hour') >= 5
     OR (SELECT count(*) FROM public.request_submissions
      WHERE phone_hash = NEW.phone_hash AND created_at >= now() - interval '24 hours') >= 15 THEN
    RAISE EXCEPTION 'Reservation limit reached' USING ERRCODE = 'PT429';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_request_reservation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_request_reservation BEFORE INSERT ON public.request_submissions
FOR EACH ROW EXECUTE FUNCTION public.guard_request_reservation();

-- Retain the manifest until Storage cleanup succeeds. Clear customer data immediately.
ALTER TABLE public.request_submissions ADD COLUMN cleaned_at timestamptz;
CREATE FUNCTION public.expire_request_submissions()
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE affected integer;
BEGIN
  WITH candidates AS (
    SELECT id FROM public.request_submissions
    WHERE state = 'reserved' AND expires_at <= now()
    ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
  )
  UPDATE public.request_submissions AS s SET state = 'expired', payload = '{}'::jsonb
  FROM candidates AS c WHERE s.id = c.id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$;
REVOKE ALL ON FUNCTION public.expire_request_submissions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_request_submissions() TO service_role;

CREATE INDEX request_submissions_created_idx ON public.request_submissions(created_at);
