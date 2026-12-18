-- CUTOVER: apply after the new partner form (explicit column selects) and
-- admin moderation page are deployed and tested. Do not register in the
-- automatic Drizzle journal until that rollout is authorized.
REVOKE ALL ON TABLE public.partners FROM PUBLIC, anon, authenticated;
GRANT SELECT (id,user_id,created_at,updated_at,name,phone,cities,categories,experience_years,about,status)
  ON TABLE public.partners TO authenticated;
GRANT INSERT (user_id,name,phone,cities,categories,experience_years,about)
  ON TABLE public.partners TO authenticated;
GRANT UPDATE (name,phone,cities,categories,experience_years,about,status)
  ON TABLE public.partners TO authenticated;

-- The user_roles policy already exposes only the caller's roles, so this
-- helper does not need definer privileges. Do not expose other users' roles.
CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(_user_id = auth.uid(), false) AND EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'admin'
  )
$$;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;

-- Only trusted moderation can change status. Owner edits always invalidate
-- approval. The revision changes even during repeated edits in one transaction.
CREATE OR REPLACE FUNCTION public.partners_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  NEW.updated_at := greatest(clock_timestamp(), OLD.updated_at + interval '1 microsecond');
  IF current_user <> 'service_role' AND NOT public.is_admin(auth.uid()) THEN
    NEW.user_id := OLD.user_id;
    NEW.admin_note := OLD.admin_note;
    NEW.status := 'pending';
  ELSIF current_user <> 'service_role' AND
      ROW(NEW.name, NEW.phone, NEW.cities, NEW.categories, NEW.experience_years, NEW.about)
      IS DISTINCT FROM
      ROW(OLD.name, OLD.phone, OLD.cities, OLD.categories, OLD.experience_years, OLD.about) THEN
    NEW.status := 'pending';
  END IF;
  RETURN NEW;
END
$$;
REVOKE EXECUTE ON FUNCTION public.partners_guard() FROM PUBLIC, anon, authenticated;

-- Validate catalog selections at the database boundary, including requests
-- sent directly to PostgREST. NOT VALID avoids rewriting or rejecting legacy
-- rows during deployment; inspect invalid legacy rows before validating.
ALTER TABLE public.partners
  ADD CONSTRAINT partners_cities_catalog CHECK (
    array_ndims(cities) = 1 AND cardinality(cities) BETWEEN 1 AND 21
    AND cities <@ ARRAY[
      'Алматы','Астана','Шымкент','Караганда','Актобе','Тараз','Павлодар','Усть-Каменогорск',
      'Семей','Атырау','Костанай','Кызылорда','Уральск','Петропавловск','Актау','Туркестан',
      'Кокшетау','Талдыкорган','Экибастуз','Жезказган','Конаев'
    ]::text[]
  ) NOT VALID,
  ADD CONSTRAINT partners_categories_catalog CHECK (
    array_ndims(categories) = 1 AND cardinality(categories) BETWEEN 1 AND 10
    AND categories <@ ARRAY[
      'kitchen','wardrobe','bedroom','living','kids','upholstered','office','repair','hardware','other'
    ]::text[]
  ) NOT VALID,
  ADD CONSTRAINT partners_trimmed_name CHECK (char_length(btrim(name)) BETWEEN 2 AND 100) NOT VALID;

CREATE INDEX IF NOT EXISTS partners_created_id_idx ON public.partners (created_at DESC, id DESC);
