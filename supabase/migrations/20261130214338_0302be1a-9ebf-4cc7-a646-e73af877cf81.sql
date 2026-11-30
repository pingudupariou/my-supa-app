ALTER TABLE public.erplain_sales_documents ADD COLUMN IF NOT EXISTS exchange_rate numeric;
ALTER TABLE public.erplain_sales_documents ADD COLUMN IF NOT EXISTS original_invoice_ids text[];
ALTER TABLE public.erplain_sales_documents ADD COLUMN IF NOT EXISTS currency_read_at timestamptz;
CREATE OR REPLACE FUNCTION public.sales_eur_factor(_currency text, _rate numeric)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT CASE WHEN upper(trim(_currency))='EUR' THEN 1::numeric
 WHEN nullif(trim(_currency),'') IS NOT NULL AND _rate>0 THEN 1/_rate ELSE NULL END
$$;
REVOKE ALL ON FUNCTION public.sales_eur_factor(text,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sales_eur_factor(text,numeric) TO authenticated,service_role;
CREATE OR REPLACE VIEW public.sales_documents_eur WITH (security_invoker=true) AS
SELECT d.id,d.doc_type,d.erplain_id,d.label,d.status,d.dated_at,d.customer_id,d.customer_name,d.order_id,d.source,
 d.is_shopify,d.shopify_reason,d.shipping_country,d.billing_country,d.currency,
 round(d.total_ht*f.factor,2) total_ht,round(d.total_ttc*f.factor,2) total_ttc,round(d.total_tax*f.factor,2) total_tax,
 round(d.shipping_ht*f.factor,2) shipping_ht,d.lines_raw,
 d.counted AND f.factor IS NOT NULL AS counted,
 CASE WHEN d.counted AND f.factor IS NULL THEN 'Devise ou taux de facture absent' ELSE d.excluded_reason END excluded_reason,
 d.run_id,d.synced_at,d.order_label,d.exchange_rate,d.original_invoice_ids,d.currency_read_at,
 d.total_ht original_total_ht,d.shipping_ht original_shipping_ht,f.factor eur_factor,
 CASE WHEN d.currency_read_at IS NULL THEN 'lecture requise'
 WHEN f.factor IS NULL THEN 'taux ou devise absent' ELSE 'vérifié' END currency_status
FROM public.erplain_sales_documents d
CROSS JOIN LATERAL (SELECT CASE WHEN d.currency_read_at IS NULL AND d.currency IS NULL THEN 1::numeric
 ELSE public.sales_eur_factor(d.currency,d.exchange_rate) END factor) f;
GRANT SELECT ON public.sales_documents_eur TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.sales_cancellation_pairs(_documents jsonb)
RETURNS TABLE(invoice_id text,credit_id text,method text)
LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE candidate record; used_invoices text[]:=ARRAY[]::text[]; used_credits text[]:=ARRAY[]::text[];
BEGIN
 FOR candidate IN
 WITH docs AS (SELECT * FROM jsonb_to_recordset(_documents) AS x(id text,doc_type text,status text,counted boolean,
 customer_id text,dated_at date,total_ht numeric,currency text,original_invoice_ids text[]))
 SELECT i.id iid,c.id cid, CASE WHEN i.id=ANY(c.original_invoice_ids) THEN 'lien Erplain' ELSE 'client/montant/date' END how,
 CASE WHEN i.id=ANY(c.original_invoice_ids) THEN 0 ELSE 1 END priority,
 abs(i.dated_at-c.dated_at) days,abs(i.total_ht+c.total_ht) difference
 FROM docs c JOIN docs i ON i.customer_id=c.customer_id
 WHERE c.doc_type='credit_note' AND c.counted AND i.doc_type='invoice'
 AND i.status ~* 'cancel|annul|void' AND i.total_ht>0 AND c.total_ht<0
 AND upper(coalesce(i.currency,''))=upper(coalesce(c.currency,''))
 AND abs(i.total_ht+c.total_ht)<=0.02
 AND (i.id=ANY(c.original_invoice_ids) OR
   (coalesce(cardinality(c.original_invoice_ids),0)=0 AND abs(i.dated_at-c.dated_at)<60))
 ORDER BY priority,difference,days NULLS LAST,i.id,c.id
 LOOP
  IF NOT candidate.iid=ANY(used_invoices) AND NOT candidate.cid=ANY(used_credits) THEN
   used_invoices:=array_append(used_invoices,candidate.iid); used_credits:=array_append(used_credits,candidate.cid);
   invoice_id:=candidate.iid;credit_id:=candidate.cid;method:=candidate.how; RETURN NEXT;
  END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.sales_cancellation_pairs(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sales_cancellation_pairs(jsonb) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.sales_cancellation_pairs()
RETURNS TABLE(invoice_id text,credit_id text,method text)
LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT * FROM public.sales_cancellation_pairs((SELECT coalesce(jsonb_agg(jsonb_build_object(
 'id',id,'doc_type',doc_type,'status',status,'counted',counted,'customer_id',customer_id,'dated_at',dated_at,
 'total_ht',total_ht,'currency',currency,'original_invoice_ids',original_invoice_ids)),'[]'::jsonb)
 FROM public.sales_documents_eur WHERE (doc_type='invoice' AND status ~* 'cancel|annul|void') OR (doc_type='credit_note' AND counted)))
$$;
REVOKE ALL ON FUNCTION public.sales_cancellation_pairs() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sales_cancellation_pairs() TO authenticated,service_role;
CREATE OR REPLACE VIEW public.sales_documents_accounting WITH (security_invoker=true) AS
WITH pairs AS MATERIALIZED (SELECT * FROM public.sales_cancellation_pairs()),
 neutralized AS (SELECT invoice_id id,credit_id counterpart,method FROM pairs UNION ALL SELECT credit_id,invoice_id,method FROM pairs)
SELECT d.id,d.doc_type,d.erplain_id,d.label,d.status,d.dated_at,d.customer_id,d.customer_name,d.order_id,d.source,
 d.is_shopify,d.shopify_reason,d.shipping_country,d.billing_country,d.currency,d.total_ht,d.total_ttc,d.total_tax,d.shipping_ht,d.lines_raw,
 d.counted AND n.id IS NULL AS counted,
 CASE WHEN n.id IS NOT NULL THEN 'Annulation neutralisée' ELSE d.excluded_reason END excluded_reason,
 d.run_id,d.synced_at,d.order_label,d.exchange_rate,d.original_invoice_ids,d.currency_read_at,d.original_total_ht,
 d.original_shipping_ht,d.eur_factor,d.currency_status,n.counterpart cancellation_counterpart,n.method cancellation_method
FROM public.sales_documents_eur d LEFT JOIN neutralized n ON n.id=d.id;
GRANT SELECT ON public.sales_documents_accounting TO authenticated,service_role;
CREATE OR REPLACE VIEW public.sales_lines_accounting WITH (security_invoker=true) AS
SELECT li.id,li.document_id,li.variant_id,li.sku,li.label,li.line_type,li.is_shipping,li.quantity,li.raw_total,
 round(li.amount_ht*d.eur_factor,2) amount_ht
FROM public.erplain_sales_lines li JOIN public.sales_documents_eur d ON d.id=li.document_id;
GRANT SELECT ON public.sales_lines_accounting TO authenticated,service_role;
DO $$ DECLARE f record; definition text; BEGIN
 FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN ('sales_stats','sales_customer_product','sales_quality','sales_raf_report',
 'sales_breakdown','sales_b2b_clients','sales_unreferenced_lines','b2c_ad_margin') LOOP
 definition:=pg_get_functiondef(f.oid);
 definition:=replace(definition,'erplain_sales_documents','sales_documents_accounting');
 definition:=replace(definition,'erplain_sales_lines','sales_lines_accounting');
 EXECUTE definition;
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.sales_accounting_audit(_from date,_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF coalesce(public.current_user_tab_access('sales-stats'),'hidden') NOT IN ('read','write') THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF _from IS NULL OR _to IS NULL OR _from>_to THEN RAISE EXCEPTION 'invalid period'; END IF;
 WITH d AS MATERIALIZED (SELECT * FROM public.sales_documents_accounting),
 pairs AS (SELECT c.id credit_id,c.label credit,c.dated_at credit_date,i.id invoice_id,i.label invoice,i.dated_at invoice_date,
 c.customer_name customer,abs(c.total_ht) amount_ht,c.cancellation_method method
 FROM d c JOIN d i ON i.id=c.cancellation_counterpart WHERE c.doc_type='credit_note' AND c.dated_at BETWEEN _from AND _to),
 months AS (SELECT to_char(m,'YYYY-MM') AS month FROM generate_series(date_trunc('month',_from::timestamp),date_trunc('month',_to::timestamp),'1 month') m),
 monthly AS (SELECT m.month,
 round(coalesce((SELECT sum(s.total_ht) FROM public.erplain_sales_documents s WHERE s.counted AND s.dated_at BETWEEN _from AND _to AND to_char(s.dated_at,'YYYY-MM')=m.month),0),2) before_ht,
 round(coalesce((SELECT sum(a.total_ht) FROM d a WHERE a.counted AND a.dated_at BETWEEN _from AND _to AND to_char(a.dated_at,'YYYY-MM')=m.month),0),2) ca_ht,
 round(coalesce((SELECT sum(p.amount_ht) FROM pairs p WHERE to_char(p.credit_date,'YYYY-MM')=m.month),0),2) neutralized_ht
 FROM months m)
 SELECT jsonb_build_object(
 'neutralized_count',(SELECT count(*) FROM pairs),'neutralized_ht',(SELECT coalesce(sum(amount_ht),0) FROM pairs),
 'pairs',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY credit_date,credit_id),'[]') FROM pairs p),
 'currencies',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label,'date',dated_at,'customer',customer_name,
 'currency',currency,'original_ht',original_total_ht,'exchange_rate',exchange_rate,'converted_ht',total_ht,
 'status',currency_status,'counted',counted) ORDER BY dated_at,id),'[]') FROM d WHERE dated_at BETWEEN _from AND _to AND currency IS NOT NULL AND upper(currency)<>'EUR'),
 'currency_pending',(SELECT count(*) FROM d WHERE dated_at BETWEEN _from AND _to AND currency_status<>'vérifié'),
 'monthly',(SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY month),'[]') FROM monthly m),
 'ca_ht',(SELECT coalesce(sum(ca_ht),0) FROM monthly),
 'from',_from,'to',_to,
 'last_read_at',(SELECT max(synced_at) FROM d WHERE dated_at BETWEEN _from AND _to)
 ) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.sales_accounting_audit(date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sales_accounting_audit(date,date) TO authenticated,service_role;
DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.sales_quality(date,date)'::regprocedure) INTO definition;
 definition:=replace(definition,'RETURN result;','RETURN result || jsonb_build_object(''accounting'',public.sales_accounting_audit(_from,_to));');
 EXECUTE definition;
END $$;