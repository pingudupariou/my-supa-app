CREATE OR REPLACE FUNCTION public.sales_quality(_from date, _to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF public.current_user_tab_access('sales-stats') NOT IN ('read','write') THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF _from IS NULL OR _to IS NULL OR _from > _to THEN RAISE EXCEPTION 'invalid period'; END IF;
 WITH d AS (
 SELECT doc.*, public.customer_channel(doc.customer_id) AS channel,
 coalesce(nullif(c.customer_name,''),nullif(doc.customer_name,''),'Client sans nom') AS cname
 FROM public.erplain_sales_documents doc LEFT JOIN public.erplain_sales_customers c ON c.customer_id=doc.customer_id
 WHERE doc.counted AND doc.dated_at BETWEEN _from AND _to
 ), sums AS (
 SELECT d.id, count(li.id) AS line_count, count(li.id) FILTER (WHERE li.amount_ht IS NULL) AS missing_amount,
 coalesce(sum(li.amount_ht) FILTER (WHERE NOT li.is_shipping),0) AS product_ht,
 coalesce(sum(li.amount_ht) FILTER (WHERE li.is_shipping),0) AS shipping_lines_ht
 FROM d LEFT JOIN public.erplain_sales_lines li ON li.document_id=d.id GROUP BY d.id
 ), checked AS (
 SELECT d.*, s.line_count,s.missing_amount,s.product_ht,s.shipping_lines_ht,
 coalesce(d.total_ht,0)-coalesce(d.shipping_ht,0)-s.product_ht AS residual_ht
 FROM d JOIN sums s ON s.id=d.id
 ), lines AS (
 SELECT to_char(d.dated_at,'YYYY-MM') AS month,d.channel,coalesce(d.customer_id,'?') AS customer,d.cname AS customer_label,
 coalesce(nullif(li.variant_id,''),nullif(li.sku,''),nullif(li.label,''),'?') AS key,
 trim(coalesce(li.sku,'')||' '||coalesce(li.label,'')) AS label, li.amount_ht,li.quantity,
 CASE WHEN m.unit_cost IS NOT NULL AND li.quantity IS NOT NULL THEN li.quantity*m.unit_cost END AS cogs,
 CASE WHEN m.unit_cost IS NOT NULL AND li.quantity IS NOT NULL THEN li.amount_ht END AS cov_ht,
 CASE WHEN m.unit_cost IS NOT NULL AND li.quantity IS NOT NULL AND d.dated_at < m.cost_read_at::date THEN li.amount_ht END AS est_ht
 FROM d JOIN public.erplain_sales_lines li ON li.document_id=d.id
 LEFT JOIN public.costflow_cost_methods m ON m.variant_id=li.variant_id AND m.unit_cost IS NOT NULL AND m.cost_status='ok'
 WHERE NOT li.is_shipping
 ), grouped AS (
 SELECT month,channel,customer,max(customer_label) AS customer_label,key,max(label) AS label,
 round(coalesce(sum(amount_ht),0),2) AS ca_ht,round(coalesce(sum(amount_ht),0),2) AS prod_ht,
 coalesce(sum(quantity),0) AS qty,round(coalesce(sum(cogs),0),2) AS cogs,
 round(coalesce(sum(cov_ht),0),2) AS cov_ht,round(coalesce(sum(est_ht),0),2) AS est_ht,
 count(*) FILTER (WHERE amount_ht IS NULL) AS missing_amount
 FROM lines GROUP BY month,channel,customer,key
 ), channels AS (
 SELECT channel AS key,round(coalesce(sum(total_ht),0),2) AS ca_ht,
 round(coalesce(sum(shipping_ht),0),2) AS shipping_ht,round(sum(product_ht),2) AS product_ht,
 round(sum(residual_ht),2) AS residual_ht,round(sum(abs(residual_ht)),2) AS absolute_residual_ht,
 count(*) AS docs, count(*) FILTER (WHERE line_count=0) AS no_lines,
 count(*) FILTER (WHERE total_ht IS NULL) AS missing_total,
 count(*) FILTER (WHERE customer_id IS NULL) AS no_customer,sum(missing_amount) AS missing_amount
 FROM checked GROUP BY channel
 )
 SELECT jsonb_build_object(
 'channels',(SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY key),'[]') FROM channels c),
 'lines',(SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY month,channel,customer,key),'[]') FROM grouped g),
 'documents',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'label',coalesce(label,id),'date',dated_at,'customer',customer_id,'customer_label',cname,'channel',channel,'ca_ht',total_ht,'shipping_ht',shipping_ht,'product_ht',product_ht,'residual_ht',round(residual_ht,2),'no_lines',line_count=0,'missing_total',total_ht IS NULL,'missing_amount',missing_amount) ORDER BY abs(residual_ht) DESC),'[]') FROM checked WHERE abs(residual_ht)>0.01 OR line_count=0 OR total_ht IS NULL OR missing_amount>0 OR customer_id IS NULL),
 'undated_documents',(SELECT count(*) FROM public.erplain_sales_documents WHERE counted AND dated_at IS NULL),
 'from',_from,'to',_to,'read_at',now()
 ) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.sales_quality(date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sales_quality(date,date) TO authenticated,service_role;