import { useState, useEffect } from 'react';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, Ghost, AlertCircle, Users, Lock, Eye, MessageSquare, Info, Clock, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface SnapchatAccountInfo {
  display_name?: string;
  snapchat_user_id?: string;
  avatar_url?: string;
}

export interface SnapchatSettings {
  privacy_level: string;
  allow_replies: boolean;
}

interface SnapchatPostSettingsProps {
  accountId: string;
  settings: SnapchatSettings;
  onSettingsChange: (settings: SnapchatSettings) => void;
  onValidationChange?: (isValid: boolean, errors: string[]) => void;
}

const PRIVACY_OPTIONS = [
  { value: 'FRIENDS', label: 'Friends', icon: Users, description: 'Only friends can see your story' },
  { value: 'FRIENDS_EXCEPT', label: 'Friends Except...', icon: Eye, description: 'Friends except specific people' },
  { value: 'ONLY_ME', label: 'Only Me', icon: Lock, description: 'Only you can see this story' },
];

export function SnapchatPostSettings({ 
  accountId, 
  settings, 
  onSettingsChange, 
  onValidationChange 
}: SnapchatPostSettingsProps) {
  const [accountInfo, setAccountInfo] = useState<SnapchatAccountInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Validation logic
  useEffect(() => {
    const errors: string[] = [];
    
    // Privacy level must be selected
    if (!settings.privacy_level) {
      errors.push('Please select who can view your story');
    }
    
    onValidationChange?.(errors.length === 0, errors);
  }, [settings, onValidationChange]);

  // Fetch account info
  useEffect(() => {
    const fetchAccountInfo = async () => {
      setLoading(true);
      setError(null);
      
      try {
        const { data: account, error: accountError } = await supabase
          .from('social_accounts_safe')
          .select('display_name, metadata')
          .eq('id', accountId)
          .single();

        if (accountError) throw accountError;
        
        const metadata = account?.metadata as { snapchat_user_id?: string } | null;
        
        setAccountInfo({
          display_name: account?.display_name || 'Snapchat User',
          snapchat_user_id: metadata?.snapchat_user_id,
        });
      } catch (err) {
        console.error('[SnapchatPostSettings] Error fetching account info:', err);
        setError('Could not load Snapchat account settings');
        setAccountInfo({
          display_name: 'Snapchat User',
        });
      } finally {
        setLoading(false);
      }
    };

    if (accountId) {
      fetchAccountInfo();
    }
  }, [accountId]);

  const updateSetting = <K extends keyof SnapchatSettings>(key: K, value: SnapchatSettings[K]) => {
    onSettingsChange({ ...settings, [key]: value });
  };

  if (loading) {
    return (
      <div className="p-4 rounded-lg border bg-muted/30 flex items-center gap-3">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Loading Snapchat settings...</span>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <div className="p-4 rounded-lg border border-[hsl(50,100%,50%)]/30 bg-[hsl(50,100%,50%)]/5 space-y-4">
        {/* Header with account info */}
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-[hsl(50,100%,50%)]/10">
            <Ghost className="h-4 w-4 text-[hsl(50,100%,50%)]" />
          </div>
          <div className="flex-1">
            <h4 className="font-medium text-sm">Snapchat Post Settings</h4>
            {accountInfo?.display_name && (
              <div className="flex items-center gap-2 mt-1">
                <Avatar className="h-5 w-5">
                  <AvatarImage src={accountInfo.avatar_url} alt={accountInfo.display_name} />
                  <AvatarFallback className="bg-[hsl(50,100%,50%)]/20 text-[hsl(50,100%,45%)]">
                    {accountInfo.display_name?.[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="text-xs text-muted-foreground">
                  Posting as {accountInfo.display_name}
                </span>
                <CheckCircle2 className="h-3 w-3 text-success" />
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

        {/* Privacy Level */}
        <div className="space-y-2">
          <Label className="text-xs flex items-center gap-2">
            <Eye className="h-3 w-3" />
            Who can view this story <span className="text-destructive">*</span>
          </Label>
          <Select
            value={settings.privacy_level || ''}
            onValueChange={(value) => updateSetting('privacy_level', value)}
          >
            <SelectTrigger className={`h-9 ${!settings.privacy_level ? 'border-destructive' : ''}`}>
              <SelectValue placeholder="Select privacy level" />
            </SelectTrigger>
            <SelectContent>
              {PRIVACY_OPTIONS.map((option) => {
                const Icon = option.icon;
                return (
                  <SelectItem key={option.value} value={option.value}>
                    <div className="flex items-center gap-2">
                      <Icon className="h-3 w-3" />
                      <span>{option.label}</span>
                    </div>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          {!settings.privacy_level && (
            <p className="text-xs text-destructive">Please select a privacy level</p>
          )}
        </div>

        {/* Interaction Settings */}
        <div className="space-y-3">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Interactions
          </Label>

          <div className="space-y-2">
            {/* Allow Replies */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-3 w-3 text-muted-foreground" />
                <span className="text-sm">Allow replies</span>
              </div>
              <Switch
                checked={settings.allow_replies}
                onCheckedChange={(checked) => updateSetting('allow_replies', checked)}
              />
            </div>
            <p className="text-xs text-muted-foreground ml-5">
              Allow friends to reply to your story
            </p>
          </div>
        </div>

        {/* Processing Notice */}
        <div className="bg-muted/30 rounded-md p-3 space-y-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            <span>Story Duration: 24 hours</span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            After publishing, it may take a few minutes for the content to process and be visible on your profile.
          </p>
        </div>

        {/* Snapchat Guidelines Notice */}
        <div className="bg-[hsl(50,100%,50%)]/10 rounded-md p-3">
          <p className="text-xs text-muted-foreground leading-relaxed">
            By posting, you agree to Snapchat's Terms of Service and Community Guidelines.
          </p>
        </div>
      </div>
    </TooltipProvider>
  );
}

// DEFAULT: Privacy empty (user must select), replies ON by default
export const DEFAULT_SNAPCHAT_SETTINGS: SnapchatSettings = {
  privacy_level: '', // NO DEFAULT - user must manually select
  allow_replies: true,
};
