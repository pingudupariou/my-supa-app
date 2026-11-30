ALTER TABLE public.product_catalog ADD COLUMN IF NOT EXISTS ean text, ADD COLUMN IF NOT EXISTS ean_read_at timestamptz;
CREATE INDEX IF NOT EXISTS product_catalog_ean_idx ON public.product_catalog(ean) WHERE ean IS NOT NULL;
DO $migration$
DECLARE d text;
BEGIN
SELECT pg_get_functiondef('public.reattach_price_catalog()'::regprocedure) INTO d;
IF position('coalesce(e.variant_id,z.variant_id)' in d)=0 THEN RAISE EXCEPTION 'Définition de rattachement inattendue'; END IF;
d:=replace(d,'coalesce(e.variant_id,z.variant_id) variant_id','coalesce(a.variant_id,e.variant_id,z.variant_id) variant_id');
d:=replace(d,'CASE WHEN e.variant_id IS NOT NULL THEN ''exact'' ELSE ''normalized'' END match_status','CASE WHEN a.variant_id IS NOT NULL OR e.variant_id IS NOT NULL THEN ''exact'' ELSE ''normalized'' END match_status');
d:=replace(d,'FROM public.price_list_items i
LEFT JOIN LATERAL','FROM public.price_list_items i
LEFT JOIN LATERAL (SELECT count(DISTINCT c.variant_id) matches, CASE WHEN count(DISTINCT c.variant_id)=1 THEN min(c.variant_id) END variant_id FROM public.product_catalog c WHERE c.variant_id ~ ''^[0-9]+$'' AND nullif(regexp_replace(i.ean,''[[:space:]]'','''',''g''),'''') IS NOT NULL AND regexp_replace(c.ean,''[[:space:]]'','''',''g'')=regexp_replace(i.ean,''[[:space:]]'','''',''g'')) a ON true
LEFT JOIN LATERAL');
d:=replace(d,'WHERE i.variant_id IS NULL','WHERE i.variant_id IS NULL AND coalesce(a.matches,0)<=1');
EXECUTE d;
SELECT pg_get_functiondef('public.price_import_commit(uuid)'::regprocedure) INTO d;
IF position('IF tier_name=''DISTRI_1'' AND p->>''match_status''' in d)=0 THEN RAISE EXCEPTION 'Définition d’import inattendue'; END IF;
d:=replace(d,'IF tier_name=''DISTRI_1'' AND p->>''match_status''','IF tier_name=s.tiers[1] AND p->>''match_status''');
d:=replace(d,'CASE WHEN p->>''ppc_ttc'' IS NOT NULL THEN (p->>''ppc_ttc'')::numeric/1.2 END','coalesce((p->>''ppc_ht'')::numeric,CASE WHEN p->>''ppc_ttc'' IS NOT NULL THEN (p->>''ppc_ttc'')::numeric/1.2 END)');
EXECUTE d;
END $migration$;