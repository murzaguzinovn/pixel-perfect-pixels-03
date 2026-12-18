-- Test role boundaries in disposable PostgreSQL only.
-- The workflow supplies auth.uid() using a simulated JWT subject.
INSERT INTO auth.users(id) VALUES
  ('a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000002'),
  ('a0000000-0000-4000-8000-000000000003');
INSERT INTO public.user_roles(user_id, role)
VALUES ('a0000000-0000-4000-8000-000000000003', 'admin');
INSERT INTO storage.objects(bucket_id,name)
VALUES ('request-photos','12345678-1234-4234-8234-123456789abc/1.png');

DO $$
BEGIN
  IF has_any_column_privilege('anon','public.partners','SELECT')
     OR has_any_column_privilege('anon','public.requests','SELECT')
     OR has_any_column_privilege('anon','public.user_roles','SELECT')
     OR has_function_privilege('anon','public.is_admin(uuid)','EXECUTE')
  THEN RAISE EXCEPTION 'Anonymous data access'; END IF;
  IF has_column_privilege('authenticated','public.partners','admin_note','SELECT')
     OR has_column_privilege('authenticated','public.partners','admin_note','UPDATE')
     OR has_column_privilege('authenticated','public.partners','id','INSERT')
     OR has_column_privilege('authenticated','public.partners','id','UPDATE')
     OR has_column_privilege('authenticated','public.partners','user_id','UPDATE')
     OR has_column_privilege('authenticated','public.partners','created_at','INSERT')
     OR has_column_privilege('authenticated','public.partners','updated_at','UPDATE')
     OR has_column_privilege('authenticated','public.partners','status','INSERT')
  THEN RAISE EXCEPTION 'Partner internal columns exposed'; END IF;
END $$;

SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM id FROM public.requests;
    RAISE EXCEPTION 'Anonymous read accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO storage.objects(bucket_id,name)
    VALUES ('request-photos','12345678-1234-4234-8234-123456789abc/2.png');
    RAISE EXCEPTION 'Anonymous direct upload accepted after cutover';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;

-- Owner 1: may create a valid profile, cannot write another person's profile.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000001',false);
DO $$
DECLARE changed integer;
BEGIN
  IF public.is_admin(auth.uid()) OR public.is_admin('a0000000-0000-4000-8000-000000000003')
  THEN RAISE EXCEPTION 'Role enumeration or privilege escalation'; END IF;
  BEGIN
    INSERT INTO public.partners(user_id,name,phone,cities,categories)
     VALUES ('a0000000-0000-4000-8000-000000000002','Other profile','+77000000011',ARRAY['Костанай'],ARRAY['kitchen']);
    RAISE EXCEPTION 'Other user profile creation accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.partners(user_id,name,phone,cities,categories)
     VALUES (auth.uid(),'Bad profile','+77000000011',ARRAY['Unknown'],ARRAY['kitchen']);
    RAISE EXCEPTION 'Invalid city accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public.partners(user_id,name,phone,cities,categories)
     VALUES (auth.uid(),'Bad profile','+77000000011',ARRAY['Костанай'],ARRAY[]::text[]);
    RAISE EXCEPTION 'Empty category list accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  INSERT INTO public.partners(user_id,name,phone,cities,categories)
    VALUES (auth.uid(),'Owner One','+77000000011',ARRAY['Костанай'],ARRAY['kitchen']);
  IF (SELECT count(id) FROM public.partners) <> 1 THEN RAISE EXCEPTION 'Owner cannot read own profile'; END IF;
  UPDATE public.partners SET status='approved' WHERE user_id=auth.uid();
  IF (SELECT status FROM public.partners WHERE user_id=auth.uid()) <> 'pending'
    THEN RAISE EXCEPTION 'Owner self-approved'; END IF;
  BEGIN
    UPDATE public.partners SET id=gen_random_uuid() WHERE user_id=auth.uid();
    RAISE EXCEPTION 'Owner changed profile id';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM admin_note FROM public.partners;
    RAISE EXCEPTION 'Owner read private moderation notes';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.user_roles(user_id,role) VALUES (auth.uid(),'admin');
    RAISE EXCEPTION 'Owner created admin role';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF (SELECT count(id) FROM public.requests) <> 0
     OR (SELECT count(id) FROM storage.objects) <> 0 THEN
    RAISE EXCEPTION 'Non-admin read customer data';
  END IF;
  UPDATE public.requests SET status='completed';
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed <> 0 THEN RAISE EXCEPTION 'Non-admin updated requests'; END IF;
  DELETE FROM storage.objects WHERE bucket_id='request-photos';
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed <> 0 THEN RAISE EXCEPTION 'Non-admin deleted photos'; END IF;
END $$;

-- Owner 2: cannot see or modify owner 1; can create own.
SELECT set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000002',false);
DO $$
DECLARE changed integer;
BEGIN
  IF (SELECT count(id) FROM public.partners) <> 0 THEN RAISE EXCEPTION 'Cross-owner read'; END IF;
  UPDATE public.partners SET name='Other edit' WHERE user_id='a0000000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed <> 0 THEN RAISE EXCEPTION 'Cross-owner update'; END IF;
  INSERT INTO public.partners(user_id,name,phone,cities,categories)
    VALUES (auth.uid(),'Owner Two','+77000000012',ARRAY['Астана'],ARRAY['wardrobe']);
END $$;

-- Admin: can see profiles and moderate the revision actually reviewed.
SELECT set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000003',false);
DO $$
DECLARE reviewed timestamptz;
BEGIN
  IF NOT public.is_admin(auth.uid()) OR (SELECT count(id) FROM public.partners) <> 2
     OR (SELECT count(id) FROM public.requests) = 0
     OR (SELECT count(id) FROM storage.objects) = 0
  THEN RAISE EXCEPTION 'Admin lost expected access'; END IF;
  UPDATE public.partners SET status='approved' WHERE user_id='a0000000-0000-4000-8000-000000000001'
    RETURNING updated_at INTO reviewed;
  IF (SELECT status FROM public.partners WHERE user_id='a0000000-0000-4000-8000-000000000001') <> 'approved'
  THEN RAISE EXCEPTION 'Admin approval failed'; END IF;
  PERFORM set_config('mebeltap.test.reviewed',reviewed::text,false);
END $$;

-- Owner edits approval back to pending. Admin's stale revision must match zero rows.
SELECT set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000001',false);
DO $$
BEGIN
  UPDATE public.partners SET name='Owner One Updated' WHERE user_id=auth.uid();
  IF (SELECT status FROM public.partners WHERE user_id=auth.uid()) <> 'pending'
  THEN RAISE EXCEPTION 'Owner edit did not return to moderation'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000003',false);
DO $$
DECLARE changed integer;
BEGIN
  UPDATE public.partners SET status='approved'
    WHERE user_id='a0000000-0000-4000-8000-000000000001'
      AND updated_at=current_setting('mebeltap.test.reviewed')::timestamptz;
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed<>0 THEN RAISE EXCEPTION 'Stale approval succeeded'; END IF;
END $$;
RESET ROLE;

-- Server may write internal notes; browser roles cannot access them.
SELECT set_config('request.jwt.claim.sub','',false);
SET ROLE service_role;
UPDATE public.partners SET admin_note='Private test note' WHERE user_id='a0000000-0000-4000-8000-000000000001';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.partners WHERE admin_note='Private test note')
  THEN RAISE EXCEPTION 'Trusted moderation bookkeeping blocked'; END IF;
END $$;
RESET ROLE;

-- This isolated fixture contains only valid partner rows.
ALTER TABLE public.partners VALIDATE CONSTRAINT partners_cities_catalog;
ALTER TABLE public.partners VALIDATE CONSTRAINT partners_categories_catalog;
ALTER TABLE public.partners VALIDATE CONSTRAINT partners_trimmed_name;
