CREATE TABLE public.outlook_order_submissions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  message_key text NOT NULL UNIQUE,
  sender_email text,
  subject text,
  customer_id text NOT NULL,
  customer_name text,
  lines jsonb NOT NULL DEFAULT '[]'::jsonb,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'prepared',
  erplain_order_id text,
  erplain_order_label text,
  error text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.outlook_order_submissions TO authenticated;
GRANT ALL ON public.outlook_order_submissions TO service_role;
ALTER TABLE public.outlook_order_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Outlook orders: own rows or admin" ON public.outlook_order_submissions
  FOR SELECT TO authenticated
  USING (public.is_user_approved(auth.uid()) AND (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin')));
CREATE INDEX outlook_order_submissions_created_by_idx ON public.outlook_order_submissions (created_by, created_at DESC);