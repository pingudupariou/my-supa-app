CREATE OR REPLACE FUNCTION public.normalize_product_plan_categories(_data jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public AS $$
DECLARE result jsonb := _data; field text; rows_json jsonb;
BEGIN
  FOREACH field IN ARRAY ARRAY['productCategories','products'] LOOP
    IF jsonb_typeof(_data->field) = 'array' THEN
      SELECT coalesce(jsonb_agg(CASE WHEN m.official_category IS NOT NULL AND m.official_category <> r.item->>'name'
        THEN r.item || jsonb_build_object('name', m.official_category, 'subcategory', coalesce(nullif(r.item->>'subcategory',''), r.item->>'name'))
        ELSE r.item END ORDER BY r.ord), '[]'::jsonb) INTO rows_json
      FROM jsonb_array_elements(_data->field) WITH ORDINALITY r(item,ord)
      LEFT JOIN LATERAL (SELECT official_category FROM public.category_mapping
        WHERE upper(trim(original_name))=upper(trim(r.item->>'name'))
        AND (field='productCategories' OR (jsonb_typeof(r.item->'erplainMembers')='array' AND r.item->'erplainMembers' <> '[]'::jsonb))
        ORDER BY original_name LIMIT 1) m ON true;
      result := jsonb_set(result, ARRAY[field], rows_json);
    END IF;
  END LOOP;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.normalize_product_plan_categories(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.normalize_product_plan_categories(jsonb) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.harmonize_product_categories_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE official text;
BEGIN
  IF TG_TABLE_NAME='product_catalog' THEN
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
REVOKE ALL ON FUNCTION public.harmonize_product_categories_trigger() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.harmonize_product_categories_trigger() TO authenticated,service_role;
CREATE TRIGGER harmonize_product_categories BEFORE INSERT OR UPDATE OF category,subcategory ON public.product_catalog FOR EACH ROW EXECUTE FUNCTION public.harmonize_product_categories_trigger();
CREATE TRIGGER harmonize_product_plan BEFORE INSERT OR UPDATE OF data ON public.tab_saves FOR EACH ROW EXECUTE FUNCTION public.harmonize_product_categories_trigger();
CREATE TRIGGER harmonize_product_plan BEFORE INSERT OR UPDATE OF state_data ON public.financial_scenarios FOR EACH ROW EXECUTE FUNCTION public.harmonize_product_categories_trigger();
CREATE TRIGGER harmonize_product_plan BEFORE INSERT OR UPDATE OF state_data ON public.snapshots FOR EACH ROW EXECUTE FUNCTION public.harmonize_product_categories_trigger();