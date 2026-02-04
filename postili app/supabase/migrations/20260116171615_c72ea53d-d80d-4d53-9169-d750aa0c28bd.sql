-- Fix social accounts visibility for members while keeping credentials private

-- The existing policy blocks SELECT for authenticated users due to a request.path check,
-- which also causes the "safe" view (used by the frontend) to always return empty.
DROP POLICY IF EXISTS "Authenticated users view via safe view only" ON public.social_accounts;

-- Recreate the safe view to enforce membership-based access and exclude credentials.
-- NOTE: security_invoker=off (default) makes the view run with the view owner's privileges,
-- allowing it to read the underlying table while still filtering rows using auth.uid().
CREATE OR REPLACE VIEW public.social_accounts_safe
WITH (security_invoker=off) AS
SELECT
  sa.id,
  sa.workspace_id,
  sa.platform,
  sa.display_name,
  sa.auth_type,
  sa.status,
  sa.metadata,
  sa.created_at,
  sa.updated_at
FROM public.social_accounts sa
WHERE public.is_member_of_workspace(sa.workspace_id);

-- Ensure authenticated users can read the safe view.
GRANT SELECT ON public.social_accounts_safe TO authenticated;