-- Fix the overly permissive workspace insert policy
DROP POLICY IF EXISTS "Users can create workspaces" ON public.workspaces;

-- Create a more restrictive policy - authenticated users can create workspaces
CREATE POLICY "Authenticated users can create workspaces"
  ON public.workspaces FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);