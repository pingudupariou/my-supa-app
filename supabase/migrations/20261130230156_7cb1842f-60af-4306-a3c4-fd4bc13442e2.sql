CREATE OR REPLACE FUNCTION public.harmonize_product_categories_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE official text;
BEGIN
  IF TG_TABLE_NAME='product_catalog' THEN
    IF TG_OP='UPDATE' AND NEW.subcategory IS NULL THEN NEW.subcategory:=OLD.subcategory; END IF;
    SELECT official_category INTO official FROM public.category_mapping WHERE upper(trim(original_name))=upper(trim(NEW.category)) ORDER BY original_name LIMIT 1;
    IF official IS NOT NULL AND official IS DISTINCT FROM NEW.category THEN
      NEW.subcategory := coalesce(nullif(NEW.subcategory,''),NEW.category);
      NEW.category := official;
    END IF;
  ELSIF TG_TABLE_NAME='tab_saves' THEN
    IF NEW.tab_key='product-plan' THEN NEW.data := public.normalize_product_plan_categories(NEW.data); END IF;
  ELSE
    NEW.state_data := public.normalize_product_plan_categories(NEW.state_data);
  END IF;
  RETURN NEW;
END $$;