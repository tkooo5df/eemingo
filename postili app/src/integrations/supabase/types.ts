export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          is_public: boolean
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_public?: boolean
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_public?: boolean
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      media_assets: {
        Row: {
          created_at: string
          id: string
          meta: Json | null
          public_url: string | null
          storage_path: string
          storage_provider: Database["public"]["Enums"]["storage_provider"]
          type: Database["public"]["Enums"]["media_type"]
          workspace_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          meta?: Json | null
          public_url?: string | null
          storage_path: string
          storage_provider?: Database["public"]["Enums"]["storage_provider"]
          type: Database["public"]["Enums"]["media_type"]
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          meta?: Json | null
          public_url?: string | null
          storage_path?: string
          storage_provider?: Database["public"]["Enums"]["storage_provider"]
          type?: Database["public"]["Enums"]["media_type"]
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_assets_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_states: {
        Row: {
          created_at: string
          data: Json
          expires_at: string
          platform: string
          state: string
          user_id: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          data?: Json
          expires_at: string
          platform: string
          state: string
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          data?: Json
          expires_at?: string
          platform?: string
          state?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oauth_states_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      post_media: {
        Row: {
          id: string
          media_asset_id: string
          order_index: number
          post_id: string
        }
        Insert: {
          id?: string
          media_asset_id: string
          order_index?: number
          post_id: string
        }
        Update: {
          id?: string
          media_asset_id?: string
          order_index?: number
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_media_media_asset_id_fkey"
            columns: ["media_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_media_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_targets: {
        Row: {
          caption_override: string | null
          created_at: string
          first_comment_override: string | null
          id: string
          platform: Database["public"]["Enums"]["platform_type"]
          platform_post_id: string | null
          post_id: string
          settings: Json | null
          social_account_id: string
          status: Database["public"]["Enums"]["target_status"]
          updated_at: string
        }
        Insert: {
          caption_override?: string | null
          created_at?: string
          first_comment_override?: string | null
          id?: string
          platform: Database["public"]["Enums"]["platform_type"]
          platform_post_id?: string | null
          post_id: string
          settings?: Json | null
          social_account_id: string
          status?: Database["public"]["Enums"]["target_status"]
          updated_at?: string
        }
        Update: {
          caption_override?: string | null
          created_at?: string
          first_comment_override?: string | null
          id?: string
          platform?: Database["public"]["Enums"]["platform_type"]
          platform_post_id?: string | null
          post_id?: string
          settings?: Json | null
          social_account_id?: string
          status?: Database["public"]["Enums"]["target_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_targets_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_targets_social_account_id_fkey"
            columns: ["social_account_id"]
            isOneToOne: false
            referencedRelation: "social_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_targets_social_account_id_fkey"
            columns: ["social_account_id"]
            isOneToOne: false
            referencedRelation: "social_accounts_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          created_at: string
          created_by: string
          default_caption: string | null
          first_comment: string | null
          id: string
          link_url: string | null
          scheduled_at: string | null
          status: Database["public"]["Enums"]["post_status"]
          timezone: string | null
          title: string | null
          updated_at: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          default_caption?: string | null
          first_comment?: string | null
          id?: string
          link_url?: string | null
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          timezone?: string | null
          title?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          default_caption?: string | null
          first_comment?: string | null
          id?: string
          link_url?: string | null
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          timezone?: string | null
          title?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      publish_jobs: {
        Row: {
          attempts: number
          created_at: string
          id: string
          last_error: string | null
          post_target_id: string
          run_at: string
          status: Database["public"]["Enums"]["job_status"]
          updated_at: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          post_target_id: string
          run_at: string
          status?: Database["public"]["Enums"]["job_status"]
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          post_target_id?: string
          run_at?: string
          status?: Database["public"]["Enums"]["job_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "publish_jobs_post_target_id_fkey"
            columns: ["post_target_id"]
            isOneToOne: false
            referencedRelation: "post_targets"
            referencedColumns: ["id"]
          },
        ]
      }
      publish_logs: {
        Row: {
          data: Json | null
          id: string
          level: Database["public"]["Enums"]["log_level"]
          message: string
          publish_job_id: string
          timestamp: string
        }
        Insert: {
          data?: Json | null
          id?: string
          level?: Database["public"]["Enums"]["log_level"]
          message: string
          publish_job_id: string
          timestamp?: string
        }
        Update: {
          data?: Json | null
          id?: string
          level?: Database["public"]["Enums"]["log_level"]
          message?: string
          publish_job_id?: string
          timestamp?: string
        }
        Relationships: [
          {
            foreignKeyName: "publish_logs_publish_job_id_fkey"
            columns: ["publish_job_id"]
            isOneToOne: false
            referencedRelation: "publish_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      social_accounts: {
        Row: {
          auth_type: Database["public"]["Enums"]["auth_type"]
          created_at: string
          credentials_encrypted: Json
          display_name: string
          id: string
          metadata: Json | null
          platform: Database["public"]["Enums"]["platform_type"]
          status: Database["public"]["Enums"]["account_status"]
          updated_at: string
          workspace_id: string
        }
        Insert: {
          auth_type: Database["public"]["Enums"]["auth_type"]
          created_at?: string
          credentials_encrypted?: Json
          display_name: string
          id?: string
          metadata?: Json | null
          platform: Database["public"]["Enums"]["platform_type"]
          status?: Database["public"]["Enums"]["account_status"]
          updated_at?: string
          workspace_id: string
        }
        Update: {
          auth_type?: Database["public"]["Enums"]["auth_type"]
          created_at?: string
          credentials_encrypted?: Json
          display_name?: string
          id?: string
          metadata?: Json | null
          platform?: Database["public"]["Enums"]["platform_type"]
          status?: Database["public"]["Enums"]["account_status"]
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_accounts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      test_accounts: {
        Row: {
          allowed_platforms: string[]
          created_at: string
          expires_at: string | null
          id: string
          user_id: string
        }
        Insert: {
          allowed_platforms?: string[]
          created_at?: string
          expires_at?: string | null
          id?: string
          user_id: string
        }
        Update: {
          allowed_platforms?: string[]
          created_at?: string
          expires_at?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      workspace_members: {
        Row: {
          created_at: string
          id: string
          invited_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      social_accounts_safe: {
        Row: {
          auth_type: Database["public"]["Enums"]["auth_type"] | null
          created_at: string | null
          display_name: string | null
          id: string | null
          metadata: Json | null
          platform: Database["public"]["Enums"]["platform_type"] | null
          status: Database["public"]["Enums"]["account_status"] | null
          updated_at: string | null
          workspace_id: string | null
        }
        Insert: {
          auth_type?: Database["public"]["Enums"]["auth_type"] | null
          created_at?: string | null
          display_name?: string | null
          id?: string | null
          metadata?: Json | null
          platform?: Database["public"]["Enums"]["platform_type"] | null
          status?: Database["public"]["Enums"]["account_status"] | null
          updated_at?: string | null
          workspace_id?: string | null
        }
        Update: {
          auth_type?: Database["public"]["Enums"]["auth_type"] | null
          created_at?: string | null
          display_name?: string | null
          id?: string | null
          metadata?: Json | null
          platform?: Database["public"]["Enums"]["platform_type"] | null
          status?: Database["public"]["Enums"]["account_status"] | null
          updated_at?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "social_accounts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      can_edit_in_workspace: {
        Args: { target_workspace_id: string }
        Returns: boolean
      }
      get_workspace_role: {
        Args: { target_workspace_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      is_member_of_workspace: {
        Args: { target_workspace_id: string }
        Returns: boolean
      }
      is_workspace_owner_or_admin: {
        Args: { target_workspace_id: string }
        Returns: boolean
      }
    }
    Enums: {
      account_status: "CONNECTED" | "EXPIRED" | "ERROR"
      app_role: "OWNER" | "ADMIN" | "EDITOR" | "VIEWER"
      auth_type: "OAUTH" | "BOT_TOKEN"
      job_status: "QUEUED" | "RUNNING" | "SUCCESS" | "FAILED" | "RETRYING"
      log_level: "INFO" | "WARN" | "ERROR"
      media_type: "IMAGE" | "VIDEO"
      platform_type:
        | "FACEBOOK"
        | "INSTAGRAM"
        | "LINKEDIN"
        | "TELEGRAM"
        | "TIKTOK"
        | "TWITTER"
        | "SNAPCHAT"
        | "YOUTUBE"
        | "THREADS"
      post_status:
        | "DRAFT"
        | "SCHEDULED"
        | "PUBLISHED"
        | "PARTIALLY_PUBLISHED"
        | "FAILED"
      storage_provider: "SUPABASE" | "S3" | "FLY"
      target_status: "PENDING" | "QUEUED" | "PUBLISHED" | "FAILED"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      account_status: ["CONNECTED", "EXPIRED", "ERROR"],
      app_role: ["OWNER", "ADMIN", "EDITOR", "VIEWER"],
      auth_type: ["OAUTH", "BOT_TOKEN"],
      job_status: ["QUEUED", "RUNNING", "SUCCESS", "FAILED", "RETRYING"],
      log_level: ["INFO", "WARN", "ERROR"],
      media_type: ["IMAGE", "VIDEO"],
      platform_type: [
        "FACEBOOK",
        "INSTAGRAM",
        "LINKEDIN",
        "TELEGRAM",
        "TIKTOK",
        "TWITTER",
        "SNAPCHAT",
        "YOUTUBE",
        "THREADS",
      ],
      post_status: [
        "DRAFT",
        "SCHEDULED",
        "PUBLISHED",
        "PARTIALLY_PUBLISHED",
        "FAILED",
      ],
      storage_provider: ["SUPABASE", "S3", "FLY"],
      target_status: ["PENDING", "QUEUED", "PUBLISHED", "FAILED"],
    },
  },
} as const
