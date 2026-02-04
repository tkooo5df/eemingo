import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface PlatformConfig {
  name: string;
  nameEn: string;
  color: string;
  bgClass: string;
  textClass: string;
  enabled: boolean;
}

interface Features {
  scheduling: boolean;
  analytics: boolean;
  teamManagement: boolean;
  mediaLibrary: boolean;
  firstComment: boolean;
  multiWorkspace: boolean;
}

interface Limits {
  maxMediaPerPost: number;
  maxCaptionLength: number;
  maxFirstCommentLength: number;
  maxScheduleDays: number;
  maxTeamMembers: number;
}

interface AppSettings {
  // General
  appName: string;
  appLogo: string;
  appDescription: string;
  supportEmail: string;
  defaultLanguage: string;
  defaultTimezone: string;
  
  // Platforms
  platforms: Record<string, PlatformConfig>;
  
  // Features & Limits
  features: Features;
  limits: Limits;
}

interface AppSettingsContextType {
  settings: AppSettings | null;
  loading: boolean;
  error: string | null;
  refreshSettings: () => Promise<void>;
  getPlatformConfig: (platform: string) => PlatformConfig | null;
}

const defaultSettings: AppSettings = {
  appName: 'Postili',
  appLogo: '/placeholder.svg',
  appDescription: 'منصة إدارة وسائل التواصل الاجتماعي',
  supportEmail: 'support@postili.app',
  defaultLanguage: 'ar',
  defaultTimezone: 'Asia/Riyadh',
  platforms: {
    FACEBOOK: { name: 'فيسبوك', nameEn: 'Facebook', color: '#1877F2', bgClass: 'bg-blue-600', textClass: 'text-blue-600', enabled: true },
    INSTAGRAM: { name: 'انستغرام', nameEn: 'Instagram', color: '#E4405F', bgClass: 'bg-gradient-to-r from-purple-500 via-pink-500 to-orange-500', textClass: 'text-pink-500', enabled: true },
    TWITTER: { name: 'تويتر', nameEn: 'Twitter/X', color: '#000000', bgClass: 'bg-black', textClass: 'text-black', enabled: true },
    LINKEDIN: { name: 'لينكد إن', nameEn: 'LinkedIn', color: '#0A66C2', bgClass: 'bg-blue-700', textClass: 'text-blue-700', enabled: true },
    TIKTOK: { name: 'تيك توك', nameEn: 'TikTok', color: '#000000', bgClass: 'bg-black', textClass: 'text-black', enabled: true },
    YOUTUBE: { name: 'يوتيوب', nameEn: 'YouTube', color: '#FF0000', bgClass: 'bg-red-600', textClass: 'text-red-600', enabled: true },
    SNAPCHAT: { name: 'سناب شات', nameEn: 'Snapchat', color: '#FFFC00', bgClass: 'bg-yellow-400', textClass: 'text-yellow-500', enabled: true },
    THREADS: { name: 'ثريدز', nameEn: 'Threads', color: '#000000', bgClass: 'bg-black', textClass: 'text-black', enabled: true },
    TELEGRAM: { name: 'تليجرام', nameEn: 'Telegram', color: '#0088CC', bgClass: 'bg-sky-500', textClass: 'text-sky-500', enabled: true },
  },
  features: {
    scheduling: true,
    analytics: false,
    teamManagement: true,
    mediaLibrary: true,
    firstComment: true,
    multiWorkspace: true,
  },
  limits: {
    maxMediaPerPost: 10,
    maxCaptionLength: 2200,
    maxFirstCommentLength: 2200,
    maxScheduleDays: 90,
    maxTeamMembers: 10,
  },
};

const AppSettingsContext = createContext<AppSettingsContextType | undefined>(undefined);

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings | null>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('app_settings')
        .select('key, value')
        .eq('is_public', true);

      if (fetchError) {
        console.error('Error fetching settings:', fetchError);
        setError(fetchError.message);
        return;
      }

      if (!data || data.length === 0) {
        // Use defaults if no settings found
        setSettings(defaultSettings);
        return;
      }

      // Parse settings from database
      const settingsMap = new Map<string, unknown>();
      data.forEach((row) => {
        settingsMap.set(row.key, row.value);
      });

      // Build platforms object
      const platforms: Record<string, PlatformConfig> = {};
      const platformKeys = ['facebook', 'instagram', 'twitter', 'linkedin', 'tiktok', 'youtube', 'snapchat', 'threads', 'telegram'];
      
      platformKeys.forEach((key) => {
        const platformData = settingsMap.get(`platform_${key}`) as PlatformConfig | undefined;
        if (platformData) {
          platforms[key.toUpperCase()] = platformData;
        }
      });

      const newSettings: AppSettings = {
        appName: (settingsMap.get('app_name') as string) || defaultSettings.appName,
        appLogo: (settingsMap.get('app_logo') as string) || defaultSettings.appLogo,
        appDescription: (settingsMap.get('app_description') as string) || defaultSettings.appDescription,
        supportEmail: (settingsMap.get('support_email') as string) || defaultSettings.supportEmail,
        defaultLanguage: (settingsMap.get('default_language') as string) || defaultSettings.defaultLanguage,
        defaultTimezone: (settingsMap.get('default_timezone') as string) || defaultSettings.defaultTimezone,
        platforms: Object.keys(platforms).length > 0 ? platforms : defaultSettings.platforms,
        features: (settingsMap.get('features') as Features) || defaultSettings.features,
        limits: (settingsMap.get('limits') as Limits) || defaultSettings.limits,
      };

      setSettings(newSettings);
    } catch (err) {
      console.error('Error in fetchSettings:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setSettings(defaultSettings);
    } finally {
      setLoading(false);
    }
  };

  const getPlatformConfig = (platform: string): PlatformConfig | null => {
    if (!settings) return null;
    return settings.platforms[platform.toUpperCase()] || null;
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  return (
    <AppSettingsContext.Provider 
      value={{ 
        settings, 
        loading, 
        error, 
        refreshSettings: fetchSettings,
        getPlatformConfig,
      }}
    >
      {children}
    </AppSettingsContext.Provider>
  );
}

export function useAppSettings() {
  const context = useContext(AppSettingsContext);
  if (context === undefined) {
    throw new Error('useAppSettings must be used within an AppSettingsProvider');
  }
  return context;
}

// Export default settings for use as fallback
export { defaultSettings };
export type { AppSettings, PlatformConfig, Features, Limits };
