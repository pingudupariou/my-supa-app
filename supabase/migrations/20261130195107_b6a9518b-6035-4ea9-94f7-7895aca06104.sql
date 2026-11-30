CREATE TABLE public.price_lists (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tier text NOT NULL, year integer NOT NULL, file_name text, imported_by uuid,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (tier, year));
CREATE TABLE public.price_list_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 price_list_id uuid NOT NULL REFERENCES public.price_lists(id) ON DELETE CASCADE,
 sku text NOT NULL, variant_id text, sheet text, label text,
 price_ht numeric, ppc_ttc numeric, discontinued boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (price_list_id, sku));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.price_lists, public.price_list_items TO authenticated;
GRANT ALL ON public.price_lists, public.price_list_items TO service_role;
ALTER TABLE public.price_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_list_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY pl_read ON public.price_lists FOR SELECT TO authenticated USING (public.current_user_tab_access('sales-stats') IN ('read','write'));
CREATE POLICY pl_write ON public.price_lists FOR ALL TO authenticated USING (public.current_user_tab_access('sales-stats')='write') WITH CHECK (public.current_user_tab_access('sales-stats')='write');
CREATE POLICY pli_read ON public.price_list_items FOR SELECT TO authenticated USING (public.current_user_tab_access('sales-stats') IN ('read','write'));
CREATE POLICY pli_write ON public.price_list_items FOR ALL TO authenticated USING (public.current_user_tab_access('sales-stats')='write') WITH CHECK (public.current_user_tab_access('sales-stats')='write');
CREATE INDEX price_list_items_variant_idx ON public.price_list_items(variant_id);
CREATE TRIGGER price_lists_updated BEFORE UPDATE ON public.price_lists FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.price_tier_validate() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.price_tier IS NOT NULL AND NEW.price_tier NOT IN ('DISTRI_1','DISTRI_2','SHOP','B2C','OEM') THEN RAISE EXCEPTION 'invalid price_tier'; END IF;
 RETURN NEW; END $$;
ALTER TABLE public.erplain_sales_customers ADD COLUMN price_tier text;
CREATE TRIGGER erplain_sales_customers_price_tier BEFORE INSERT OR UPDATE OF price_tier ON public.erplain_sales_customers FOR EACH ROW EXECUTE FUNCTION public.price_tier_validate();
