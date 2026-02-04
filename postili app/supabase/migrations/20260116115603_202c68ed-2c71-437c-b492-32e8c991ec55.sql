-- Create enum types
CREATE TYPE public.app_role AS ENUM ('OWNER', 'ADMIN', 'EDITOR', 'VIEWER');
CREATE TYPE public.platform_type AS ENUM ('FACEBOOK', 'INSTAGRAM', 'LINKEDIN', 'TELEGRAM', 'TIKTOK');
CREATE TYPE public.auth_type AS ENUM ('OAUTH', 'BOT_TOKEN');
CREATE TYPE public.account_status AS ENUM ('CONNECTED', 'EXPIRED', 'ERROR');
CREATE TYPE public.media_type AS ENUM ('IMAGE', 'VIDEO');
CREATE TYPE public.storage_provider AS ENUM ('SUPABASE', 'S3');
CREATE TYPE public.post_status AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'PARTIALLY_PUBLISHED', 'FAILED');
CREATE TYPE public.target_status AS ENUM ('PENDING', 'QUEUED', 'PUBLISHED', 'FAILED');
CREATE TYPE public.job_status AS ENUM ('QUEUED', 'RUNNING', 'SUCCESS', 'FAILED', 'RETRYING');
CREATE TYPE public.log_level AS ENUM ('INFO', 'WARN', 'ERROR');

-- Workspaces table
CREATE TABLE public.workspaces (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;

-- Workspace members table
CREATE TABLE public.workspace_members (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role public.app_role NOT NULL DEFAULT 'VIEWER',
  invited_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, user_id)
);

CREATE INDEX idx_workspace_members_user ON public.workspace_members(user_id);
CREATE INDEX idx_workspace_members_workspace ON public.workspace_members(workspace_id);

ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;

-- Profiles table for user info
CREATE TABLE public.profiles (
  id UUID NOT NULL PRIMARY KEY,
  email TEXT,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Social accounts table
CREATE TABLE public.social_accounts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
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

CREATE INDEX idx_social_accounts_workspace ON public.social_accounts(workspace_id);

ALTER TABLE public.social_accounts ENABLE ROW LEVEL SECURITY;

-- Media assets table
CREATE TABLE public.media_assets (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  type public.media_type NOT NULL,
  storage_provider public.storage_provider NOT NULL DEFAULT 'SUPABASE',
  storage_path TEXT NOT NULL,
  public_url TEXT,
  meta JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_media_assets_workspace ON public.media_assets(workspace_id);

ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;

-- Posts table
CREATE TABLE public.posts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  created_by UUID NOT NULL,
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

CREATE INDEX idx_posts_workspace ON public.posts(workspace_id);
CREATE INDEX idx_posts_status ON public.posts(status);
CREATE INDEX idx_posts_scheduled ON public.posts(scheduled_at) WHERE scheduled_at IS NOT NULL;

ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

-- Post targets table
CREATE TABLE public.post_targets (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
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

CREATE INDEX idx_post_targets_post ON public.post_targets(post_id);
CREATE INDEX idx_post_targets_account ON public.post_targets(social_account_id);

ALTER TABLE public.post_targets ENABLE ROW LEVEL SECURITY;

-- Post media table
CREATE TABLE public.post_media (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  media_asset_id UUID NOT NULL REFERENCES public.media_assets(id) ON DELETE CASCADE,
  order_index INT NOT NULL DEFAULT 0
);

CREATE INDEX idx_post_media_post ON public.post_media(post_id);

ALTER TABLE public.post_media ENABLE ROW LEVEL SECURITY;

-- Publish jobs table
CREATE TABLE public.publish_jobs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  post_target_id UUID NOT NULL REFERENCES public.post_targets(id) ON DELETE CASCADE,
  run_at TIMESTAMPTZ NOT NULL,
  status public.job_status NOT NULL DEFAULT 'QUEUED',
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_publish_jobs_status ON public.publish_jobs(status);
CREATE INDEX idx_publish_jobs_run_at ON public.publish_jobs(run_at) WHERE status IN ('QUEUED', 'RETRYING');

ALTER TABLE public.publish_jobs ENABLE ROW LEVEL SECURITY;

-- Publish logs table
CREATE TABLE public.publish_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  publish_job_id UUID NOT NULL REFERENCES public.publish_jobs(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
  level public.log_level NOT NULL DEFAULT 'INFO',
  message TEXT NOT NULL,
  data JSONB DEFAULT '{}'
);

CREATE INDEX idx_publish_logs_job ON public.publish_logs(publish_job_id);
CREATE INDEX idx_publish_logs_timestamp ON public.publish_logs(timestamp DESC);

ALTER TABLE public.publish_logs ENABLE ROW LEVEL SECURITY;

-- Helper function: Check if user is member of workspace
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

-- Helper function: Get user's role in workspace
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

-- Helper function: Check if user is owner or admin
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

-- Helper function: Check if user can edit (owner, admin, or editor)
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

-- Trigger function for updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Apply updated_at triggers
CREATE TRIGGER update_workspaces_updated_at
  BEFORE UPDATE ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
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

-- Handle new user profile creation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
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

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- RLS Policies for profiles
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id);

-- RLS Policies for workspaces
CREATE POLICY "Members can view their workspaces"
  ON public.workspaces FOR SELECT
  USING (public.is_member_of_workspace(id));

CREATE POLICY "Users can create workspaces"
  ON public.workspaces FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Owner/Admin can update workspaces"
  ON public.workspaces FOR UPDATE
  USING (public.is_workspace_owner_or_admin(id));

CREATE POLICY "Only owner can delete workspaces"
  ON public.workspaces FOR DELETE
  USING (public.get_workspace_role(id) = 'OWNER');

-- RLS Policies for workspace_members
CREATE POLICY "Members can view workspace members"
  ON public.workspace_members FOR SELECT
  USING (public.is_member_of_workspace(workspace_id));

CREATE POLICY "Owner/Admin can add members"
  ON public.workspace_members FOR INSERT
  WITH CHECK (
    public.is_workspace_owner_or_admin(workspace_id)
    OR (user_id = auth.uid() AND role = 'OWNER')
  );

CREATE POLICY "Owner/Admin can update members"
  ON public.workspace_members FOR UPDATE
  USING (public.is_workspace_owner_or_admin(workspace_id));

CREATE POLICY "Owner/Admin can remove members"
  ON public.workspace_members FOR DELETE
  USING (public.is_workspace_owner_or_admin(workspace_id));

-- RLS Policies for social_accounts
CREATE POLICY "Owner/Admin can view social accounts"
  ON public.social_accounts FOR SELECT
  USING (public.is_workspace_owner_or_admin(workspace_id));

CREATE POLICY "Owner/Admin can add social accounts"
  ON public.social_accounts FOR INSERT
  WITH CHECK (public.is_workspace_owner_or_admin(workspace_id));

CREATE POLICY "Owner/Admin can update social accounts"
  ON public.social_accounts FOR UPDATE
  USING (public.is_workspace_owner_or_admin(workspace_id));

CREATE POLICY "Owner/Admin can delete social accounts"
  ON public.social_accounts FOR DELETE
  USING (public.is_workspace_owner_or_admin(workspace_id));

-- RLS Policies for media_assets
CREATE POLICY "Members can view media assets"
  ON public.media_assets FOR SELECT
  USING (public.is_member_of_workspace(workspace_id));

CREATE POLICY "Editors can add media assets"
  ON public.media_assets FOR INSERT
  WITH CHECK (public.can_edit_in_workspace(workspace_id));

CREATE POLICY "Editors can delete media assets"
  ON public.media_assets FOR DELETE
  USING (public.can_edit_in_workspace(workspace_id));

-- RLS Policies for posts
CREATE POLICY "Members can view posts"
  ON public.posts FOR SELECT
  USING (public.is_member_of_workspace(workspace_id));

CREATE POLICY "Editors can create posts"
  ON public.posts FOR INSERT
  WITH CHECK (public.can_edit_in_workspace(workspace_id) AND created_by = auth.uid());

CREATE POLICY "Editors can update posts"
  ON public.posts FOR UPDATE
  USING (public.can_edit_in_workspace(workspace_id));

CREATE POLICY "Editors can delete posts"
  ON public.posts FOR DELETE
  USING (public.can_edit_in_workspace(workspace_id));

-- RLS Policies for post_targets
CREATE POLICY "Members can view post targets"
  ON public.post_targets FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_id
        AND public.is_member_of_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can add post targets"
  ON public.post_targets FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_id
        AND public.can_edit_in_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can update post targets"
  ON public.post_targets FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_id
        AND public.can_edit_in_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can delete post targets"
  ON public.post_targets FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_id
        AND public.can_edit_in_workspace(p.workspace_id)
    )
  );

-- RLS Policies for post_media
CREATE POLICY "Members can view post media"
  ON public.post_media FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_id
        AND public.is_member_of_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can add post media"
  ON public.post_media FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_id
        AND public.can_edit_in_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can delete post media"
  ON public.post_media FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_id
        AND public.can_edit_in_workspace(p.workspace_id)
    )
  );

-- RLS Policies for publish_jobs
CREATE POLICY "Members can view publish jobs"
  ON public.publish_jobs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.post_targets pt
      JOIN public.posts p ON p.id = pt.post_id
      WHERE pt.id = post_target_id
        AND public.is_member_of_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can create publish jobs"
  ON public.publish_jobs FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.post_targets pt
      JOIN public.posts p ON p.id = pt.post_id
      WHERE pt.id = post_target_id
        AND public.can_edit_in_workspace(p.workspace_id)
    )
  );

CREATE POLICY "Editors can update publish jobs"
  ON public.publish_jobs FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.post_targets pt
      JOIN public.posts p ON p.id = pt.post_id
      WHERE pt.id = post_target_id
        AND public.can_edit_in_workspace(p.workspace_id)
    )
  );

-- RLS Policies for publish_logs
CREATE POLICY "Members can view publish logs"
  ON public.publish_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.publish_jobs pj
      JOIN public.post_targets pt ON pt.id = pj.post_target_id
      JOIN public.posts p ON p.id = pt.post_id
      WHERE pj.id = publish_job_id
        AND public.is_member_of_workspace(p.workspace_id)
    )
  );

-- Create storage bucket for media
INSERT INTO storage.buckets (id, name, public) VALUES ('media', 'media', false);

-- Storage policies
CREATE POLICY "Members can view media files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] IS NOT NULL
    AND public.is_member_of_workspace((storage.foldername(name))[1]::uuid)
  );

CREATE POLICY "Editors can upload media files"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] IS NOT NULL
    AND public.can_edit_in_workspace((storage.foldername(name))[1]::uuid)
  );

CREATE POLICY "Editors can delete media files"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] IS NOT NULL
    AND public.can_edit_in_workspace((storage.foldername(name))[1]::uuid)
  );