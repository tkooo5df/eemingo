import { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { 
  Facebook, 
  Instagram, 
  Linkedin, 
  Send, 
  Music,
  Twitter,
  Ghost,
  Youtube,
  AtSign,
  Plus,
  RefreshCw,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Clock
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useWorkspace } from '@/hooks/useWorkspace';
import { useAuth } from '@/hooks/useAuth';
import { PLATFORM_CONFIG, type Platform, type SocialAccount } from '@/types/database';
import { motion } from 'framer-motion';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';

const platformIcons: Record<Platform, React.ElementType> = {
  FACEBOOK: Facebook,
  INSTAGRAM: Instagram,
  LINKEDIN: Linkedin,
  TELEGRAM: Send,
  TIKTOK: Music,
  TWITTER: Twitter,
  SNAPCHAT: Ghost,
  YOUTUBE: Youtube,
  THREADS: AtSign,
};

const statusConfig = {
  CONNECTED: { icon: CheckCircle2, color: 'text-success', label: 'Connected' },
  EXPIRED: { icon: Clock, color: 'text-warning', label: 'Expired' },
  ERROR: { icon: AlertCircle, color: 'text-destructive', label: 'Error' },
};

export default function Accounts() {
  const { currentWorkspace, currentRole } = useWorkspace();
  const { user } = useAuth();
  const { toast } = useToast();
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<Platform | null>(null);
  
  // Telegram connect form
  const [telegramChannelUsername, setTelegramChannelUsername] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [telegramVerified, setTelegramVerified] = useState(false);
  const [telegramVerifying, setTelegramVerifying] = useState(false);
  const [telegramChannelInfo, setTelegramChannelInfo] = useState<{ title: string; bot_username: string } | null>(null);
  
  // Multi-select state
  const [selectedAccounts, setSelectedAccounts] = useState<Set<string>>(new Set());
  const [isDeleting, setIsDeleting] = useState(false);
  
  // Test account state
  const [allowedPlatforms, setAllowedPlatforms] = useState<string[] | null>(null);
  const [isTestAccount, setIsTestAccount] = useState(false);

  const canManage = currentRole === 'OWNER' || currentRole === 'ADMIN';

  // Check if user is a test account
  useEffect(() => {
    if (!user) return;
    
    const checkTestAccount = async () => {
      const { data, error } = await supabase
        .from('test_accounts')
        .select('allowed_platforms')
        .eq('user_id', user.id)
        .maybeSingle();
      
      if (data) {
        setIsTestAccount(true);
        setAllowedPlatforms(data.allowed_platforms);
      } else {
        setIsTestAccount(false);
        setAllowedPlatforms(null);
      }
    };
    
    checkTestAccount();
  }, [user]);

  useEffect(() => {
    if (!currentWorkspace) return;
    fetchAccounts();
  }, [currentWorkspace]);

  const fetchAccounts = async () => {
    if (!currentWorkspace) return;

    setLoading(true);
    try {
      // Use the safe view that excludes credentials
      const { data, error } = await supabase
        .from('social_accounts_safe')
        .select('*')
        .eq('workspace_id', currentWorkspace.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setAccounts((data || []) as SocialAccount[]);
      // Reset selection whenever the list is refreshed
      setSelectedAccounts(new Set());
    } catch (error) {
      console.error('Error fetching accounts:', error);
      toast({
        title: 'Error',
        description: 'Failed to refresh accounts list',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyTelegramChannel = async () => {
    if (!telegramChannelUsername) return;

    setTelegramVerifying(true);
    setTelegramVerified(false);
    setTelegramChannelInfo(null);

    try {
      const { data, error } = await supabase.functions.invoke('telegram-connect', {
        body: {
          action: 'verify',
          channel_username: telegramChannelUsername,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setTelegramVerified(true);
      setTelegramChannelInfo({
        title: data.channel_title,
        bot_username: data.bot_username,
      });
      toast({
        title: 'Verified ✓',
        description: `Channel: ${data.channel_title}`,
      });
    } catch (error: any) {
      toast({
        title: 'Verification Failed',
        description: error.message || 'Make sure the bot is added as admin to the channel',
        variant: 'destructive',
      });
      setTelegramVerified(false);
    } finally {
      setTelegramVerifying(false);
    }
  };

  const handleConnectTelegram = async () => {
    if (!currentWorkspace || !telegramChannelUsername || !telegramVerified) return;

    setConnecting(true);
    try {
      const { data, error } = await supabase.functions.invoke('telegram-connect', {
        body: {
          workspace_id: currentWorkspace.id,
          channel_username: telegramChannelUsername,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({
        title: 'Connected Successfully ✓',
        description: 'Telegram channel connected successfully',
      });

      setDialogOpen(false);
      setTelegramChannelUsername('');
      setTelegramVerified(false);
      setTelegramChannelInfo(null);
      fetchAccounts();
    } catch (error: any) {
      toast({
        title: 'Connection Failed',
        description: error.message || 'Failed to connect Telegram',
        variant: 'destructive',
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleDeleteAccount = async (accountId: string) => {
    if (!confirm('Are you sure you want to disconnect this account?')) return;

    try {
      console.log('[Accounts] Deleting account', accountId);

      const { error } = await supabase
        .from('social_accounts')
        .delete()
        .eq('id', accountId);

      if (error) throw error;

      // Optimistic UI update
      setAccounts(prev => prev.filter(a => a.id !== accountId));
      setSelectedAccounts(prev => {
        const next = new Set(prev);
        next.delete(accountId);
        return next;
      });

      toast({
        title: 'Disconnected',
        description: 'Account has been disconnected',
      });

      // Final sync
      await fetchAccounts();
    } catch (error: any) {
      console.error('[Accounts] Delete failed', error);
      toast({
        title: 'Delete failed',
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  const handleDeleteSelected = async () => {
    const ids = Array.from(selectedAccounts);
    if (ids.length === 0) return;
    if (!confirm(`Are you sure you want to disconnect ${ids.length} account(s)?`)) return;

    setIsDeleting(true);
    try {
      console.log('[Accounts] Deleting selected accounts', ids);

      const { error } = await supabase
        .from('social_accounts')
        .delete()
        .in('id', ids);

      if (error) throw error;

      // Optimistic UI update
      setAccounts(prev => prev.filter(a => !selectedAccounts.has(a.id)));
      setSelectedAccounts(new Set());

      toast({
        title: 'Disconnected',
        description: `${ids.length} account(s) have been disconnected`,
      });

      // Final sync
      await fetchAccounts();
    } catch (error: any) {
      console.error('[Accounts] Bulk delete failed', error);
      toast({
        title: 'Delete failed',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const toggleSelectAccount = (accountId: string) => {
    setSelectedAccounts(prev => {
      const next = new Set(prev);
      if (next.has(accountId)) {
        next.delete(accountId);
      } else {
        next.add(accountId);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedAccounts.size === accounts.length) {
      setSelectedAccounts(new Set());
    } else {
      setSelectedAccounts(new Set(accounts.map(a => a.id)));
    }
  };

  // Filter platforms based on test account restrictions
  const allPlatforms: { platform: Platform; available: boolean }[] = [
    { platform: 'FACEBOOK', available: true },
    { platform: 'INSTAGRAM', available: true },
    { platform: 'TELEGRAM', available: true },
    { platform: 'LINKEDIN', available: true },
    { platform: 'TIKTOK', available: true },
    { platform: 'TWITTER', available: true },
    { platform: 'SNAPCHAT', available: true },
    { platform: 'YOUTUBE', available: true },
    { platform: 'THREADS', available: true },
  ];
  
  // If test account, filter to only allowed platforms
  const platforms = isTestAccount && allowedPlatforms 
    ? allPlatforms.filter(p => allowedPlatforms.includes(p.platform))
    : allPlatforms;

  const handleConnectMeta = async (platform: 'FACEBOOK' | 'INSTAGRAM') => {
    if (!currentWorkspace || !user) return;

    setConnecting(true);
    try {
      const redirectUri = `${window.location.origin}/accounts`;
      
      const { data, error } = await supabase.functions.invoke('oauth-meta-start', {
        body: {
          workspace_id: currentWorkspace.id,
          platform,
          redirect_uri: redirectUri,
          user_id: user.id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      // Store state in sessionStorage for callback (server validates, this is for UX)
      sessionStorage.setItem('meta_oauth_state', data.state);
      sessionStorage.setItem('meta_oauth_redirect_uri', redirectUri);
      sessionStorage.setItem('oauth_provider', 'meta');
      
      // Redirect to Meta OAuth
      window.location.href = data.auth_url;
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to start OAuth flow',
        variant: 'destructive',
      });
      setConnecting(false);
    }
  };

  const handleConnectLinkedIn = async () => {
    if (!currentWorkspace || !user) return;

    setConnecting(true);
    try {
      const redirectUri = `${window.location.origin}/accounts`;
      
      const { data, error } = await supabase.functions.invoke('oauth-linkedin-start', {
        body: {
          workspace_id: currentWorkspace.id,
          redirect_uri: redirectUri,
          user_id: user.id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      // Store state in sessionStorage for callback (server validates, this is for UX)
      sessionStorage.setItem('linkedin_oauth_state', data.state);
      sessionStorage.setItem('linkedin_oauth_redirect_uri', redirectUri);
      sessionStorage.setItem('oauth_provider', 'linkedin');
      
      // Redirect to LinkedIn OAuth
      window.location.href = data.url;
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to start LinkedIn OAuth flow',
        variant: 'destructive',
      });
      setConnecting(false);
    }
  };

  const handleConnectTikTok = async () => {
    if (!currentWorkspace) return;

    setConnecting(true);
    try {
      // TikTok requires the callback URL to be the edge function
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const callbackUri = `${supabaseUrl}/functions/v1/oauth-tiktok-callback`;
      const frontendRedirectUri = `${window.location.origin}/accounts`;
      
      const { data, error } = await supabase.functions.invoke('oauth-tiktok-start', {
        body: {
          workspace_id: currentWorkspace.id,
          redirect_uri: callbackUri,
          frontend_redirect_uri: frontendRedirectUri,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      // Store state in sessionStorage for callback
      sessionStorage.setItem('tiktok_oauth_state', data.state);
      sessionStorage.setItem('tiktok_oauth_redirect_uri', callbackUri);
      sessionStorage.setItem('oauth_provider', 'tiktok');
      
      // Redirect to TikTok OAuth
      window.location.href = data.url;
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to start TikTok OAuth flow',
        variant: 'destructive',
      });
      setConnecting(false);
    }
  };

  const handleConnectTwitter = async () => {
    if (!currentWorkspace || !user) return;

    setConnecting(true);
    try {
      const redirectUri = `${window.location.origin}/accounts`;
      
      const { data, error } = await supabase.functions.invoke('oauth-twitter-start', {
        body: {
          workspace_id: currentWorkspace.id,
          redirect_uri: redirectUri,
          user_id: user.id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      // Store state in sessionStorage for callback
      sessionStorage.setItem('twitter_oauth_state', data.state);
      sessionStorage.setItem('twitter_oauth_redirect_uri', redirectUri);
      sessionStorage.setItem('oauth_provider', 'twitter');
      
      // Redirect to Twitter OAuth
      window.location.href = data.url;
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to start Twitter OAuth flow',
        variant: 'destructive',
      });
      setConnecting(false);
    }
  };

  const handleConnectSnapchat = async () => {
    if (!currentWorkspace || !user) return;

    setConnecting(true);
    try {
      const redirectUri = `${window.location.origin}/accounts`;
      
      const { data, error } = await supabase.functions.invoke('oauth-snapchat-start', {
        body: {
          workspace_id: currentWorkspace.id,
          redirect_uri: redirectUri,
          user_id: user.id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      // Store state in sessionStorage for callback
      sessionStorage.setItem('snapchat_oauth_state', data.state);
      sessionStorage.setItem('snapchat_oauth_redirect_uri', redirectUri);
      sessionStorage.setItem('oauth_provider', 'snapchat');
      
      // Redirect to Snapchat OAuth
      window.location.href = data.url;
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to start Snapchat OAuth flow',
        variant: 'destructive',
      });
      setConnecting(false);
    }
  };

  const handleConnectYouTube = async () => {
    if (!currentWorkspace || !user) return;

    setConnecting(true);
    try {
      const redirectUri = `${window.location.origin}/accounts`;
      
      const { data, error } = await supabase.functions.invoke('oauth-youtube-start', {
        body: {
          workspace_id: currentWorkspace.id,
          redirect_uri: redirectUri,
          user_id: user.id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      // Store state in sessionStorage for callback
      sessionStorage.setItem('youtube_oauth_state', data.state);
      sessionStorage.setItem('youtube_oauth_redirect_uri', redirectUri);
      sessionStorage.setItem('oauth_provider', 'youtube');
      
      // Redirect to YouTube OAuth
      window.location.href = data.url;
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to start YouTube OAuth flow',
        variant: 'destructive',
      });
      setConnecting(false);
    }
  };

  const handleConnectThreads = async () => {
    if (!currentWorkspace || !user) return;

    setConnecting(true);
    try {
      const redirectUri = `${window.location.origin}/accounts`;
      
      const { data, error } = await supabase.functions.invoke('oauth-threads-start', {
        body: {
          workspace_id: currentWorkspace.id,
          redirect_uri: redirectUri,
          user_id: user.id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      // Store state in sessionStorage for callback
      sessionStorage.setItem('threads_oauth_state', data.state);
      sessionStorage.setItem('threads_oauth_redirect_uri', redirectUri);
      sessionStorage.setItem('oauth_provider', 'threads');
      
      // Redirect to Threads OAuth
      window.location.href = data.url;
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to start Threads OAuth flow',
        variant: 'destructive',
      });
      setConnecting(false);
    }
  };

  useEffect(() => {
    const handleOAuthCallback = async () => {
      const urlParams = new URLSearchParams(window.location.search);
      const code = urlParams.get('code');
      const state = urlParams.get('state');
      const oauthProvider = sessionStorage.getItem('oauth_provider');

      // Handle Snapchat OAuth callback (from URL redirect)
      const snapchatSuccess = urlParams.get('snapchat_success');
      const youtubeSuccess = urlParams.get('youtube_success');
      const threadsSuccess = urlParams.get('threads_success');
      const displayName = urlParams.get('display_name');
      const oauthError = urlParams.get('error');
      const provider = urlParams.get('provider');
      
      // Handle Threads OAuth callback (from URL redirect)
      if (threadsSuccess === 'true' && displayName) {
        window.history.replaceState({}, '', '/accounts');
        toast({
          title: 'Success',
          description: `Threads account "${displayName}" connected successfully`,
        });
        fetchAccounts();
        return;
      }
      
      if (oauthError && provider === 'threads') {
        window.history.replaceState({}, '', '/accounts');
        toast({
          title: 'Connection Failed',
          description: oauthError || 'Failed to connect Threads account',
          variant: 'destructive',
        });
        return;
      }
      
      // Handle YouTube OAuth callback (from URL redirect)
      if (youtubeSuccess === 'true' && displayName) {
        window.history.replaceState({}, '', '/accounts');
        toast({
          title: 'Success',
          description: `YouTube channel "${displayName}" connected successfully`,
        });
        fetchAccounts();
        return;
      }
      
      if (oauthError && provider === 'youtube') {
        window.history.replaceState({}, '', '/accounts');
        toast({
          title: 'Connection Failed',
          description: oauthError || 'Failed to connect YouTube account',
          variant: 'destructive',
        });
        return;
      }
      
      if (snapchatSuccess === 'true' && displayName) {
        window.history.replaceState({}, '', '/accounts');
        toast({
          title: 'Success',
          description: `Snapchat account "${displayName}" connected successfully`,
        });
        fetchAccounts();
        return;
      }
      
      if (oauthError && provider === 'snapchat') {
        window.history.replaceState({}, '', '/accounts');
        toast({
          title: 'Connection Failed',
          description: oauthError || 'Failed to connect Snapchat account',
          variant: 'destructive',
        });
        return;
      }

      // Handle Twitter OAuth callback
      if (code && state && oauthProvider === 'twitter') {
        const redirectUri = sessionStorage.getItem('twitter_oauth_redirect_uri');
        
        // Clear URL params
        window.history.replaceState({}, '', '/accounts');
        sessionStorage.removeItem('twitter_oauth_state');
        sessionStorage.removeItem('twitter_oauth_redirect_uri');
        sessionStorage.removeItem('oauth_provider');

        setConnecting(true);
        try {
          const { data, error } = await supabase.functions.invoke('oauth-twitter-callback', {
            body: { code, state, redirect_uri: redirectUri },
          });

          if (error) throw error;
          if (data?.error) throw new Error(data.error);

          toast({
            title: 'Success',
            description: `X account "${data.display_name}" connected successfully`,
          });

          fetchAccounts();
        } catch (error: any) {
          toast({
            title: 'Connection Failed',
            description: error.message || 'Failed to connect X account',
            variant: 'destructive',
          });
        } finally {
          setConnecting(false);
        }
        return;
      }

      // Handle TikTok OAuth callback
      if (code && state && oauthProvider === 'tiktok') {
        const redirectUri = sessionStorage.getItem('tiktok_oauth_redirect_uri');
        
        // Clear URL params
        window.history.replaceState({}, '', '/accounts');
        sessionStorage.removeItem('tiktok_oauth_state');
        sessionStorage.removeItem('tiktok_oauth_redirect_uri');
        sessionStorage.removeItem('oauth_provider');

        setConnecting(true);
        try {
          const { data, error } = await supabase.functions.invoke('oauth-tiktok-callback', {
            body: { code, state, redirect_uri: redirectUri },
          });

          if (error) throw error;
          if (data?.error) throw new Error(data.error);

          toast({
            title: 'Success',
            description: `TikTok account "${data.display_name}" connected successfully`,
          });

          fetchAccounts();
        } catch (error: any) {
          toast({
            title: 'Connection Failed',
            description: error.message || 'Failed to connect TikTok account',
            variant: 'destructive',
          });
        } finally {
          setConnecting(false);
        }
        return;
      }

      // Handle LinkedIn OAuth callback
      if (code && state && oauthProvider === 'linkedin') {
        const redirectUri = sessionStorage.getItem('linkedin_oauth_redirect_uri');
        
        // Clear URL params
        window.history.replaceState({}, '', '/accounts');
        sessionStorage.removeItem('linkedin_oauth_redirect_uri');
        sessionStorage.removeItem('oauth_provider');

        setConnecting(true);
        try {
          const { data, error } = await supabase.functions.invoke('oauth-linkedin-callback', {
            body: { code, state, redirect_uri: redirectUri },
          });

          if (error) throw error;
          if (data?.error) throw new Error(data.error);

          toast({
            title: 'Success',
            description: `LinkedIn account "${data.display_name}" connected successfully`,
          });

          fetchAccounts();
        } catch (error: any) {
          toast({
            title: 'Connection Failed',
            description: error.message || 'Failed to connect LinkedIn account',
            variant: 'destructive',
          });
        } finally {
          setConnecting(false);
        }
        return;
      }

      // Handle Meta OAuth callback
      const storedState = sessionStorage.getItem('meta_oauth_state');
      const redirectUri = sessionStorage.getItem('meta_oauth_redirect_uri');

      if (code && state && storedState === state && redirectUri) {
        // Clear URL params
        window.history.replaceState({}, '', '/accounts');
        sessionStorage.removeItem('meta_oauth_state');
        sessionStorage.removeItem('meta_oauth_redirect_uri');
        sessionStorage.removeItem('oauth_provider');

        setConnecting(true);
        try {
          const { data, error } = await supabase.functions.invoke('oauth-meta-callback', {
            body: { code, state, redirect_uri: redirectUri },
          });

          if (error) throw error;
          if (data?.error) throw new Error(data.error);

          toast({
            title: 'Success',
            description: data.message || 'Account connected successfully',
          });

          fetchAccounts();
        } catch (error: any) {
          toast({
            title: 'Connection Failed',
            description: error.message || 'Failed to connect account',
            variant: 'destructive',
          });
        } finally {
          setConnecting(false);
        }
      }
    };

    handleOAuthCallback();
  }, []);

  return (
    <AppLayout 
      title="Connected Accounts"
      breadcrumbs={[{ label: 'Accounts' }]}
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Connected Accounts</h1>
            <p className="text-muted-foreground">
              Manage your social media connections
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canManage && selectedAccounts.size > 0 && (
              <Button
                variant="destructive"
                onClick={handleDeleteSelected}
                disabled={isDeleting}
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete ({selectedAccounts.size})
                  </>
                )}
              </Button>
            )}
            {canManage && (
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button className="gradient-primary border-0">
                  <Plus className="mr-2 h-4 w-4" />
                  Connect Account
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Connect Social Account</DialogTitle>
                  <DialogDescription>
                    Choose a platform to connect
                  </DialogDescription>
                </DialogHeader>
                
                {!selectedPlatform ? (
                  <div className="grid grid-cols-2 gap-3 py-4">
                    {platforms.map(({ platform, available }) => {
                      const Icon = platformIcons[platform];
                      const config = PLATFORM_CONFIG[platform];
                      return (
                        <button
                          key={platform}
                          onClick={() => available && setSelectedPlatform(platform)}
                          disabled={!available}
                          className={`flex flex-col items-center gap-2 p-4 rounded-lg border transition-colors ${
                            available 
                              ? 'hover:border-primary hover:bg-primary/5 cursor-pointer' 
                              : 'opacity-50 cursor-not-allowed'
                          }`}
                        >
                          <div className={`p-2 rounded-lg ${config.bgClass}`}>
                            <Icon className="h-6 w-6 text-white" />
                          </div>
                          <span className="text-sm font-medium">{config.name}</span>
                          {!available && (
                            <Badge variant="secondary" className="text-xs">Coming Soon</Badge>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : selectedPlatform === 'FACEBOOK' || selectedPlatform === 'INSTAGRAM' ? (
                  <div className="space-y-4 py-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedPlatform(null)}
                    >
                      ← Back
                    </Button>
                    <div className="text-center space-y-4">
                      <div className={`mx-auto w-16 h-16 rounded-xl ${PLATFORM_CONFIG[selectedPlatform].bgClass} flex items-center justify-center`}>
                        {selectedPlatform === 'FACEBOOK' ? (
                          <Facebook className="h-8 w-8 text-white" />
                        ) : (
                          <Instagram className="h-8 w-8 text-white" />
                        )}
                      </div>
                      <div>
                        <h3 className="font-semibold">Connect {PLATFORM_CONFIG[selectedPlatform].name}</h3>
                        <p className="text-sm text-muted-foreground mt-1">
                          {selectedPlatform === 'FACEBOOK' 
                            ? 'Connect your Facebook Page to publish posts directly.'
                            : 'Connect your Instagram Professional account linked to a Facebook Page.'}
                        </p>
                      </div>
                      <div className="bg-muted/50 rounded-lg p-3 text-sm text-left space-y-2">
                        <p className="font-medium">Requirements:</p>
                        <ul className="list-disc list-inside text-muted-foreground space-y-1">
                          {selectedPlatform === 'FACEBOOK' ? (
                            <>
                              <li>A Facebook Page you manage</li>
                              <li>Page admin access</li>
                            </>
                          ) : (
                            <>
                              <li>An Instagram Professional account</li>
                              <li>Connected to a Facebook Page</li>
                              <li>Admin access to the linked Page</li>
                            </>
                          )}
                        </ul>
                      </div>
                      <Button
                        onClick={() => handleConnectMeta(selectedPlatform)}
                        disabled={connecting}
                        className="w-full"
                      >
                        {connecting ? (
                          <>
                            <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                            Connecting...
                          </>
                        ) : (
                          'Continue with Facebook'
                        )}
                      </Button>
                      <p className="text-xs text-muted-foreground">
                        You'll be redirected to Facebook to authorize access
                      </p>
                    </div>
                  </div>
                ) : selectedPlatform === 'TELEGRAM' ? (
                  <div className="space-y-4 py-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSelectedPlatform(null);
                        setTelegramVerified(false);
                        setTelegramChannelInfo(null);
                        setTelegramChannelUsername('');
                      }}
                    >
                      ← Back
                    </Button>

                    {/* Instructions */}
                    <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg p-4 space-y-3">
                      <h4 className="font-semibold text-blue-800 dark:text-blue-200 flex items-center gap-2">
                        <Send className="h-4 w-4" />
                        Steps to Connect Telegram Channel
                      </h4>
                      <ol className="text-sm text-blue-700 dark:text-blue-300 space-y-2 list-decimal list-inside">
                        <li>Search for <strong>@postili_bot</strong> on Telegram</li>
                        <li>Add the bot as <strong>Admin</strong> to your channel</li>
                        <li>Grant it <strong>"Post Messages"</strong> permission</li>
                        <li>Enter your channel name below to verify</li>
                      </ol>
                    </div>

                    {/* Channel Username Input */}
                    <div className="space-y-2">
                      <Label htmlFor="channel-username">Channel Name</Label>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">@</span>
                          <Input
                            id="channel-username"
                            placeholder="channelname"
                            value={telegramChannelUsername}
                            onChange={(e) => {
                              setTelegramChannelUsername(e.target.value.replace('@', ''));
                              setTelegramVerified(false);
                              setTelegramChannelInfo(null);
                            }}
                            className="pl-8"
                            dir="ltr"
                          />
                        </div>
                        <Button
                          variant="outline"
                          onClick={handleVerifyTelegramChannel}
                          disabled={!telegramChannelUsername || telegramVerifying}
                        >
                          {telegramVerifying ? (
                            <RefreshCw className="h-4 w-4 animate-spin" />
                          ) : telegramVerified ? (
                            <CheckCircle2 className="h-4 w-4 text-green-600" />
                          ) : (
                            'Verify'
                          )}
                        </Button>
                      </div>
                      {telegramVerified && telegramChannelInfo && (
                        <div className="bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 rounded-lg p-3">
                          <p className="text-sm text-green-700 dark:text-green-300 flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>
                              <strong>{telegramChannelInfo.title}</strong>
                              <span className="text-xs block text-green-600">Bot @{telegramChannelInfo.bot_username} added as admin ✓</span>
                            </span>
                          </p>
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Example: @mychannel or mychannel
                      </p>
                    </div>

                    <Button
                      onClick={handleConnectTelegram}
                      disabled={!telegramChannelUsername || !telegramVerified || connecting}
                      className="w-full"
                    >
                      {connecting ? (
                        <>
                          <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                          Connecting...
                        </>
                      ) : (
                        <>
                          <Send className="mr-2 h-4 w-4" />
                          Connect Channel
                        </>
                      )}
                    </Button>
                  </div>
                ) : selectedPlatform === 'LINKEDIN' ? (
                  <div className="space-y-4 py-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedPlatform(null)}
                    >
                      ← Back
                    </Button>
                    <div className="text-center space-y-4">
                      <div className={`mx-auto w-16 h-16 rounded-xl ${PLATFORM_CONFIG.LINKEDIN.bgClass} flex items-center justify-center`}>
                        <Linkedin className="h-8 w-8 text-white" />
                      </div>
                      <div>
                        <h3 className="font-semibold">Connect LinkedIn</h3>
                        <p className="text-sm text-muted-foreground mt-1">
                          Connect your LinkedIn profile to share posts.
                        </p>
                      </div>
                      <div className="bg-muted/50 rounded-lg p-3 text-sm text-left space-y-2">
                        <p className="font-medium">Requirements:</p>
                        <ul className="list-disc list-inside text-muted-foreground space-y-1">
                          <li>A LinkedIn profile</li>
                          <li>Permission to share posts</li>
                        </ul>
                      </div>
                      <Button
                        onClick={handleConnectLinkedIn}
                        disabled={connecting}
                        className="w-full"
                      >
                        {connecting ? (
                          <>
                            <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                            Connecting...
                          </>
                        ) : (
                          'Continue with LinkedIn'
                        )}
                      </Button>
                      <p className="text-xs text-muted-foreground">
                        You'll be redirected to LinkedIn to authorize access
                      </p>
                    </div>
                  </div>
                ) : selectedPlatform === 'TIKTOK' ? (
                  <div className="space-y-4 py-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedPlatform(null)}
                    >
                      ← Back
                    </Button>
                    <div className="text-center space-y-4">
                      <div className={`mx-auto w-16 h-16 rounded-xl ${PLATFORM_CONFIG.TIKTOK.bgClass} flex items-center justify-center`}>
                        <Music className="h-8 w-8 text-white" />
                      </div>
                      <div>
                        <h3 className="font-semibold">Connect TikTok</h3>
                        <p className="text-sm text-muted-foreground mt-1">
                          Connect your TikTok account to publish videos.
                        </p>
                      </div>
                      <div className="bg-muted/50 rounded-lg p-3 text-sm text-left space-y-2">
                        <p className="font-medium">Requirements:</p>
                        <ul className="list-disc list-inside text-muted-foreground space-y-1">
                          <li>A TikTok account</li>
                          <li>Permission to publish content</li>
                        </ul>
                      </div>
                      <Button
                        onClick={handleConnectTikTok}
                        disabled={connecting}
                        className="w-full"
                      >
                        {connecting ? (
                          <>
                            <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                            Connecting...
                          </>
                        ) : (
                          'Continue with TikTok'
                        )}
                      </Button>
                      <p className="text-xs text-muted-foreground">
                        You'll be redirected to TikTok to authorize access
                      </p>
                    </div>
                  </div>
                ) : selectedPlatform === 'TWITTER' ? (
                  <div className="space-y-4 py-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedPlatform(null)}
                    >
                      ← Back
                    </Button>
                    <div className="text-center space-y-4">
                      <div className={`mx-auto w-16 h-16 rounded-xl ${PLATFORM_CONFIG.TWITTER.bgClass} flex items-center justify-center`}>
                        <Twitter className="h-8 w-8 text-white" />
                      </div>
                      <div>
                        <h3 className="font-semibold">Connect X (Twitter)</h3>
                        <p className="text-sm text-muted-foreground mt-1">
                          Adds X to this workspace so you can publish posts.
                        </p>
                      </div>
                      <Button
                        onClick={handleConnectTwitter}
                        disabled={connecting}
                        className="w-full"
                      >
                        {connecting ? (
                          <>
                            <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                            Connecting...
                          </>
                        ) : (
                          'Add X to Workspace'
                        )}
                      </Button>
                    </div>
                  </div>
                ) : selectedPlatform === 'SNAPCHAT' ? (
                  <div className="space-y-4 py-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedPlatform(null)}
                    >
                      ← Back
                    </Button>
                    <div className="text-center space-y-4">
                      <div className={`mx-auto w-16 h-16 rounded-xl ${PLATFORM_CONFIG.SNAPCHAT.bgClass} flex items-center justify-center`}>
                        <Ghost className="h-8 w-8 text-black" />
                      </div>
                      <div>
                        <h3 className="font-semibold">Connect Snapchat</h3>
                        <p className="text-sm text-muted-foreground mt-1">
                          Connect your Snapchat account to share content to your Story.
                        </p>
                      </div>
                      
                      {/* Snap Kit Login Kit explanation */}
                      <div className="bg-yellow-50 dark:bg-yellow-950/30 border border-yellow-200 dark:border-yellow-800 rounded-lg p-3 text-sm text-left space-y-2">
                        <h4 className="font-semibold text-yellow-800 dark:text-yellow-200 flex items-center gap-2">
                          <Ghost className="h-4 w-4" />
                          Powered by Snap Kit
                        </h4>
                        <p className="text-yellow-700 dark:text-yellow-300 text-xs">
                          Postili uses Snapchat Login Kit to securely authenticate your account and Creative Kit to share content to your Story.
                        </p>
                      </div>
                      
                      <div className="bg-muted/50 rounded-lg p-3 text-sm text-left space-y-2">
                        <p className="font-medium">What you can do:</p>
                        <ul className="list-disc list-inside text-muted-foreground space-y-1">
                          <li>Share photos and videos to your Story</li>
                          <li>Schedule content in advance</li>
                          <li>Manage your Snapchat content alongside other platforms</li>
                        </ul>
                      </div>
                      
                      <div className="bg-muted/50 rounded-lg p-3 text-sm text-left space-y-2">
                        <p className="font-medium">Permissions we request:</p>
                        <ul className="list-disc list-inside text-muted-foreground space-y-1">
                          <li>Display Name - to show your account name</li>
                          <li>User ID - to identify your account</li>
                        </ul>
                      </div>
                      
                      <Button
                        onClick={handleConnectSnapchat}
                        disabled={connecting}
                        className="w-full bg-[hsl(50,100%,50%)] hover:bg-[hsl(50,100%,45%)] text-black"
                      >
                        {connecting ? (
                          <>
                            <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                            Connecting...
                          </>
                        ) : (
                          <>
                            <Ghost className="mr-2 h-4 w-4" />
                            Continue with Snapchat
                          </>
                        )}
                      </Button>
                      <p className="text-xs text-muted-foreground">
                        You'll be redirected to Snapchat to authorize access. Your credentials are never stored.
                      </p>
                    </div>
                  </div>
                ) : selectedPlatform === 'YOUTUBE' ? (
                  <div className="space-y-4 py-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedPlatform(null)}
                    >
                      ← Back
                    </Button>
                    <div className="text-center space-y-4">
                      <div className={`mx-auto w-16 h-16 rounded-xl ${PLATFORM_CONFIG.YOUTUBE.bgClass} flex items-center justify-center`}>
                        <Youtube className="h-8 w-8 text-white" />
                      </div>
                      <div>
                        <h3 className="font-semibold">Connect YouTube</h3>
                        <p className="text-sm text-muted-foreground mt-1">
                          Connect your YouTube channel to upload videos and Shorts.
                        </p>
                      </div>
                      <div className="bg-muted/50 rounded-lg p-3 text-sm text-left space-y-2">
                        <p className="font-medium">Requirements:</p>
                        <ul className="list-disc list-inside text-muted-foreground space-y-1">
                          <li>A YouTube channel</li>
                          <li>Google account with channel access</li>
                        </ul>
                      </div>
                      <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg p-3 text-sm text-left">
                        <p className="text-blue-700 dark:text-blue-300">
                          <strong>Shorts:</strong> Videos under 60 seconds will automatically be uploaded as YouTube Shorts.
                        </p>
                      </div>
                      <Button
                        onClick={handleConnectYouTube}
                        disabled={connecting}
                        className="w-full"
                      >
                        {connecting ? (
                          <>
                            <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                            Connecting...
                          </>
                        ) : (
                          'Continue with Google'
                        )}
                      </Button>
                      <p className="text-xs text-muted-foreground">
                        You'll be redirected to Google to authorize access
                      </p>
                    </div>
                  </div>
                ) : selectedPlatform === 'THREADS' ? (
                  <div className="space-y-4 py-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedPlatform(null)}
                    >
                      ← Back
                    </Button>
                    <div className="text-center space-y-4">
                      <div className={`mx-auto w-16 h-16 rounded-xl ${PLATFORM_CONFIG.THREADS.bgClass} flex items-center justify-center`}>
                        <AtSign className="h-8 w-8 text-white" />
                      </div>
                      <div>
                        <h3 className="font-semibold">Connect Threads</h3>
                        <p className="text-sm text-muted-foreground mt-1">
                          Connect your Threads account to publish posts.
                        </p>
                      </div>
                      <Button
                        onClick={handleConnectThreads}
                        disabled={connecting}
                        className="w-full"
                      >
                        {connecting ? (
                          <>
                            <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                            Connecting...
                          </>
                        ) : (
                          'Continue with Threads'
                        )}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </DialogContent>
            </Dialog>
            )}
          </div>
        </div>

        {/* Connected Accounts */}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="animate-pulse">
                <CardContent className="p-6">
                  <div className="h-20 bg-muted rounded" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : accounts.length === 0 ? (
          <Card className="shadow-card">
            <CardContent className="flex flex-col items-center justify-center py-12">
              <div className="p-4 rounded-full bg-muted mb-4">
                <Plus className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-semibold mb-2">No accounts connected</h3>
              <p className="text-muted-foreground text-center mb-4">
                Connect your social media accounts to start publishing
              </p>
              {canManage && (
                <Button onClick={() => setDialogOpen(true)}>
                  <Plus className="mr-2 h-4 w-4" />
                  Connect Your First Account
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Select All Header */}
            {canManage && accounts.length > 1 && (
              <div className="flex items-center gap-2 mb-2">
                <Checkbox
                  id="select-all"
                  checked={selectedAccounts.size === accounts.length}
                  onCheckedChange={toggleSelectAll}
                />
                <Label htmlFor="select-all" className="text-sm cursor-pointer">
                  Select All ({accounts.length})
                </Label>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {accounts.map((account) => {
                const Icon = platformIcons[account.platform];
                const config = PLATFORM_CONFIG[account.platform];
                const status = statusConfig[account.status];
                const StatusIcon = status.icon;
                const isSelected = selectedAccounts.has(account.id);

                return (
                  <motion.div
                    key={account.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    <Card className={`shadow-card hover:shadow-elevated transition-shadow ${isSelected ? 'ring-2 ring-primary' : ''}`}>
                      <CardContent className="p-6">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            {canManage && (
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => toggleSelectAccount(account.id)}
                              />
                            )}
                            <div className={`p-2.5 rounded-xl ${config.bgClass}`}>
                              <Icon className="h-5 w-5 text-white" />
                            </div>
                            <div>
                              <h3 className="font-semibold">{account.display_name}</h3>
                              <p className="text-sm text-muted-foreground">
                                {config.name}
                              </p>
                            </div>
                          </div>
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-muted-foreground hover:text-destructive"
                              onClick={() => handleDeleteAccount(account.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                        <div className="mt-4 flex items-center gap-2">
                          <StatusIcon className={`h-4 w-4 ${status.color}`} />
                          <span className={`text-sm ${status.color}`}>
                            {status.label}
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
