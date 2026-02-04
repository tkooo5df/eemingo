-- Create a secure view for social_accounts that excludes credentials
CREATE OR REPLACE VIEW public.social_accounts_safe AS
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

-- Update the RLS policy on social_accounts to prevent SELECT of credentials
-- First, drop the existing SELECT policy
DROP POLICY IF EXISTS "Owner/Admin can view social accounts" ON public.social_accounts;

-- Create a new SELECT policy that only allows service role to read full records
-- Authenticated users will use the safe view instead
CREATE POLICY "Only service role can view full social accounts"
ON public.social_accounts
FOR SELECT
TO service_role
USING (true);

-- Create a policy for authenticated users that returns empty (they should use the view)
CREATE POLICY "Authenticated users view via safe view only"
ON public.social_accounts
FOR SELECT
TO authenticated
USING (
  -- Only allow if accessing through a security definer function or edge function
  -- This effectively blocks direct SELECT from client
  is_workspace_owner_or_admin(workspace_id) 
  AND current_setting('request.path', true) IS NULL
);