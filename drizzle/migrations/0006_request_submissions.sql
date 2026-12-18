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
