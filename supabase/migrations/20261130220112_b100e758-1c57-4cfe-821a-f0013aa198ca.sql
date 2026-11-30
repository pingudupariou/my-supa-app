ALTER TABLE public.price_import_sessions ADD COLUMN IF NOT EXISTS tiers text[] DEFAULT ARRAY['DISTRI_1','DISTRI_2','SHOP']::text[];
DO $$ DECLARE d text; BEGIN
SELECT pg_get_functiondef('public.price_import_commit(uuid)'::regprocedure) INTO d;
d:=replace(d,'FOREACH tier_name IN ARRAY ARRAY[''DISTRI_1'',''DISTRI_2'',''SHOP''] LOOP','IF cardinality(s.tiers) NOT BETWEEN 1 AND 3 OR NOT s.tiers <@ ARRAY[''DISTRI_1'',''DISTRI_2'',''SHOP'']::text[] THEN RAISE EXCEPTION ''Grilles invalides''; END IF; FOREACH tier_name IN ARRAY s.tiers LOOP');
d:=replace(d,'''items'',n*3','''items'',n*cardinality(s.tiers)');
d:=replace(d,'l.tier IN (''DISTRI_1'',''DISTRI_2'',''SHOP'')','l.tier=ANY(s.tiers)');
EXECUTE d;
END $$;