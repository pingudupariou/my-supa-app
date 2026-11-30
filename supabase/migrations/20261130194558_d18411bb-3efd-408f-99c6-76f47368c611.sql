INSERT INTO public.product_category_rules (kind, pattern, value, priority, enabled) VALUES
 ('category','PW11T','PW',45,true),('category','PW12T','PW',45,true),('category','PW1417T','PW',45,true),('category','PW14T','PW',46,true),
 ('category','OSPWCA','CCD',39,true),('category','BB_','CBB',47,true),('category','Tool_','SPARE PART',48,true),('category','Miche_','OEM-NRM',49,true),
 ('category','NR20','OEM-NRM',55,true),('category','PR20','OEM-NRM',56,true),('category','6806','OEM-NRM',57,true),('category','Display_Kit','PLV',58,true),
 ('status','PW11T','arrêté',10,true),('status','PW12T','arrêté',10,true),('status','PW14T','arrêté',10,true),('status','PW1417T','arrêté',10,true),
 ('status','BB_','arrêté',10,true),('status','OSPWCA','arrêté',10,true),('status','OSPWSH_RSERIE105','arrêté',10,true),('status','OSPWSH_12V_R_8192','arrêté',10,true),
 ('status','OSPWSH_AERO_12V','arrêté',10,true),('status','OSPWSH_12V_SLX','arrêté',10,true),('status','OSPWSR_AXS','arrêté',10,true),('status','OSPWSR_AERO_AXS','arrêté',10,true),
 ('status','OSPWSH_ETOILE','arrêté',10,true),('status','PW_EVO_S_12TC','arrêté',10,true);

CREATE OR REPLACE FUNCTION public.sales_unreferenced_lines(_from date, _to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 IF public.current_user_tab_access('sales-stats') NOT IN ('read','write') THEN RAISE EXCEPTION 'forbidden'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',li.id,'date',d.dated_at,'document',coalesce(d.label,d.id),'customer',coalesce(nullif(c.customer_name,''),nullif(d.customer_name,''),'Client sans nom'),'label',li.label,'amount_ht',li.amount_ht,'quantity',li.quantity) ORDER BY d.dated_at, d.id),'[]')
  FROM public.erplain_sales_documents d JOIN public.erplain_sales_lines li ON li.document_id=d.id
  LEFT JOIN public.erplain_sales_customers c ON c.customer_id=d.customer_id
  WHERE d.counted AND d.dated_at BETWEEN _from AND _to AND NOT li.is_shipping
   AND coalesce(nullif(li.variant_id,''),nullif(li.sku,'')) IS NULL);
END $$;
REVOKE EXECUTE ON FUNCTION public.sales_unreferenced_lines(date,date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.sales_unreferenced_lines(date,date) TO authenticated;