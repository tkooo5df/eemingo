-- Create app_settings table for storing all configurable settings
CREATE TABLE public.app_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  category TEXT NOT NULL DEFAULT 'general',
  description TEXT,
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Public settings can be read by anyone
CREATE POLICY "Anyone can read public settings"
ON public.app_settings
FOR SELECT
USING (is_public = true);

-- Only service role can manage settings (via edge functions)
CREATE POLICY "Service role manages all settings"
ON public.app_settings
FOR ALL
USING (false)
WITH CHECK (false);

-- Create trigger for updated_at
CREATE TRIGGER update_app_settings_updated_at
BEFORE UPDATE ON public.app_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert default app settings
INSERT INTO public.app_settings (key, value, category, description, is_public) VALUES
-- General App Settings
('app_name', '"Postili"', 'general', 'Application name', true),
('app_logo', '"/placeholder.svg"', 'general', 'Application logo URL', true),
('app_description', '"منصة إدارة وسائل التواصل الاجتماعي"', 'general', 'Application description', true),
('support_email', '"support@postili.app"', 'general', 'Support email address', true),
('default_language', '"ar"', 'general', 'Default language', true),
('default_timezone', '"Asia/Riyadh"', 'general', 'Default timezone', true),

-- Platform Configurations
('platform_facebook', '{
  "name": "فيسبوك",
  "nameEn": "Facebook", 
  "color": "#1877F2",
  "bgClass": "bg-blue-600",
  "textClass": "text-blue-600",
  "enabled": true
}', 'platforms', 'Facebook platform configuration', true),

('platform_instagram', '{
  "name": "انستغرام",
  "nameEn": "Instagram",
  "color": "#E4405F",
  "bgClass": "bg-gradient-to-r from-purple-500 via-pink-500 to-orange-500",
  "textClass": "text-pink-500",
  "enabled": true
}', 'platforms', 'Instagram platform configuration', true),

('platform_twitter', '{
  "name": "تويتر",
  "nameEn": "Twitter/X",
  "color": "#000000",
  "bgClass": "bg-black",
  "textClass": "text-black",
  "enabled": true
}', 'platforms', 'Twitter/X platform configuration', true),

('platform_linkedin', '{
  "name": "لينكد إن",
  "nameEn": "LinkedIn",
  "color": "#0A66C2",
  "bgClass": "bg-blue-700",
  "textClass": "text-blue-700",
  "enabled": true
}', 'platforms', 'LinkedIn platform configuration', true),

('platform_tiktok', '{
  "name": "تيك توك",
  "nameEn": "TikTok",
  "color": "#000000",
  "bgClass": "bg-black",
  "textClass": "text-black",
  "enabled": true
}', 'platforms', 'TikTok platform configuration', true),

('platform_youtube', '{
  "name": "يوتيوب",
  "nameEn": "YouTube",
  "color": "#FF0000",
  "bgClass": "bg-red-600",
  "textClass": "text-red-600",
  "enabled": true
}', 'platforms', 'YouTube platform configuration', true),

('platform_snapchat', '{
  "name": "سناب شات",
  "nameEn": "Snapchat",
  "color": "#FFFC00",
  "bgClass": "bg-yellow-400",
  "textClass": "text-yellow-500",
  "enabled": true
}', 'platforms', 'Snapchat platform configuration', true),

('platform_threads', '{
  "name": "ثريدز",
  "nameEn": "Threads",
  "color": "#000000",
  "bgClass": "bg-black",
  "textClass": "text-black",
  "enabled": true
}', 'platforms', 'Threads platform configuration', true),

('platform_telegram', '{
  "name": "تليجرام",
  "nameEn": "Telegram",
  "color": "#0088CC",
  "bgClass": "bg-sky-500",
  "textClass": "text-sky-500",
  "enabled": true
}', 'platforms', 'Telegram platform configuration', true),

-- Feature Flags
('features', '{
  "scheduling": true,
  "analytics": false,
  "teamManagement": true,
  "mediaLibrary": true,
  "firstComment": true,
  "multiWorkspace": true
}', 'features', 'Feature flags', true),

-- Limits
('limits', '{
  "maxMediaPerPost": 10,
  "maxCaptionLength": 2200,
  "maxFirstCommentLength": 2200,
  "maxScheduleDays": 90,
  "maxTeamMembers": 10
}', 'limits', 'Application limits', true)

ON CONFLICT (key) DO NOTHING;