-- Drop the before trigger and create an after trigger instead
DROP TRIGGER IF EXISTS create_workspace_owner_member ON public.workspaces;

-- Recreate the function for AFTER INSERT
CREATE OR REPLACE FUNCTION public.handle_new_workspace_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Add the creator as OWNER
  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (NEW.id, auth.uid(), 'OWNER'::public.app_role)
  ON CONFLICT (workspace_id, user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Create AFTER INSERT trigger
CREATE TRIGGER create_workspace_owner_member
AFTER INSERT ON public.workspaces
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_workspace_member();