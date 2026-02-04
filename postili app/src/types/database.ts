// Database types for Social Publisher

export type Platform = 'FACEBOOK' | 'INSTAGRAM' | 'LINKEDIN' | 'TELEGRAM' | 'TIKTOK' | 'TWITTER' | 'SNAPCHAT' | 'YOUTUBE' | 'THREADS';
export type AppRole = 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';
export type AuthType = 'OAUTH' | 'BOT_TOKEN';
export type AccountStatus = 'CONNECTED' | 'EXPIRED' | 'ERROR';
export type MediaType = 'IMAGE' | 'VIDEO';
export type PostStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'PARTIALLY_PUBLISHED' | 'FAILED';
export type TargetStatus = 'PENDING' | 'QUEUED' | 'PUBLISHED' | 'FAILED';
export type JobStatus = 'QUEUED' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'RETRYING';
export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

export interface Workspace {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceMember {
  id: string;
  workspace_id: string;
  user_id: string;
  role: AppRole;
  invited_by: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface SocialAccount {
  id: string;
  workspace_id: string;
  platform: Platform;
  display_name: string;
  auth_type: AuthType;
  credentials_encrypted: Record<string, unknown>;
  status: AccountStatus;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface MediaAsset {
  id: string;
  workspace_id: string;
  type: MediaType;
  storage_provider: 'SUPABASE' | 'S3';
  storage_path: string;
  public_url: string | null;
  meta: {
    size?: number;
    width?: number;
    height?: number;
    duration?: number;
    mime?: string;
  };
  created_at: string;
}

export interface Post {
  id: string;
  workspace_id: string;
  created_by: string;
  title: string | null;
  default_caption: string | null;
  first_comment: string | null;
  link_url: string | null;
  status: PostStatus;
  scheduled_at: string | null;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface PostTarget {
  id: string;
  post_id: string;
  platform: Platform;
  social_account_id: string;
  caption_override: string | null;
  first_comment_override: string | null;
  settings: Record<string, unknown>;
  status: TargetStatus;
  platform_post_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PostMedia {
  id: string;
  post_id: string;
  media_asset_id: string;
  order_index: number;
}

export interface PublishJob {
  id: string;
  post_target_id: string;
  run_at: string;
  status: JobStatus;
  attempts: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublishLog {
  id: string;
  publish_job_id: string;
  timestamp: string;
  level: LogLevel;
  message: string;
  data: Record<string, unknown>;
}

// UI helper types
export interface PostWithTargets extends Post {
  post_targets: (PostTarget & { social_account?: SocialAccount })[];
  post_media: (PostMedia & { media_asset?: MediaAsset })[];
}

export interface WorkspaceWithMembers extends Workspace {
  workspace_members: (WorkspaceMember & { profile?: Profile })[];
}

export const PLATFORM_CONFIG = {
  FACEBOOK: {
    name: 'Facebook',
    icon: 'Facebook',
    color: 'hsl(221 44% 41%)',
    bgClass: 'platform-facebook',
  },
  INSTAGRAM: {
    name: 'Instagram',
    icon: 'Instagram',
    color: 'hsl(330 80% 55%)',
    bgClass: 'platform-instagram',
  },
  LINKEDIN: {
    name: 'LinkedIn',
    icon: 'Linkedin',
    color: 'hsl(201 100% 35%)',
    bgClass: 'platform-linkedin',
  },
  TELEGRAM: {
    name: 'Telegram',
    icon: 'Send',
    color: 'hsl(200 100% 50%)',
    bgClass: 'platform-telegram',
  },
  TIKTOK: {
    name: 'TikTok',
    icon: 'Music',
    color: 'hsl(346 100% 50%)',
    bgClass: 'platform-tiktok',
  },
  TWITTER: {
    name: 'X',
    icon: 'Twitter',
    color: 'hsl(0 0% 0%)',
    bgClass: 'platform-twitter',
  },
  SNAPCHAT: {
    name: 'Snapchat',
    icon: 'Ghost',
    color: 'hsl(54 100% 50%)',
    bgClass: 'platform-snapchat',
  },
  YOUTUBE: {
    name: 'YouTube',
    icon: 'Youtube',
    color: 'hsl(0 100% 50%)',
    bgClass: 'platform-youtube',
  },
  THREADS: {
    name: 'Threads',
    icon: 'AtSign',
    color: 'hsl(0 0% 0%)',
    bgClass: 'platform-threads',
  },
} as const;
