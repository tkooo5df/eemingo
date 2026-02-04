-- Create a trigger to automatically add test accounts
CREATE OR REPLACE FUNCTION public.handle_test_account()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Check if user email is test account email
  IF NEW.email = 'tiktok@test.co' THEN
    INSERT INTO public.test_accounts (user_id, allowed_platforms)
    VALUES (NEW.id, ARRAY['TIKTOK']::text[])
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

-- Create trigger on auth.users
CREATE TRIGGER on_auth_user_created_test_account
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_test_account();