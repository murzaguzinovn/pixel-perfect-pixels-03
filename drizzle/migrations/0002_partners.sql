CREATE TABLE public.partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  phone text NOT NULL CHECK (phone ~ '^\+77\d{9}$'),
  cities text[] NOT NULL DEFAULT '{}',
  categories text[] NOT NULL DEFAULT '{}',
  experience_years int CHECK (experience_years BETWEEN 0 AND 60),
  about text CHECK (char_length(about) <= 2000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_note text
);
GRANT SELECT, INSERT, UPDATE ON public.partners TO authenticated;
GRANT ALL ON public.partners TO service_role;
ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own partner" ON public.partners FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "Owner creates own partner" ON public.partners FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status = 'pending' AND admin_note IS NULL);
CREATE POLICY "Owner or admin updates partner" ON public.partners FOR UPDATE TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid())) WITH CHECK (user_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.partners_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  IF NOT public.is_admin(auth.uid()) THEN
    NEW.user_id := OLD.user_id;
    NEW.admin_note := OLD.admin_note;
    -- any owner edit sends profile back to moderation
    NEW.status := 'pending';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER partners_guard BEFORE UPDATE ON public.partners FOR EACH ROW EXECUTE FUNCTION public.partners_guard();