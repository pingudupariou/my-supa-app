ALTER POLICY import_owned ON public.price_import_sessions USING(user_id=(SELECT auth.uid()) AND public.current_user_tab_access('sales-stats')='write') WITH CHECK(user_id=(SELECT auth.uid()) AND public.current_user_tab_access('sales-stats')='write');
ALTER POLICY staging_owned ON public.price_import_staging USING(EXISTS(SELECT 1 FROM public.price_import_sessions s WHERE s.id=session_id AND s.user_id=(SELECT auth.uid()) AND s.status='prepared')) WITH CHECK(EXISTS(SELECT 1 FROM public.price_import_sessions s WHERE s.id=session_id AND s.user_id=(SELECT auth.uid()) AND s.status='prepared'));
CREATE OR REPLACE FUNCTION public.price_sku_key(_sku text) RETURNS text LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public AS $$ DECLARE k text:=upper(trim(_sku));r record; BEGIN FOR r IN SELECT pattern,value FROM public.product_category_rules WHERE kind='replace' AND enabled ORDER BY priority,id LOOP k:=replace(k,upper(r.pattern),upper(coalesce(r.value,''))); END LOOP; RETURN k; END $$;
REVOKE ALL ON FUNCTION public.price_sku_key(text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.price_sku_key(text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.reattach_price_catalog() RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE n integer:=0; BEGIN
IF current_user<>'service_role' AND coalesce(public.current_user_tab_access('sales-stats'),'hidden')<>'write' THEN RAISE EXCEPTION 'forbidden'; END IF;
-- Sales-derived products use verified variant IDs, never line labels as IDs.
INSERT INTO public.product_catalog(variant_id,sku,label,source)
SELECT DISTINCT ON(li.variant_id) li.variant_id,li.sku,li.label,'rule' FROM public.erplain_sales_lines li WHERE li.variant_id ~ '^[0-9]+$' AND li.sku IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.product_catalog c WHERE c.variant_id=li.variant_id) ORDER BY li.variant_id,li.id ON CONFLICT(variant_id) DO NOTHING;
WITH matched AS (
SELECT i.id,coalesce(e.variant_id,z.variant_id) variant_id,CASE WHEN e.variant_id IS NOT NULL THEN 'exact' ELSE 'normalized' END match_status
FROM public.price_list_items i
LEFT JOIN LATERAL (SELECT CASE WHEN count(DISTINCT c.variant_id)=1 THEN min(c.variant_id) END variant_id FROM public.product_catalog c WHERE c.variant_id ~ '^[0-9]+$' AND upper(trim(c.sku))=upper(trim(coalesce(nullif(i.sku_erplain,''),i.sku)))) e ON true
LEFT JOIN LATERAL (SELECT CASE WHEN count(DISTINCT c.variant_id)=1 THEN min(c.variant_id) END variant_id FROM public.product_catalog c WHERE c.variant_id ~ '^[0-9]+$' AND public.price_sku_key(c.sku)=public.price_sku_key(i.sku) AND nullif(i.sku_erplain,'') IS NULL) z ON e.variant_id IS NULL
WHERE i.variant_id IS NULL
)
UPDATE public.price_list_items i SET variant_id=m.variant_id,match_status=m.match_status,suggestion=NULL,updated_at=now() FROM matched m WHERE i.id=m.id AND m.variant_id IS NOT NULL;
GET DIAGNOSTICS n=ROW_COUNT;
UPDATE public.planned_catalog_products p SET variant_id=x.variant_id FROM (SELECT upper(sku) sku,CASE WHEN count(DISTINCT variant_id)=1 THEN min(variant_id) END variant_id FROM public.price_list_items WHERE variant_id IS NOT NULL GROUP BY upper(sku)) x WHERE p.sku=x.sku AND p.variant_id IS NULL AND x.variant_id IS NOT NULL;
UPDATE public.product_catalog c SET label=p.label,category=p.family,model_code=p.model_code,color=p.color,source='manual',status=CASE WHEN p.status_2027='arrêté' THEN 'arrêté' ELSE c.status END FROM public.planned_catalog_products p WHERE p.variant_id=c.variant_id AND p.source='manual' AND c.source<>'manual';
UPDATE public.product_catalog c SET status='arrêté',status_2027='arrêté' WHERE c.source<>'manual' AND EXISTS(SELECT 1 FROM public.price_list_items i WHERE i.variant_id=c.variant_id AND i.discontinued) AND c.status IS DISTINCT FROM 'arrêté';
UPDATE public.product_catalog c SET category=m.official_category,subcategory=coalesce(c.subcategory,c.category) FROM public.category_mapping m WHERE c.category=m.original_name AND c.source<>'manual' AND (c.category IS DISTINCT FROM m.official_category OR c.subcategory IS NULL);
RETURN n; END $$;
REVOKE ALL ON FUNCTION public.reattach_price_catalog() FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.reattach_price_catalog() TO authenticated,service_role;