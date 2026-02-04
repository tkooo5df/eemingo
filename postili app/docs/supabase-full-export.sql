-- =============================================================================
-- Postili - Full Supabase Export for Production
-- Generated: 2026-02-02
-- =============================================================================

-- =============================================================================
-- SECTION 1: CUSTOM TYPES (ENUMS)
-- =============================================================================

CREATE TYPE public.platform_type AS ENUM (
  'FACEBOOK', 'INSTAGRAM', 'LINKEDIN', 'TELEGRAM', 
  'TIKTOK', 'TWITTER', 'SNAPCHAT', 'YOUTUBE', 'THREADS'
);

CREATE TYPE public.app_role AS ENUM ('OWNER', 'ADMIN', 'EDITOR', 'VIEWER');

CREATE TYPE public.auth_type AS ENUM ('OAUTH', 'BOT_TOKEN');

CREATE TYPE public.account_status AS ENUM ('CONNECTED', 'EXPIRED', 'ERROR');

CREATE TYPE public.media_type AS ENUM ('IMAGE', 'VIDEO');

CREATE TYPE public.storage_provider AS ENUM ('SUPABASE', 'S3');

CREATE TYPE public.post_status AS ENUM (
  'DRAFT', 'SCHEDULED', 'PUBLISHED', 'PARTIALLY_PUBLISHED', 'FAILED'
);

CREATE TYPE public.target_status AS ENUM ('PENDING', 'QUEUED', 'PUBLISHED', 'FAILED');

CREATE TYPE public.job_status AS ENUM ('QUEUED', 'RUNNING', 'SUCCESS', 'FAILED', 'RETRYING');

CREATE TYPE public.log_level AS ENUM ('INFO', 'WARN', 'ERROR');

-- =============================================================================
-- SECTION 2: TABLES
-- =============================================================================

-- Profiles table (synced with auth.users)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Workspaces table
CREATE TABLE public.workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Workspace members table
CREATE TABLE public.workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'VIEWER',
  invited_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, user_id)
);

-- Social accounts table
CREATE TABLE public.social_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  platform public.platform_type NOT NULL,
  display_name TEXT NOT NULL,
  auth_type public.auth_type NOT NULL,
  credentials_encrypted JSONB NOT NULL DEFAULT '{}',
  status public.account_status NOT NULL DEFAULT 'CONNECTED',
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Media assets table
CREATE TABLE public.media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  type public.media_type NOT NULL,
  storage_provider public.storage_provider NOT NULL DEFAULT 'SUPABASE',
  storage_path TEXT NOT NULL,
  public_url TEXT,
  meta JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Posts table
CREATE TABLE public.posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  title TEXT,
  default_caption TEXT,
  first_comment TEXT,
  link_url TEXT,
  status public.post_status NOT NULL DEFAULT 'DRAFT',
  scheduled_at TIMESTAMPTZ,
  timezone TEXT DEFAULT 'UTC',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Post targets table
CREATE TABLE public.post_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  platform public.platform_type NOT NULL,
  social_account_id UUID NOT NULL REFERENCES public.social_accounts(id) ON DELETE CASCADE,
  caption_override TEXT,
  first_comment_override TEXT,
  settings JSONB DEFAULT '{}',
  status public.target_status NOT NULL DEFAULT 'PENDING',
  platform_post_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Post media table
CREATE TABLE public.post_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  media_asset_id UUID NOT NULL REFERENCES public.media_assets(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL DEFAULT 0
);

-- Publish jobs table
CREATE TABLE public.publish_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_target_id UUID NOT NULL REFERENCES public.post_targets(id) ON DELETE CASCADE,
  run_at TIMESTAMPTZ NOT NULL,
  status public.job_status NOT NULL DEFAULT 'QUEUED',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Publish logs table
CREATE TABLE public.publish_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  publish_job_id UUID NOT NULL REFERENCES public.publish_jobs(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
  level public.log_level NOT NULL DEFAULT 'INFO',
  message TEXT NOT NULL,
  data JSONB DEFAULT '{}'
);

-- OAuth states table
CREATE TABLE public.oauth_states (
  state TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- App settings table
CREATE TABLE public.app_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  value JSONB NOT NULL DEFAULT '{}',
  category TEXT NOT NULL DEFAULT 'general',
  description TEXT,
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Test accounts table
CREATE TABLE public.test_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  allowed_platforms TEXT[] NOT NULL DEFAULT ARRAY['TIKTOK'],
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- SECTION 3: VIEWS
-- =============================================================================

-- Safe view for social accounts (hides credentials)
CREATE VIEW public.social_accounts_safe 
WITH (security_invoker = on) AS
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

-- =============================================================================
-- SECTION 4: HELPER FUNCTIONS
-- =============================================================================

-- Check if user is member of workspace
CREATE OR REPLACE FUNCTION public.is_member_of_workspace(target_workspace_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE workspace_id = target_workspace_id
      AND user_id = auth.uid()
  );
$$;

-- Get user's role in workspace
CREATE OR REPLACE FUNCTION public.get_workspace_role(target_workspace_id UUID)
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.workspace_members
  WHERE workspace_id = target_workspace_id
    AND user_id = auth.uid();
$$;

-- Check if user is owner or admin
CREATE OR REPLACE FUNCTION public.is_workspace_owner_or_admin(target_workspace_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE workspace_id = target_workspace_id
      AND user_id = auth.uid()
      AND role IN ('OWNER', 'ADMIN')
  );
$$;

-- Check if user can edit in workspace
CREATE OR REPLACE FUNCTION public.can_edit_in_workspace(target_workspace_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE workspace_id = target_workspace_id
      AND user_id = auth.uid()
      AND role IN ('OWNER', 'ADMIN', 'EDITOR')
  );
$$;

-- Update updated_at column trigger function
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Handle new user - create profile
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'),
    NEW.raw_user_meta_data ->> 'avatar_url'
  );
  RETURN NEW;
END;
$$;

-- Handle new workspace - add creator as owner
CREATE OR REPLACE FUNCTION public.handle_new_workspace_member()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (NEW.id, auth.uid(), 'OWNER'::public.app_role)
  ON CONFLICT (workspace_id, user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Handle test account creation
CREATE OR REPLACE FUNCTION public.handle_test_account()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email = 'tiktok@test.co' THEN
    INSERT INTO public.test_accounts (user_id, allowed_platforms)
    VALUES (NEW.id, ARRAY['TIKTOK']::text[])
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

-- =============================================================================
-- SECTION 5: TRIGGERS
-- =============================================================================

-- Updated_at triggers
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_workspaces_updated_at
  BEFORE UPDATE ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_social_accounts_updated_at
  BEFORE UPDATE ON public.social_accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_posts_updated_at
  BEFORE UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_post_targets_updated_at
  BEFORE UPDATE ON public.post_targets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_publish_jobs_updated_at
  BEFORE UPDATE ON public.publish_jobs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_app_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-add workspace owner trigger
CREATE TRIGGER on_workspace_created
  AFTER INSERT ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_workspace_member();

-- Auth triggers (run these in Supabase Dashboard > SQL Editor)
-- Note: These must be created on the auth.users table
/*
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TRIGGER on_auth_user_test_account
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_test_account();
*/

-- =============================================================================
-- SECTION 6: ROW LEVEL SECURITY (RLS)
-- =============================================================================

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.publish_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.publish_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oauth_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_accounts ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id);

-- Workspaces policies
CREATE POLICY "Members can view their workspaces"
  ON public.workspaces FOR SELECT
  USING (is_member_of_workspace(id));

CREATE POLICY "Authenticated users can create workspaces"
  ON public.workspaces FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Owner/Admin can update workspaces"
  ON public.workspaces FOR UPDATE
  USING (is_workspace_owner_or_admin(id));

CREATE POLICY "Only owner can delete workspaces"
  ON public.workspaces FOR DELETE
  USING (get_workspace_role(id) = 'OWNER');

-- Workspace members policies
CREATE POLICY "Members can view workspace members"
  ON public.workspace_members FOR SELECT
  USING (is_member_of_workspace(workspace_id));

CREATE POLICY "Owner/Admin can add members"
  ON public.workspace_members FOR INSERT
  WITH CHECK (
    is_workspace_owner_or_admin(workspace_id) 
    OR (user_id = auth.uid() AND role = 'OWNER')
  );

CREATE POLICY "Owner/Admin can update members"
  ON public.workspace_members FOR UPDATE
  USING (is_workspace_owner_or_admin(workspace_id));

CREATE POLICY "Owner/Admin can remove members"
  ON public.workspace_members FOR DELETE
  USING (is_workspace_owner_or_admin(workspace_id));

-- Social accounts policies
CREATE POLICY "Members can view account metadata"
  ON public.social_accounts FOR SELECT
  USING (is_member_of_workspace(workspace_id));

CREATE POLICY "Owner/Admin can add social accounts"
  ON public.social_accounts FOR INSERT
  WITH CHECK (is_workspace_owner_or_admin(workspace_id));

CREATE POLICY "Owner/Admin can update social accounts"
  ON public.social_accounts FOR UPDATE
  USING (is_workspace_owner_or_admin(workspace_id));

CREATE POLICY "Owner/Admin can delete social accounts"
  ON public.social_accounts FOR DELETE
  USING (is_workspace_owner_or_admin(workspace_id));

-- Media assets policies
CREATE POLICY "Members can view media assets"
  ON public.media_assets FOR SELECT
  USING (is_member_of_workspace(workspace_id));

CREATE POLICY "Editors can add media assets"
  ON public.media_assets FOR INSERT
  WITH CHECK (can_edit_in_workspace(workspace_id));

CREATE POLICY "Editors can delete media assets"
  ON public.media_assets FOR DELETE
  USING (can_edit_in_workspace(workspace_id));

-- Posts policies
CREATE POLICY "Members can view posts"
  ON public.posts FOR SELECT
  USING (is_member_of_workspace(workspace_id));

CREATE POLICY "Editors can create posts"
  ON public.posts FOR INSERT
  WITH CHECK (can_edit_in_workspace(workspace_id) AND created_by = auth.uid());

CREATE POLICY "Editors can update posts"
  ON public.posts FOR UPDATE
  USING (can_edit_in_workspace(workspace_id));

CREATE POLICY "Editors can delete posts"
  ON public.posts FOR DELETE
  USING (can_edit_in_workspace(workspace_id));

-- Post targets policies
CREATE POLICY "Members can view post targets"
  ON public.post_targets FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM posts p
      WHERE p.id = post_targets.post_id
        AND is_member_of_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can add post targets"
  ON public.post_targets FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM posts p
      WHERE p.id = post_targets.post_id
        AND can_edit_in_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can update post targets"
  ON public.post_targets FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM posts p
      WHERE p.id = post_targets.post_id
        AND can_edit_in_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can delete post targets"
  ON public.post_targets FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM posts p
      WHERE p.id = post_targets.post_id
        AND can_edit_in_workspace(p.workspace_id)
    )
  );

-- Post media policies
CREATE POLICY "Members can view post media"
  ON public.post_media FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM posts p
      WHERE p.id = post_media.post_id
        AND is_member_of_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can add post media"
  ON public.post_media FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM posts p
      WHERE p.id = post_media.post_id
        AND can_edit_in_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can delete post media"
  ON public.post_media FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM posts p
      WHERE p.id = post_media.post_id
        AND can_edit_in_workspace(p.workspace_id)
    )
  );

-- Publish jobs policies
CREATE POLICY "Members can view publish jobs"
  ON public.publish_jobs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM post_targets pt
      JOIN posts p ON p.id = pt.post_id
      WHERE pt.id = publish_jobs.post_target_id
        AND is_member_of_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can create publish jobs"
  ON public.publish_jobs FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM post_targets pt
      JOIN posts p ON p.id = pt.post_id
      WHERE pt.id = publish_jobs.post_target_id
        AND can_edit_in_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can update publish jobs"
  ON public.publish_jobs FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM post_targets pt
      JOIN posts p ON p.id = pt.post_id
      WHERE pt.id = publish_jobs.post_target_id
        AND can_edit_in_workspace(p.workspace_id)
    )
  );

-- Publish logs policies
CREATE POLICY "Members can view publish logs"
  ON public.publish_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM publish_jobs pj
      JOIN post_targets pt ON pt.id = pj.post_target_id
      JOIN posts p ON p.id = pt.post_id
      WHERE pj.id = publish_logs.publish_job_id
        AND is_member_of_workspace(p.workspace_id)
    )
  );

-- OAuth states policies (service role only)
CREATE POLICY "Service role only for oauth_states"
  ON public.oauth_states FOR ALL
  USING (false)
  WITH CHECK (false);

-- App settings policies
CREATE POLICY "Anyone can read public settings"
  ON public.app_settings FOR SELECT
  USING (is_public = true);

CREATE POLICY "Service role manages all settings"
  ON public.app_settings FOR ALL
  USING (false)
  WITH CHECK (false);

-- Test accounts policies
CREATE POLICY "Users can view own test status"
  ON public.test_accounts FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Service role manages test accounts"
  ON public.test_accounts FOR ALL
  USING (false)
  WITH CHECK (false);

-- =============================================================================
-- SECTION 7: STORAGE BUCKETS
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'media',
  'media',
  true,
  52428800, -- 50MB
  ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm']
) ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "Public read access for media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'media');

CREATE POLICY "Authenticated users can upload to workspace folder"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'media' 
    AND auth.uid() IS NOT NULL
  );

CREATE POLICY "Users can update their uploads"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'media' 
    AND auth.uid() IS NOT NULL
  );

CREATE POLICY "Users can delete their uploads"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'media' 
    AND auth.uid() IS NOT NULL
  );

-- =============================================================================
-- SECTION 8: INDEXES (Performance)
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_workspace_members_user ON public.workspace_members(user_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_workspace ON public.workspace_members(workspace_id);
CREATE INDEX IF NOT EXISTS idx_social_accounts_workspace ON public.social_accounts(workspace_id);
CREATE INDEX IF NOT EXISTS idx_social_accounts_platform ON public.social_accounts(platform);
CREATE INDEX IF NOT EXISTS idx_posts_workspace ON public.posts(workspace_id);
CREATE INDEX IF NOT EXISTS idx_posts_status ON public.posts(status);
CREATE INDEX IF NOT EXISTS idx_posts_scheduled ON public.posts(scheduled_at) WHERE scheduled_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_post_targets_post ON public.post_targets(post_id);
CREATE INDEX IF NOT EXISTS idx_post_targets_account ON public.post_targets(social_account_id);
CREATE INDEX IF NOT EXISTS idx_publish_jobs_status ON public.publish_jobs(status);
CREATE INDEX IF NOT EXISTS idx_publish_jobs_run_at ON public.publish_jobs(run_at) WHERE status = 'QUEUED';
CREATE INDEX IF NOT EXISTS idx_oauth_states_expires ON public.oauth_states(expires_at);

-- =============================================================================
-- SECTION 9: CRON JOBS (pg_cron extension required)
-- =============================================================================

-- Enable pg_cron extension (run as superuser)
-- CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Schedule publish worker to run every minute
-- SELECT cron.schedule('publish-worker', '* * * * *', $$
--   SELECT net.http_post(
--     url := 'https://YOUR_PROJECT_ID.supabase.co/functions/v1/publish-worker',
--     headers := '{"Authorization": "Bearer YOUR_SERVICE_ROLE_KEY"}'::jsonb
--   );
-- $$);

-- Schedule media preparation 30 minutes before publishing
-- SELECT cron.schedule('prepare-media', '*/5 * * * *', $$
--   SELECT net.http_post(
--     url := 'https://YOUR_PROJECT_ID.supabase.co/functions/v1/prepare-scheduled-media',
--     headers := '{"Authorization": "Bearer YOUR_SERVICE_ROLE_KEY"}'::jsonb
--   );
-- $$);

-- =============================================================================
-- END OF EXPORT
-- =============================================================================
