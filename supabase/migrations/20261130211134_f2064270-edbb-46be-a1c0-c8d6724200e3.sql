ALTER TABLE public.product_catalog ADD COLUMN IF NOT EXISTS erplain_active boolean;
ALTER TABLE public.price_list_items ADD COLUMN IF NOT EXISTS match_status text NOT NULL DEFAULT 'exact', ADD COLUMN IF NOT EXISTS suggestion text;
CREATE OR REPLACE FUNCTION public.price_item_match_validate() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.match_status NOT IN ('exact','normalized','non créé dans Erplain','anomalie') THEN RAISE EXCEPTION 'match_status invalide: %', NEW.match_status; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS price_item_match_validate ON public.price_list_items;
CREATE TRIGGER price_item_match_validate BEFORE INSERT OR UPDATE ON public.price_list_items FOR EACH ROW EXECUTE FUNCTION public.price_item_match_validate();