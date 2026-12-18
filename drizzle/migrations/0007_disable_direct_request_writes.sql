-- CUTOVER ONLY: apply after the new server API and client are verified.
REVOKE INSERT ON public.requests FROM PUBLIC, anon, authenticated;
REVOKE INSERT (id, customer_name, customer_phone, city, category, description,
  budget, desired_deadline, district, image_url, photo_paths, wishes)
  ON public.requests FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS "Anyone can submit a new request" ON public.requests;
DROP POLICY IF EXISTS "Anyone can upload request photos" ON storage.objects;
