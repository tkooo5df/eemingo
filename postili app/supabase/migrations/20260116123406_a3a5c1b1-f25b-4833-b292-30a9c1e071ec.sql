-- Automatically add the creator as OWNER when a workspace is created.
-- This prevents RLS failures on INSERT ... RETURNING (used by the client) because the new workspace
-- becomes visible immediately via the existing "Members can view their workspaces" policy.

CREATE OR REPLACE FUNCTION public.handle_new_workspace_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only run in authenticated user context
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Ensure the creator becomes the OWNER member of the workspace
  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  SELECT NEW.id, auth.uid(), 'OWNER'::public.app_role
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = NEW.id
      AND wm.user_id = auth.uid()
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS create_workspace_owner_member ON public.workspaces;

CREATE TRIGGER create_workspace_owner_member
BEFORE INSERT ON public.workspaces
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_workspace_member();