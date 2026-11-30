CREATE TABLE public.product_category_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  pattern text NOT NULL,
  value text,
  priority integer NOT NULL DEFAULT 100,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_category_rules TO authenticated;
GRANT ALL ON public.product_category_rules TO service_role;
ALTER TABLE public.product_category_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY pcr_read ON public.product_category_rules FOR SELECT TO authenticated USING (public.current_user_tab_access('sales-stats') = ANY (ARRAY['read','write']));
CREATE POLICY pcr_insert ON public.product_category_rules FOR INSERT TO authenticated WITH CHECK (public.current_user_tab_access('sales-stats') = 'write');
CREATE POLICY pcr_update ON public.product_category_rules FOR UPDATE TO authenticated USING (public.current_user_tab_access('sales-stats') = 'write') WITH CHECK (public.current_user_tab_access('sales-stats') = 'write');
CREATE POLICY pcr_delete ON public.product_category_rules FOR DELETE TO authenticated USING (public.current_user_tab_access('sales-stats') = 'write');
CREATE TRIGGER pcr_updated BEFORE UPDATE ON public.product_category_rules FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
COMMENT ON TABLE public.product_category_rules IS 'Editable rules pre-filling product_catalog: kind=replace (pattern→value in SKU), color (suffix), category (SKU prefix or ^regex → category). Lower priority first.';

INSERT INTO public.product_category_rules (kind, pattern, value, priority) VALUES
 ('replace','_WT-','_WT_',10), ('replace','855__','855_',11),
 ('color','_BLK','BLK',20),('color','_GLD','GLD',21),('color','_GR','GR',22),('color','_S','S',23),('color','_R','R',24),('color','_B','B',25),('color','_P','P',26),('color','_O','O',27),
 ('category','SPARE_CR','Plateaux',30),('category','^NRC20[0-9]{2}','OEM-NRM',31),('category','NRM','OEM-NRM',32),
 ('category','OSPWSH','CCD',40),('category','OSPWSR','CCD',41),('category','CCD','CCD',42),('category','PW_EVO','PW',43),('category','CBB','CBB',44),
 ('category','NRC','NRC',50),('category','CK','NRC',51),('category','CL','NRC',52),('category','CM','NRC',53),('category','CR','Plateaux',54),
 ('category','SPARE','SPARE PART',60),('category','DISPLAY','PLV',61);

CREATE TABLE public.product_catalog (
  variant_id text PRIMARY KEY,
  sku text,
  label text,
  model_code text,
  category text,
  color text,
  status text,
  source text NOT NULL DEFAULT 'rule',
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.product_catalog TO authenticated;
GRANT ALL ON public.product_catalog TO service_role;
ALTER TABLE public.product_catalog ENABLE ROW LEVEL SECURITY;
CREATE POLICY pc_read ON public.product_catalog FOR SELECT TO authenticated USING (public.current_user_tab_access('sales-stats') = ANY (ARRAY['read','write']));
CREATE POLICY pc_insert ON public.product_catalog FOR INSERT TO authenticated WITH CHECK (public.current_user_tab_access('sales-stats') = 'write');
CREATE POLICY pc_update ON public.product_catalog FOR UPDATE TO authenticated USING (public.current_user_tab_access('sales-stats') = 'write') WITH CHECK (public.current_user_tab_access('sales-stats') = 'write');
CREATE TRIGGER pc_updated BEFORE UPDATE ON public.product_catalog FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.product_catalog_validate() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.source NOT IN ('rule','plan','manual') THEN RAISE EXCEPTION 'invalid source %', NEW.source; END IF;
  IF NEW.status IS NOT NULL AND NEW.status NOT IN ('actif_2027','arrêté','OEM','PLV','pièce détachée') THEN RAISE EXCEPTION 'invalid status %', NEW.status; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pc_validate BEFORE INSERT OR UPDATE ON public.product_catalog FOR EACH ROW EXECUTE FUNCTION public.product_catalog_validate();
COMMENT ON TABLE public.product_catalog IS 'One row per Erplain variant (variant_id key): model_code (SKU without color), category, color, status. source: rule (auto, recomputed), plan (from Product plan groups), manual (never overwritten).';