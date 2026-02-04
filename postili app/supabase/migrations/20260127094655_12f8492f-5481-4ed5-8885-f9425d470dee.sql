-- Create test_accounts table to track test users with limited access
CREATE TABLE public.test_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  allowed_platforms text[] NOT NULL DEFAULT ARRAY['TIKTOK']::text[],
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  expires_at timestamp with time zone
);

-- Enable RLS
ALTER TABLE public.test_accounts ENABLE ROW LEVEL SECURITY;

-- Users can view their own test account status
CREATE POLICY "Users can view own test status"
ON public.test_accounts
FOR SELECT
USING (auth.uid() = user_id);

-- Only service role can manage test accounts
CREATE POLICY "Service role manages test accounts"
ON public.test_accounts
FOR ALL
USING (false)
WITH CHECK (false);