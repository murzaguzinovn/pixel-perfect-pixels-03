ALTER POLICY "Anyone can upload request photos"
ON storage.objects
TO anon, authenticated
WITH CHECK (
  bucket_id = 'request-photos'
  AND name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[1-5]\.(jpe?g|png|webp)$'
);