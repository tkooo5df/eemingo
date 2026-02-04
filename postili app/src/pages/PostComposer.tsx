import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Progress } from '@/components/ui/progress';
import { Facebook, Instagram, Linkedin, Send, Music, Twitter, Ghost, Youtube, AtSign, CalendarIcon, Loader2, CheckCircle2, Rocket, AlertCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useWorkspace } from '@/hooks/useWorkspace';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { MediaUpload } from '@/components/MediaUpload';
import { motion, AnimatePresence } from 'framer-motion';
import { TikTokPostSettings, DEFAULT_TIKTOK_SETTINGS, type TikTokSettings } from '@/components/TikTokPostSettings';
import { SnapchatPostSettings, DEFAULT_SNAPCHAT_SETTINGS, type SnapchatSettings } from '@/components/SnapchatPostSettings';
import type { Platform, SocialAccount } from '@/types/database';

interface UploadedMedia {
  id: string;
  url: string;
  path: string;
  type: 'IMAGE' | 'VIDEO';
}

const platformIcons: Record<Platform, React.ElementType> = {
  FACEBOOK: Facebook, INSTAGRAM: Instagram, LINKEDIN: Linkedin, TELEGRAM: Send, TIKTOK: Music, TWITTER: Twitter, SNAPCHAT: Ghost, YOUTUBE: Youtube, THREADS: AtSign,
};

export default function PostComposer() {
  const navigate = useNavigate();
  const { id: postId } = useParams<{ id: string }>();
  const isEditMode = Boolean(postId);
  const { currentWorkspace } = useWorkspace();
  const { user } = useAuth();
  const { toast } = useToast();
  
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [commentEnabledAccounts, setCommentEnabledAccounts] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [firstComment, setFirstComment] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [scheduledDate, setScheduledDate] = useState<Date>();
  const [scheduledTime, setScheduledTime] = useState('12:00');
  const [loading, setLoading] = useState(false);
  const [fetchingPost, setFetchingPost] = useState(isEditMode);
  const [publishProgress, setPublishProgress] = useState(0);
  const [publishStatus, setPublishStatus] = useState<'idle' | 'publishing' | 'success' | 'error'>('idle');
  const [uploadedMedia, setUploadedMedia] = useState<UploadedMedia[]>([]);
  const [existingPostStatus, setExistingPostStatus] = useState<string | null>(null);
  const [tiktokValidationErrors, setTiktokValidationErrors] = useState<string[]>([]);
  const [isTiktokValid, setIsTiktokValid] = useState(true);
  const [tiktokSettings, setTiktokSettings] = useState<TikTokSettings>(DEFAULT_TIKTOK_SETTINGS);
  const [snapchatValidationErrors, setSnapchatValidationErrors] = useState<string[]>([]);
  const [isSnapchatValid, setIsSnapchatValid] = useState(true);
  const [snapchatSettings, setSnapchatSettings] = useState<SnapchatSettings>(DEFAULT_SNAPCHAT_SETTINGS);

  // Check if TikTok account is selected
  const selectedTikTokAccount = useMemo(() => {
    return accounts.find(
      (acc) => acc.platform === 'TIKTOK' && selectedAccounts.includes(acc.id)
    );
  }, [accounts, selectedAccounts]);

  // Check if Snapchat account is selected
  const selectedSnapchatAccount = useMemo(() => {
    return accounts.find(
      (acc) => acc.platform === 'SNAPCHAT' && selectedAccounts.includes(acc.id)
    );
  }, [accounts, selectedAccounts]);

  // Check if media contains video (for TikTok duet/stitch options)
  const hasVideoMedia = useMemo(() => {
    return uploadedMedia.some(m => m.type === 'VIDEO');
  }, [uploadedMedia]);

  // TikTok validation handler
  const handleTikTokValidation = (isValid: boolean, errors: string[]) => {
    setIsTiktokValid(isValid);
    setTiktokValidationErrors(errors);
  };

  // Snapchat validation handler
  const handleSnapchatValidation = (isValid: boolean, errors: string[]) => {
    setIsSnapchatValid(isValid);
    setSnapchatValidationErrors(errors);
  };

  // Check if can publish (considering TikTok and Snapchat validation)
  const canPublish = useMemo(() => {
    if (selectedAccounts.length === 0) return false;
    if (selectedTikTokAccount && !isTiktokValid) return false;
    if (selectedSnapchatAccount && !isSnapchatValid) return false;
    return true;
  }, [selectedAccounts, selectedTikTokAccount, isTiktokValid, selectedSnapchatAccount, isSnapchatValid]);

  // Fetch social accounts
  useEffect(() => {
    if (!currentWorkspace) return;

    supabase
      .from('social_accounts_safe')
      .select('*')
      .eq('workspace_id', currentWorkspace.id)
      .eq('status', 'CONNECTED')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          console.error('Error fetching accounts:', error);
          setAccounts([]);
          return;
        }
        setAccounts((data || []) as SocialAccount[]);
      });
  }, [currentWorkspace]);

  // Fetch existing post data for edit mode
  useEffect(() => {
    if (!postId || !currentWorkspace) return;

    const fetchPost = async () => {
      setFetchingPost(true);
      try {
        // Fetch post data
        const { data: post, error: postError } = await supabase
          .from('posts')
          .select(`
            *,
            post_targets(
              id,
              platform,
              social_account_id,
              first_comment_override
            ),
            post_media(
              id,
              order_index,
              media_asset:media_assets(
                id,
                public_url,
                storage_path,
                type
              )
            )
          `)
          .eq('id', postId)
          .single();

        if (postError) {
          console.error('Error fetching post:', postError);
          toast({ title: 'Error', description: 'Post not found', variant: 'destructive' });
          navigate('/posts');
          return;
        }

        // Populate form fields
        setTitle(post.title || '');
        setCaption(post.default_caption || '');
        setFirstComment(post.first_comment || '');
        setLinkUrl(post.link_url || '');
        setExistingPostStatus(post.status);

        // Set scheduled date and time
        if (post.scheduled_at) {
          const date = new Date(post.scheduled_at);
          setScheduledDate(date);
          setScheduledTime(format(date, 'HH:mm'));
        }

        // Set selected accounts from post targets
        if (post.post_targets && post.post_targets.length > 0) {
          const accountIds = post.post_targets.map((t: any) => t.social_account_id);
          setSelectedAccounts(accountIds);
          
          // Set accounts with first comment enabled
          const commentAccounts = post.post_targets
            .filter((t: any) => t.first_comment_override)
            .map((t: any) => t.social_account_id);
          setCommentEnabledAccounts(commentAccounts);
        }

        // Set media
        if (post.post_media && post.post_media.length > 0) {
          const mediaItems = post.post_media
            .sort((a: any, b: any) => a.order_index - b.order_index)
            .map((pm: any) => ({
              id: pm.media_asset.id,
              url: pm.media_asset.public_url || pm.media_asset.storage_path,
              path: pm.media_asset.storage_path,
              type: pm.media_asset.type,
            }));
          setUploadedMedia(mediaItems);
        }
      } catch (error) {
        console.error('Error fetching post:', error);
        toast({ title: 'Error', description: 'An error occurred while loading the post', variant: 'destructive' });
      } finally {
        setFetchingPost(false);
      }
    };

    fetchPost();
  }, [postId, currentWorkspace, navigate, toast]);

  const simulateProgress = (targetProgress: number, duration: number = 1000) => {
    const startProgress = publishProgress;
    const startTime = Date.now();
    
    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const currentProgress = startProgress + (targetProgress - startProgress) * easeOut;
      
      setPublishProgress(currentProgress);
      
      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };
    
    requestAnimationFrame(animate);
  };

  const handleSubmit = async (mode: 'draft' | 'schedule' | 'now') => {
    console.log('[PostComposer] handleSubmit called with mode:', mode, 'isEditMode:', isEditMode);
    if (!currentWorkspace || !user) return;
    if (mode !== 'draft' && selectedAccounts.length === 0) {
      toast({ title: 'Error', description: 'Select at least one account', variant: 'destructive' });
      return;
    }

    // Validate schedule mode requires date
    if (mode === 'schedule' && !scheduledDate) {
      toast({ title: 'Error', description: 'Please select a date to schedule', variant: 'destructive' });
      return;
    }

    setLoading(true);
    setPublishStatus('publishing');
    setPublishProgress(0);

    try {
      // Step 1: Creating/Updating post (0-30%)
      simulateProgress(30, 500);
      
      let scheduledAt: string | null = null;
      let postStatus: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' = 'DRAFT';

      if (mode === 'schedule' && scheduledDate) {
        const [hours, minutes] = scheduledTime.split(':');
        const date = new Date(scheduledDate);
        date.setHours(parseInt(hours), parseInt(minutes));
        scheduledAt = date.toISOString();
        postStatus = 'SCHEDULED';
      } else if (mode === 'now') {
        scheduledAt = new Date().toISOString();
        postStatus = 'PUBLISHED';
      }

      let finalPostId: string;

      if (isEditMode && postId) {
        // UPDATE existing post
        console.log('[PostComposer] Updating post:', postId);
        const { error } = await supabase.from('posts').update({
          title: title || null,
          default_caption: caption,
          first_comment: firstComment || null,
          link_url: linkUrl || null,
          status: postStatus,
          scheduled_at: scheduledAt,
        }).eq('id', postId);

        if (error) throw error;
        finalPostId = postId;
        console.log('[PostComposer] Post updated:', finalPostId);

        // Delete old targets and jobs for update
        await supabase.from('publish_jobs')
          .delete()
          .in('post_target_id', 
            (await supabase.from('post_targets').select('id').eq('post_id', postId)).data?.map(t => t.id) || []
          );
        await supabase.from('post_targets').delete().eq('post_id', postId);
        await supabase.from('post_media').delete().eq('post_id', postId);
      } else {
        // CREATE new post
        console.log('[PostComposer] Creating post with status:', postStatus, 'scheduledAt:', scheduledAt);
        const { data: post, error } = await supabase.from('posts').insert({
          workspace_id: currentWorkspace.id,
          created_by: user.id,
          title: title || null,
          default_caption: caption,
          first_comment: firstComment || null,
          link_url: linkUrl || null,
          status: postStatus,
          scheduled_at: scheduledAt,
        }).select().single();

        if (error) throw error;
        finalPostId = post.id;
        console.log('[PostComposer] Post created:', finalPostId);
      }

      // Step 2: Linking media (30-50%)
      simulateProgress(50, 400);
      
      if (uploadedMedia.length > 0) {
        const postMediaRecords = uploadedMedia.map((item, index) => ({
          post_id: finalPostId,
          media_asset_id: item.id,
          order_index: index,
        }));
        
        const { error: mediaError } = await supabase.from('post_media').insert(postMediaRecords);
        if (mediaError) {
          console.error('[PostComposer] Error linking media:', mediaError);
        } else {
          console.log('[PostComposer] Media linked:', uploadedMedia.length);
        }
      }

      // Step 3: Creating targets (50-70%)
      simulateProgress(70, 400);

      if (mode !== 'draft' && selectedAccounts.length > 0) {
        const targets = selectedAccounts.map(accountId => {
          const account = accounts.find(a => a.id === accountId);
          const includeComment = commentEnabledAccounts.includes(accountId) && firstComment;
          
          // Add platform-specific settings
          const isTikTok = account?.platform === 'TIKTOK';
          const isSnapchat = account?.platform === 'SNAPCHAT';
          
          let targetSettings = null;
          if (isTikTok) {
            targetSettings = JSON.parse(JSON.stringify({ tiktok: tiktokSettings }));
          } else if (isSnapchat) {
            targetSettings = JSON.parse(JSON.stringify({ snapchat: snapchatSettings }));
          }
          
          return {
            post_id: finalPostId, 
            platform: account?.platform, 
            social_account_id: accountId,
            first_comment_override: includeComment ? firstComment : null,
            settings: targetSettings,
          };
        });
        const { error: targetsError } = await supabase.from('post_targets').insert(targets);
        if (targetsError) {
          console.error('[PostComposer] Error creating targets:', targetsError);
          throw targetsError;
        }
        console.log('[PostComposer] Targets created');

        // Step 4: Creating jobs (70-90%)
        simulateProgress(90, 400);

        const { data: createdTargets } = await supabase
          .from('post_targets')
          .select('id')
          .eq('post_id', finalPostId);

        console.log('[PostComposer] Found targets for jobs:', createdTargets?.length);

        if (createdTargets && createdTargets.length > 0) {
          const jobs = createdTargets.map(t => ({
            post_target_id: t.id,
            run_at: scheduledAt,
          }));
          const { error: jobsError } = await supabase.from('publish_jobs').insert(jobs);
          if (jobsError) {
            console.error('[PostComposer] Error creating jobs:', jobsError);
            throw jobsError;
          }
          console.log('[PostComposer] Jobs created');

          // Reflect queue state in UI immediately
          await supabase
            .from('post_targets')
            .update({ status: 'QUEUED' })
            .eq('post_id', finalPostId);

          // Step 5: Publishing (90-100%)
          if (mode === 'now') {
            simulateProgress(95, 300);
            
            const { error: workerError } = await supabase.functions.invoke('publish-worker');
            
            simulateProgress(100, 200);
            setPublishStatus('success');
            
            if (workerError) {
              console.error('Worker invocation error:', workerError);
              toast({ 
                title: 'Queued', 
                description: 'Post queued for publishing. It will be processed shortly.',
              });
            } else {
              toast({ title: 'Success', description: isEditMode ? 'Post updated and published!' : 'Post published successfully!' });
            }
            
            // Wait for animation then navigate
            setTimeout(() => navigate('/posts'), 1500);
            return;
          }
        }
      }

      // If scheduled within 30 minutes, trigger immediate media preparation
      if (mode === 'schedule' && scheduledAt) {
        const scheduledTime = new Date(scheduledAt).getTime();
        const now = Date.now();
        const thirtyMinutes = 30 * 60 * 1000;
        
        if (scheduledTime - now <= thirtyMinutes) {
          console.log('[PostComposer] Post scheduled within 30 min, triggering immediate media prep');
          supabase.functions.invoke('prepare-scheduled-media', {
            body: { post_id: finalPostId, immediate: true }
          }).catch(err => console.error('[PostComposer] Media prep error:', err));
        }
      }

      // Complete
      simulateProgress(100, 300);
      setPublishStatus('success');
      
      toast({ 
        title: 'Success', 
        description: isEditMode 
          ? (mode === 'draft' ? 'Post updated as draft' : 'Post updated and scheduled')
          : (mode === 'draft' ? 'Post saved as draft' : 'Post scheduled successfully')
      });
      
      setTimeout(() => navigate('/posts'), 1500);
    } catch (error: any) {
      setPublishStatus('error');
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
      setLoading(false);
      setPublishProgress(0);
      setPublishStatus('idle');
    }
  };

  // Show loading state while fetching post data
  if (fetchingPost) {
    return (
      <AppLayout title="Loading..." breadcrumbs={[{ label: 'Posts', href: '/posts' }, { label: 'Loading...' }]}>
        <div className="max-w-4xl mx-auto flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout 
      title={isEditMode ? "Edit Post" : "Create Post"} 
      breadcrumbs={[{ label: 'Posts', href: '/posts' }, { label: isEditMode ? 'Edit' : 'Create' }]}
    >
      <div className="max-w-4xl mx-auto space-y-6">
        <h1 className="text-2xl font-bold">{isEditMode ? 'Edit Post' : 'Create New Post'}</h1>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            <Card className="shadow-card">
              <CardHeader><CardTitle>Content</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Title (optional)</Label>
                  <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Post title" />
                </div>
                <div>
                  <Label>Caption</Label>
                  <Textarea value={caption} onChange={e => setCaption(e.target.value)} placeholder="What do you want to share?" rows={6} />
                </div>
                <div>
                  <Label>First Comment (optional)</Label>
                  <Textarea value={firstComment} onChange={e => setFirstComment(e.target.value)} placeholder="Add a first comment..." rows={2} />
                </div>
                
                {firstComment && selectedAccounts.length > 0 && (
                  <div className="p-3 rounded-lg border border-dashed border-primary/50 bg-primary/5 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">💬 Enable First Comment</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Select platforms where you want to post the first comment
                    </p>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {selectedAccounts.map(accountId => {
                        const account = accounts.find(a => a.id === accountId);
                        if (!account) return null;
                        const Icon = platformIcons[account.platform];
                        return (
                          <label key={`comment-${accountId}`} className="flex items-center gap-2 px-3 py-1.5 rounded-full border hover:bg-muted cursor-pointer text-sm">
                            <Checkbox 
                              checked={commentEnabledAccounts.includes(accountId)} 
                              onCheckedChange={checked => 
                                setCommentEnabledAccounts(prev => 
                                  checked ? [...prev, accountId] : prev.filter(id => id !== accountId)
                                )
                              } 
                              className="h-3.5 w-3.5"
                            />
                            <Icon className="h-3.5 w-3.5" />
                            <span>{account.display_name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
                
                <div>
                  <Label>Link (optional)</Label>
                  <Input value={linkUrl} onChange={e => setLinkUrl(e.target.value)} placeholder="https://..." />
                </div>
                
                {currentWorkspace && (
                  <div>
                    <Label>Media (images/videos)</Label>
                    <div className="mt-2">
                      <MediaUpload
                        workspaceId={currentWorkspace.id}
                        media={uploadedMedia}
                        onMediaChange={setUploadedMedia}
                        maxMedia={10}
                      />
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card className="shadow-card">
              <CardHeader><CardTitle>Publish To</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {accounts.length === 0 ? (
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">
                      No connected accounts in{' '}
                      <span className="font-medium text-foreground">{currentWorkspace?.name}</span>.
                    </p>
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto p-0 text-sm"
                      onClick={() => navigate('/accounts')}
                    >
                      Connect an account
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      If you connected accounts in another workspace, switch workspace from the sidebar.
                    </p>
                  </div>
                ) : accounts.map(account => {
                  const Icon = platformIcons[account.platform];
                  return (
                    <label key={account.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted cursor-pointer">
                      <Checkbox checked={selectedAccounts.includes(account.id)} onCheckedChange={checked => {
                        if (checked) {
                          setSelectedAccounts(prev => [...prev, account.id]);
                          if (firstComment) {
                            setCommentEnabledAccounts(prev => [...prev, account.id]);
                          }
                        } else {
                          setSelectedAccounts(prev => prev.filter(id => id !== account.id));
                          setCommentEnabledAccounts(prev => prev.filter(id => id !== account.id));
                        }
                      }} />
                      <Icon className="h-4 w-4" />
                      <span className="text-sm">{account.display_name}</span>
                    </label>
                  );
                })}
              </CardContent>
            </Card>

            {/* TikTok Settings - Show when TikTok account is selected */}
            {selectedTikTokAccount && (
              <TikTokPostSettings
                accountId={selectedTikTokAccount.id}
                settings={tiktokSettings}
                onSettingsChange={setTiktokSettings}
                hasVideo={hasVideoMedia}
                onValidationChange={handleTikTokValidation}
              />
            )}

            {/* Snapchat Settings - Show when Snapchat account is selected */}
            {selectedSnapchatAccount && (
              <SnapchatPostSettings
                accountId={selectedSnapchatAccount.id}
                settings={snapchatSettings}
                onSettingsChange={setSnapchatSettings}
                onValidationChange={handleSnapchatValidation}
              />
            )}

            <Card className="shadow-card">
              <CardHeader><CardTitle>Schedule</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start", !scheduledDate && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {scheduledDate ? format(scheduledDate, "PPP") : "Pick a date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={scheduledDate} onSelect={setScheduledDate} /></PopoverContent>
                </Popover>
                <Input type="time" value={scheduledTime} onChange={e => setScheduledTime(e.target.value)} />
              </CardContent>
            </Card>

            <div className="space-y-2">
              {/* Publishing Progress Overlay */}
              <AnimatePresence>
                {publishStatus !== 'idle' && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="bg-card border rounded-lg p-4 space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      {publishStatus === 'success' ? (
                        <motion.div
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                        >
                          <CheckCircle2 className="h-6 w-6 text-green-500" />
                        </motion.div>
                      ) : (
                        <motion.div
                          animate={{ rotate: 360 }}
                          transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                        >
                          <Rocket className="h-6 w-6 text-primary" />
                        </motion.div>
                      )}
                      <div className="flex-1">
                        <p className="text-sm font-medium">
                          {publishStatus === 'success' ? 'Done!' : 'Publishing...'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {publishStatus === 'success' 
                            ? 'Redirecting...' 
                            : `${Math.round(publishProgress)}% complete`}
                        </p>
                      </div>
                    </div>
                    <div className="relative h-2 bg-muted rounded-full overflow-hidden">
                      <motion.div
                        className="absolute inset-y-0 left-0 bg-primary rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${publishProgress}%` }}
                        transition={{ duration: 0.3, ease: 'easeOut' }}
                      />
                      {publishStatus === 'publishing' && (
                        <motion.div
                          animate={{ x: ['-100%', '300%'] }}
                          transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
                          className="absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                        />
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {publishStatus === 'idle' && (
                <>
                  <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                    <Button 
                      onClick={() => handleSubmit('now')} 
                      className="w-full gradient-primary border-0" 
                      disabled={loading || !canPublish}
                    >
                      {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Rocket className="mr-2 h-4 w-4" />}
                      {isEditMode ? 'Update & Publish' : 'Publish Now'}
                    </Button>
                  </motion.div>
                  <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                    <Button 
                      onClick={() => handleSubmit('schedule')} 
                      className="w-full" 
                      variant="secondary"
                      disabled={loading || !canPublish || !scheduledDate}
                    >
                      {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CalendarIcon className="mr-2 h-4 w-4" />}
                      {isEditMode ? 'Update Schedule' : 'Schedule Post'}
                    </Button>
                  </motion.div>
                  {selectedAccounts.length === 0 && accounts.length > 0 && (
                    <p className="text-xs text-muted-foreground text-center">
                      Select at least one account to publish
                    </p>
                  )}
                  {selectedTikTokAccount && !isTiktokValid && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="text-xs text-destructive text-center space-y-1"
                    >
                      {tiktokValidationErrors.map((err, i) => (
                        <p key={i} className="flex items-center justify-center gap-1">
                          <AlertCircle className="h-3 w-3" />
                          {err}
                        </p>
                      ))}
                    </motion.div>
                  )}
                  {!scheduledDate && selectedAccounts.length > 0 && canPublish && (
                    <motion.p 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="text-xs text-amber-500 text-center flex items-center justify-center gap-1"
                    >
                      <CalendarIcon className="h-3 w-3" />
                      Select a date to schedule
                    </motion.p>
                  )}
                  <Button 
                    onClick={() => handleSubmit('draft')} 
                    variant="outline" 
                    className="w-full" 
                    disabled={loading}
                  >
                    {isEditMode ? 'Save Changes' : 'Save as Draft'}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
