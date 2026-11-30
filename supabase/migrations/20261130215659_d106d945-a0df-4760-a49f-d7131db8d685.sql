ALTER TABLE public.price_list_items ADD COLUMN IF NOT EXISTS sku_erplain text, ADD COLUMN IF NOT EXISTS family text, ADD COLUMN IF NOT EXISTS model_code text, ADD COLUMN IF NOT EXISTS color text, ADD COLUMN IF NOT EXISTS status_2027 text, ADD COLUMN IF NOT EXISTS ppc_ht numeric, ADD COLUMN IF NOT EXISTS ean text, ADD COLUMN IF NOT EXISTS manual_match boolean DEFAULT false, ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
ALTER TABLE public.product_catalog ADD COLUMN IF NOT EXISTS subcategory text, ADD COLUMN IF NOT EXISTS status_2027 text;
CREATE TABLE public.category_mapping (original_name text PRIMARY KEY, official_category text NOT NULL, subcategory text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE ON public.category_mapping TO authenticated; GRANT ALL ON public.category_mapping TO service_role;
ALTER TABLE public.category_mapping ENABLE ROW LEVEL SECURITY;
CREATE POLICY cm_read ON public.category_mapping FOR SELECT TO authenticated USING (public.current_user_tab_access('sales-stats') IN ('read','write'));
CREATE POLICY cm_insert ON public.category_mapping FOR INSERT TO authenticated WITH CHECK (public.current_user_tab_access('sales-stats')='write');
CREATE POLICY cm_update ON public.category_mapping FOR UPDATE TO authenticated USING (public.current_user_tab_access('sales-stats')='write') WITH CHECK (public.current_user_tab_access('sales-stats')='write');
CREATE TRIGGER cm_updated BEFORE UPDATE ON public.category_mapping FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TABLE public.planned_catalog_products (sku text PRIMARY KEY, variant_id text, label text, family text, model_code text, color text, status_2027 text, ean text, prices jsonb, ppc_ttc numeric, ppc_ht numeric, source text NOT NULL DEFAULT 'rule', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE ON public.planned_catalog_products TO authenticated; GRANT ALL ON public.planned_catalog_products TO service_role;
ALTER TABLE public.planned_catalog_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY planned_read ON public.planned_catalog_products FOR SELECT TO authenticated USING (public.current_user_tab_access('sales-stats') IN ('read','write'));
CREATE POLICY planned_insert ON public.planned_catalog_products FOR INSERT TO authenticated WITH CHECK (public.current_user_tab_access('sales-stats')='write');
CREATE POLICY planned_update ON public.planned_catalog_products FOR UPDATE TO authenticated USING (public.current_user_tab_access('sales-stats')='write') WITH CHECK (public.current_user_tab_access('sales-stats')='write');
CREATE TRIGGER planned_updated BEFORE UPDATE ON public.planned_catalog_products FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TABLE public.price_import_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, file_name text NOT NULL, expected_products integer NOT NULL, rules jsonb NOT NULL DEFAULT '[]', mappings jsonb NOT NULL DEFAULT '[]', status text NOT NULL DEFAULT 'prepared', result jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.price_import_sessions TO authenticated; GRANT ALL ON public.price_import_sessions TO service_role;
ALTER TABLE public.price_import_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY import_owned ON public.price_import_sessions FOR ALL TO authenticated USING (user_id=auth.uid() AND public.current_user_tab_access('sales-stats')='write') WITH CHECK (user_id=auth.uid() AND public.current_user_tab_access('sales-stats')='write');
CREATE TRIGGER import_updated BEFORE UPDATE ON public.price_import_sessions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TABLE public.price_import_staging (session_id uuid NOT NULL REFERENCES public.price_import_sessions(id) ON DELETE CASCADE, sku text NOT NULL, product jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(session_id,sku));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.price_import_staging TO authenticated; GRANT ALL ON public.price_import_staging TO service_role;
ALTER TABLE public.price_import_staging ENABLE ROW LEVEL SECURITY;
CREATE POLICY staging_owned ON public.price_import_staging FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.price_import_sessions s WHERE s.id=session_id AND s.user_id=auth.uid() AND s.status='prepared')) WITH CHECK (EXISTS (SELECT 1 FROM public.price_import_sessions s WHERE s.id=session_id AND s.user_id=auth.uid() AND s.status='prepared'));
CREATE TRIGGER staging_updated BEFORE UPDATE ON public.price_import_staging FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.price_import_baseline() RETURNS numeric LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public AS $$ BEGIN
IF coalesce(public.current_user_tab_access('sales-stats'),'hidden') NOT IN ('read','write') THEN RAISE EXCEPTION 'forbidden'; END IF;
RETURN (SELECT round(coalesce(sum(li.amount_ht),0),2) FROM public.sales_lines_accounting li JOIN public.sales_documents_accounting d ON d.id=li.document_id WHERE d.counted AND NOT li.is_shipping AND d.dated_at BETWEEN '2026-01-01' AND '2026-11-30'); END $$;
REVOKE ALL ON FUNCTION public.price_import_baseline() FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.price_import_baseline() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.price_import_commit(_session uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE s public.price_import_sessions; p jsonb; r jsonb; saved jsonb; old jsonb; tier_name text; list_id uuid; before_ca numeric; after_ca numeric; result jsonb; rule_id uuid; n integer;
BEGIN
IF coalesce(public.current_user_tab_access('sales-stats'),'hidden')<>'write' THEN RAISE EXCEPTION 'forbidden'; END IF;
SELECT * INTO s FROM public.price_import_sessions WHERE id=_session AND user_id=auth.uid() FOR UPDATE;
IF s.id IS NULL THEN RAISE EXCEPTION 'Import introuvable'; END IF;
IF s.status='committed' THEN RETURN s.result; END IF;
IF s.status<>'prepared' THEN RAISE EXCEPTION 'Import non préparé'; END IF;
SELECT count(*) INTO n FROM public.price_import_staging WHERE session_id=_session;
IF n<>s.expected_products OR n=0 OR n>20000 THEN RAISE EXCEPTION 'Préparation incomplète : % / %',n,s.expected_products; END IF;
PERFORM pg_advisory_xact_lock(2027,942);
before_ca:=public.price_import_baseline();
SELECT coalesce(jsonb_agg(jsonb_build_object('sku',i.sku,'variant_id',i.variant_id,'match_status',i.match_status)),'[]') INTO saved FROM public.price_list_items i JOIN public.price_lists l ON l.id=i.price_list_id WHERE l.year=2027 AND i.manual_match;
FOREACH tier_name IN ARRAY ARRAY['DISTRI_1','DISTRI_2','SHOP'] LOOP
INSERT INTO public.price_lists(tier,year,file_name,imported_by) VALUES(tier_name,2027,s.file_name,auth.uid()) ON CONFLICT(tier,year) DO UPDATE SET file_name=excluded.file_name,imported_by=excluded.imported_by RETURNING id INTO list_id;
DELETE FROM public.price_list_items WHERE price_list_id=list_id;
FOR p IN SELECT product FROM public.price_import_staging WHERE session_id=_session ORDER BY sku LOOP
IF nullif(p->>'sku','') IS NULL THEN RAISE EXCEPTION 'SKU absent'; END IF;
SELECT x INTO old FROM jsonb_array_elements(saved) x WHERE upper(x->>'sku')=upper(p->>'sku') LIMIT 1;
IF old IS NOT NULL THEN p:=p||jsonb_build_object('variant_id',old->>'variant_id','match_status',old->>'match_status','manual_match',true); END IF;
IF nullif(p->>'variant_id','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.product_catalog WHERE variant_id=p->>'variant_id') THEN RAISE EXCEPTION 'Variante inconnue : %',p->>'variant_id'; END IF;
INSERT INTO public.price_list_items(price_list_id,sku,sku_erplain,variant_id,sheet,label,price_ht,ppc_ttc,ppc_ht,discontinued,match_status,suggestion,family,model_code,color,status_2027,ean,manual_match)
VALUES(list_id,p->>'sku',p->>'sku_erplain',nullif(p->>'variant_id',''),p->>'sheet',p->>'label',(p->'prices'->>tier_name)::numeric,(p->>'ppc_ttc')::numeric,CASE WHEN p->>'ppc_ttc' IS NOT NULL THEN (p->>'ppc_ttc')::numeric/1.2 END,coalesce((p->>'discontinued')::boolean,false),p->>'match_status',p->>'suggestion',p->>'family',p->>'model_code',p->>'color',p->>'status_2027',p->>'ean',coalesce((p->>'manual_match')::boolean,false));
IF tier_name='DISTRI_1' AND p->>'match_status'='non créé dans Erplain' AND nullif(p->>'variant_id','') IS NULL THEN
INSERT INTO public.planned_catalog_products(sku,label,family,model_code,color,status_2027,ean,prices,ppc_ttc,ppc_ht) VALUES(upper(p->>'sku'),p->>'label',p->>'family',p->>'model_code',p->>'color',p->>'status_2027',p->>'ean',p->'prices',(p->>'ppc_ttc')::numeric,CASE WHEN p->>'ppc_ttc' IS NOT NULL THEN (p->>'ppc_ttc')::numeric/1.2 END)
ON CONFLICT(sku) DO UPDATE SET label=CASE WHEN planned_catalog_products.source='manual' THEN planned_catalog_products.label ELSE excluded.label END,family=CASE WHEN planned_catalog_products.source='manual' THEN planned_catalog_products.family ELSE excluded.family END,model_code=CASE WHEN planned_catalog_products.source='manual' THEN planned_catalog_products.model_code ELSE excluded.model_code END,color=CASE WHEN planned_catalog_products.source='manual' THEN planned_catalog_products.color ELSE excluded.color END,status_2027=CASE WHEN planned_catalog_products.source='manual' THEN planned_catalog_products.status_2027 ELSE excluded.status_2027 END,ean=excluded.ean,prices=excluded.prices,ppc_ttc=excluded.ppc_ttc,ppc_ht=excluded.ppc_ht;
END IF;
IF tier_name='DISTRI_1' AND coalesce((p->>'discontinued')::boolean,false) AND nullif(p->>'variant_id','') IS NOT NULL THEN UPDATE public.product_catalog SET status='arrêté',status_2027='arrêté' WHERE variant_id=p->>'variant_id' AND source<>'manual'; END IF;
END LOOP;
END LOOP;
FOR r IN SELECT value FROM jsonb_array_elements(s.rules) LOOP
IF r->>'kind' NOT IN ('replace','color','category','status') THEN RAISE EXCEPTION 'Règle invalide'; END IF;
SELECT id INTO rule_id FROM public.product_category_rules WHERE kind=r->>'kind' AND upper(pattern)=upper(r->>'pattern') ORDER BY priority,id LIMIT 1;
IF rule_id IS NULL THEN INSERT INTO public.product_category_rules(kind,pattern,value,priority,enabled) VALUES(r->>'kind',r->>'pattern',r->>'value',(r->>'priority')::integer,true);
ELSE UPDATE public.product_category_rules SET value=r->>'value',priority=(r->>'priority')::integer,enabled=true WHERE id=rule_id; END IF;
END LOOP;
FOR r IN SELECT value FROM jsonb_array_elements(s.mappings) LOOP
IF r->>'official_category' NOT IN ('CCD','PW','CBB','NRC','Plateaux','PLV','OEM-NRM','SPARE PART') THEN RAISE EXCEPTION 'Catégorie officielle invalide'; END IF;
INSERT INTO public.category_mapping(original_name,official_category,subcategory) VALUES(r->>'original_name',r->>'official_category',r->>'subcategory') ON CONFLICT(original_name) DO UPDATE SET official_category=excluded.official_category,subcategory=excluded.subcategory;
END LOOP;
UPDATE public.product_catalog c SET category=m.official_category,subcategory=coalesce(c.subcategory,c.category) FROM public.category_mapping m WHERE c.category=m.original_name AND c.source<>'manual';
after_ca:=public.price_import_baseline(); IF after_ca IS DISTINCT FROM before_ca THEN RAISE EXCEPTION 'Le CA produits a changé : % / %',before_ca,after_ca; END IF;
result:=jsonb_build_object('products',n,'items',n*3,'grids',(SELECT jsonb_agg(jsonb_build_object('tier',l.tier,'count',(SELECT count(*) FROM public.price_list_items i WHERE i.price_list_id=l.id))) FROM public.price_lists l WHERE l.year=2027 AND l.tier IN ('DISTRI_1','DISTRI_2','SHOP')),'planned',(SELECT count(*) FROM public.planned_catalog_products WHERE variant_id IS NULL),'ca_before',before_ca,'ca_after',after_ca);
UPDATE public.price_import_sessions SET status='committed',result=result WHERE id=_session;
RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.price_import_commit(uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.price_import_commit(uuid) TO authenticated,service_role;