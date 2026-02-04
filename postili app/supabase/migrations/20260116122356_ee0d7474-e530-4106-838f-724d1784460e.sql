-- Drop and recreate the view with security_invoker=on to fix the security definer warning
DROP VIEW IF EXISTS public.social_accounts_safe;

CREATE VIEW public.social_accounts_safe
WITH (security_invoker=on) AS
SELECT 
  id,
  workspace_id,
  platform,
  display_name,
  auth_type,
  status,
  metadata,
  created_at,
  updated_at
FROM public.social_accounts;

-- Grant access to the view
GRANT SELECT ON public.social_accounts_safe TO authenticated;