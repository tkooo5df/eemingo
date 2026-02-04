import { useState, useEffect } from 'react';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, Music, AlertCircle, AlertTriangle, Users, Lock, Eye, MessageSquare, Repeat2, Scissors, Tag, Sparkles, Info } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface TikTokCreatorInfo {
  creator_avatar_url?: string;
  creator_username?: string;
  creator_nickname?: string;
  privacy_level_options: string[];
  comment_disabled: boolean;
  duet_disabled: boolean;
  stitch_disabled: boolean;
  max_video_post_duration_sec: number;
}

export interface TikTokSettings {
  privacy_level: string;
  disable_comment: boolean;
  disable_duet: boolean;
  disable_stitch: boolean;
  brand_content_toggle: boolean;
  brand_organic_toggle: boolean;
  is_aigc: boolean;
}

interface TikTokPostSettingsProps {
  accountId: string;
  settings: TikTokSettings;
  onSettingsChange: (settings: TikTokSettings) => void;
  hasVideo?: boolean;
  onValidationChange?: (isValid: boolean, errors: string[]) => void;
}

const PRIVACY_LABELS: Record<string, { label: string; icon: React.ElementType }> = {
  PUBLIC_TO_EVERYONE: { label: 'Everyone', icon: Users },
  MUTUAL_FOLLOW_FRIENDS: { label: 'Friends', icon: Users },
  FOLLOWER_OF_CREATOR: { label: 'Followers', icon: Eye },
  SELF_ONLY: { label: 'Only Me', icon: Lock },
};

export function TikTokPostSettings({ 
  accountId, 
  settings, 
  onSettingsChange, 
  hasVideo = true,
  onValidationChange 
}: TikTokPostSettingsProps) {
  const [creatorInfo, setCreatorInfo] = useState<TikTokCreatorInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [commercialContentEnabled, setCommercialContentEnabled] = useState(false);

  // Check if commercial content is enabled based on settings
  useEffect(() => {
    const isCommercialEnabled = settings.brand_content_toggle || settings.brand_organic_toggle;
    setCommercialContentEnabled(isCommercialEnabled);
  }, [settings.brand_content_toggle, settings.brand_organic_toggle]);

  // Validation logic
  useEffect(() => {
    const errors: string[] = [];
    
    // Privacy level must be selected (no default)
    if (!settings.privacy_level) {
      errors.push('Please select who can view this video');
    }
    
    // If commercial content is enabled, at least one option must be selected
    if (commercialContentEnabled && !settings.brand_content_toggle && !settings.brand_organic_toggle) {
      errors.push('You need to indicate if your content promotes yourself, a third party, or both');
    }
    
    // Branded content cannot be private
    if (settings.brand_content_toggle && settings.privacy_level === 'SELF_ONLY') {
      errors.push('Branded content visibility cannot be set to private');
    }
    
    onValidationChange?.(errors.length === 0, errors);
  }, [settings, commercialContentEnabled, onValidationChange]);

  useEffect(() => {
    const fetchCreatorInfo = async () => {
      setLoading(true);
      setError(null);
      
      try {
        const { data, error } = await supabase.functions.invoke('tiktok-creator-info', {
          body: { account_id: accountId },
        });

        if (error) throw error;
        
        if (data?.data) {
          setCreatorInfo(data.data);
          // Do NOT set default privacy level - user must manually select
        }
      } catch (err) {
        console.error('[TikTokPostSettings] Error fetching creator info:', err);
        setError('Could not load TikTok account settings');
        // Set fallback privacy options
        setCreatorInfo({
          privacy_level_options: ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'SELF_ONLY'],
          comment_disabled: false,
          duet_disabled: false,
          stitch_disabled: false,
          max_video_post_duration_sec: 600,
        });
      } finally {
        setLoading(false);
      }
    };

    if (accountId) {
      fetchCreatorInfo();
    }
  }, [accountId]);

  const updateSetting = <K extends keyof TikTokSettings>(key: K, value: TikTokSettings[K]) => {
    const newSettings = { ...settings, [key]: value };
    
    // If selecting branded content and privacy is SELF_ONLY, auto-switch to PUBLIC
    if (key === 'brand_content_toggle' && value === true && settings.privacy_level === 'SELF_ONLY') {
      newSettings.privacy_level = 'PUBLIC_TO_EVERYONE';
    }
    
    onSettingsChange(newSettings);
  };

  const handleCommercialToggle = (enabled: boolean) => {
    setCommercialContentEnabled(enabled);
    if (!enabled) {
      // Reset both toggles when disabling commercial content
      onSettingsChange({
        ...settings,
        brand_content_toggle: false,
        brand_organic_toggle: false,
      });
    }
  };

  // Get available privacy options, filtering out SELF_ONLY if branded content is enabled
  const getAvailablePrivacyOptions = () => {
    const options = creatorInfo?.privacy_level_options || [];
    if (settings.brand_content_toggle) {
      return options.filter(opt => opt !== 'SELF_ONLY');
    }
    return options;
  };

  // Get content label based on selections
  const getContentLabel = () => {
    if (settings.brand_content_toggle && settings.brand_organic_toggle) {
      return 'Your photo/video will be labeled as "Paid partnership"';
    }
    if (settings.brand_content_toggle) {
      return 'Your photo/video will be labeled as "Paid partnership"';
    }
    if (settings.brand_organic_toggle) {
      return 'Your photo/video will be labeled as "Promotional content"';
    }
    return null;
  };

  // Get the declaration text based on commercial content settings
  const getDeclarationText = () => {
    if (settings.brand_content_toggle) {
      return "By posting, you agree to TikTok's Branded Content Policy and Music Usage Confirmation.";
    }
    return "By posting, you agree to TikTok's Music Usage Confirmation.";
  };

  if (loading) {
    return (
      <div className="p-4 rounded-lg border bg-muted/30 flex items-center gap-3">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Loading TikTok settings...</span>
      </div>
    );
  }

  const contentLabel = getContentLabel();
  const availablePrivacyOptions = getAvailablePrivacyOptions();

  return (
    <TooltipProvider>
      <div className="p-4 rounded-lg border border-[hsl(174,82%,38%)]/30 bg-[hsl(174,82%,38%)]/5 space-y-4">
        {/* Header with creator info */}
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-[hsl(174,82%,38%)]/10">
            <Music className="h-4 w-4 text-[hsl(174,82%,38%)]" />
          </div>
          <div className="flex-1">
            <h4 className="font-medium text-sm">TikTok Post Settings</h4>
            {creatorInfo?.creator_nickname && (
              <div className="flex items-center gap-2 mt-1">
                {creatorInfo.creator_avatar_url && (
                  <Avatar className="h-5 w-5">
                    <AvatarImage src={creatorInfo.creator_avatar_url} alt={creatorInfo.creator_nickname} />
                    <AvatarFallback>{creatorInfo.creator_nickname?.[0]}</AvatarFallback>
                  </Avatar>
                )}
                <span className="text-xs text-muted-foreground">
                  Posting as @{creatorInfo.creator_username || creatorInfo.creator_nickname}
                </span>
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-amber-600 text-xs">
            <AlertCircle className="h-3 w-3" />
            <span>{error}</span>
          </div>
        )}

        {/* Privacy Level - NO DEFAULT VALUE */}
        <div className="space-y-2">
          <Label className="text-xs flex items-center gap-2">
            <Eye className="h-3 w-3" />
            Who can view this video <span className="text-destructive">*</span>
          </Label>
          <Select
            value={settings.privacy_level || ''}
            onValueChange={(value) => updateSetting('privacy_level', value)}
          >
            <SelectTrigger className={`h-9 ${!settings.privacy_level ? 'border-destructive' : ''}`}>
              <SelectValue placeholder="Select privacy level" />
            </SelectTrigger>
            <SelectContent>
              {availablePrivacyOptions.map((option) => {
                const config = PRIVACY_LABELS[option] || { label: option, icon: Users };
                const Icon = config.icon;
                const isDisabled = option === 'SELF_ONLY' && settings.brand_content_toggle;
                return (
                  <SelectItem key={option} value={option} disabled={isDisabled}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="flex items-center gap-2">
                          <Icon className="h-3 w-3" />
                          <span>{config.label}</span>
                          {isDisabled && <Lock className="h-3 w-3 text-muted-foreground" />}
                        </div>
                      </TooltipTrigger>
                      {isDisabled && (
                        <TooltipContent>
                          <p>Branded content visibility cannot be set to private</p>
                        </TooltipContent>
                      )}
                    </Tooltip>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          {!settings.privacy_level && (
            <p className="text-xs text-destructive">Please select a privacy level</p>
          )}
        </div>

        {/* Interaction Settings - ALL OFF BY DEFAULT */}
        <div className="space-y-3">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Interactions
          </Label>
          <p className="text-xs text-muted-foreground">
            Allow viewers to interact with your content
          </p>

          <div className="space-y-2">
            {/* Comments - OFF by default */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-3 w-3 text-muted-foreground" />
                <span className="text-sm">Allow comments</span>
              </div>
              <Switch
                checked={!settings.disable_comment}
                onCheckedChange={(checked) => updateSetting('disable_comment', !checked)}
                disabled={creatorInfo?.comment_disabled}
              />
            </div>

            {/* Duet - OFF by default, only for videos */}
            {hasVideo && (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Repeat2 className="h-3 w-3 text-muted-foreground" />
                  <span className="text-sm">Allow Duet</span>
                </div>
                <Switch
                  checked={!settings.disable_duet}
                  onCheckedChange={(checked) => updateSetting('disable_duet', !checked)}
                  disabled={creatorInfo?.duet_disabled}
                />
              </div>
            )}

            {/* Stitch - OFF by default, only for videos */}
            {hasVideo && (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Scissors className="h-3 w-3 text-muted-foreground" />
                  <span className="text-sm">Allow Stitch</span>
                </div>
                <Switch
                  checked={!settings.disable_stitch}
                  onCheckedChange={(checked) => updateSetting('disable_stitch', !checked)}
                  disabled={creatorInfo?.stitch_disabled}
                />
              </div>
            )}
          </div>
        </div>

        {/* Content Disclosure - Main Toggle */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-2">
              Content Disclosure
              <Tooltip>
                <TooltipTrigger>
                  <Info className="h-3 w-3" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  <p>Turn on to disclose that this content promotes yourself, a brand, product, or service</p>
                </TooltipContent>
              </Tooltip>
            </Label>
            <Switch
              checked={commercialContentEnabled}
              onCheckedChange={handleCommercialToggle}
            />
          </div>

          {commercialContentEnabled && (
            <div className="space-y-3 pl-2 border-l-2 border-[hsl(174,82%,38%)]/30">
              {/* Your Brand (Brand Organic) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Tag className="h-3 w-3 text-muted-foreground" />
                    <span className="text-sm">Your brand</span>
                  </div>
                  <Switch
                    checked={settings.brand_organic_toggle}
                    onCheckedChange={(checked) => updateSetting('brand_organic_toggle', checked)}
                  />
                </div>
                <p className="text-xs text-muted-foreground ml-5">
                  You are promoting yourself or your own business
                </p>
              </div>

              {/* Branded Content (Paid Partnership) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Tag className="h-3 w-3 text-muted-foreground" />
                    <span className="text-sm">Branded content</span>
                  </div>
                  <Switch
                    checked={settings.brand_content_toggle}
                    onCheckedChange={(checked) => updateSetting('brand_content_toggle', checked)}
                  />
                </div>
                <p className="text-xs text-muted-foreground ml-5">
                  You are promoting another brand or a third party
                </p>
              </div>

              {/* Validation: At least one must be selected */}
              {!settings.brand_content_toggle && !settings.brand_organic_toggle && (
                <Alert variant="destructive" className="py-2">
                  <AlertTriangle className="h-3 w-3" />
                  <AlertDescription className="text-xs">
                    You need to indicate if your content promotes yourself, a third party, or both.
                  </AlertDescription>
                </Alert>
              )}

              {/* Content Label Preview */}
              {contentLabel && (
                <div className="bg-muted/50 rounded-md p-2 text-xs text-muted-foreground">
                  {contentLabel}
                </div>
              )}
            </div>
          )}

          {/* AI Generated Content - separate from commercial disclosure */}
          <div className="flex items-center justify-between pt-2 border-t">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3 w-3 text-muted-foreground" />
              <span className="text-sm">AI-generated content</span>
            </div>
            <Switch
              checked={settings.is_aigc}
              onCheckedChange={(checked) => updateSetting('is_aigc', checked)}
            />
          </div>
        </div>

        {/* Declaration/Consent Notice */}
        <div className="bg-muted/30 rounded-md p-3 space-y-2">
          <p className="text-xs text-muted-foreground leading-relaxed">
            {getDeclarationText()}
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            After publishing, it may take a few minutes for the content to process and be visible on your profile.
          </p>
        </div>

        {/* Max video duration info */}
        {creatorInfo?.max_video_post_duration_sec && (
          <p className="text-xs text-muted-foreground">
            Max video duration: {Math.floor(creatorInfo.max_video_post_duration_sec / 60)} minutes
          </p>
        )}
      </div>
    </TooltipProvider>
  );
}

// DEFAULT: Privacy empty (user must select), all interactions OFF by default
export const DEFAULT_TIKTOK_SETTINGS: TikTokSettings = {
  privacy_level: '', // NO DEFAULT - user must manually select
  disable_comment: true, // OFF by default (disabled = true means comments not allowed)
  disable_duet: true, // OFF by default
  disable_stitch: true, // OFF by default
  brand_content_toggle: false,
  brand_organic_toggle: false,
  is_aigc: false,
};
