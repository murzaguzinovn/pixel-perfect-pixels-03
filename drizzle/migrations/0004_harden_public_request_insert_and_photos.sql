-- Harden public request submission and the request photo bucket.
--
-- The public form may create requests, but it must not set internal notification
-- bookkeeping fields. Those fields are owned by the server-side notifier.
-- Reset broad platform defaults before granting only application privileges.
REVOKE ALL ON TABLE public.requests, public.partners, public.user_roles FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON TABLE public.requests TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.partners TO authenticated;
GRANT SELECT ON TABLE public.user_roles TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.partners_guard() FROM PUBLIC, anon, authenticated;

GRANT INSERT (
  id,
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
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
WHERE id = 'request-photos';
