-- Harden public request submission and the request photo bucket.
--
-- The public form may create requests, but it must not set internal notification
-- bookkeeping fields. Those fields are owned by the server-side notifier.
REVOKE INSERT ON TABLE public.requests FROM anon, authenticated;

GRANT INSERT (
  customer_name,
  customer_phone,
  city,
  category,
  description,
  budget,
  desired_deadline,
  district,
  image_url,
  photo_paths,
  wishes
) ON TABLE public.requests TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can submit a new request" ON public.requests;
CREATE POLICY "Anyone can submit a new request"
  ON public.requests
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'new'
    AND admin_note IS NULL
    AND telegram_notified_at IS NULL
    AND telegram_last_attempt_at IS NULL
  );

-- Enforce the same upload limits at the storage service, not only in the browser.
-- This is a no-op if the bucket has not yet been created in this Supabase project.
UPDATE storage.buckets
SET
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
WHERE id = 'request-photos';
