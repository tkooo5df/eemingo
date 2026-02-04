import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
  Edit,
  Calendar,
  Clock,
  Link as LinkIcon,
  MessageSquare,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';
import { motion } from 'framer-motion';
import type { Post, PostTarget, SocialAccount, PostStatus, Platform, TargetStatus } from '@/types/database';

const platformIcons: Record<Platform, React.ElementType> = {
  FACEBOOK: Facebook, INSTAGRAM: Instagram, LINKEDIN: Linkedin, TELEGRAM: Send, TIKTOK: Music, TWITTER: Twitter, SNAPCHAT: Ghost, YOUTUBE: Youtube, THREADS: AtSign,
};

const statusConfig: Record<PostStatus, { label: string; className: string }> = {
  DRAFT: { label: 'Draft', className: 'bg-muted text-muted-foreground' },
  SCHEDULED: { label: 'Scheduled', className: 'bg-primary/10 text-primary' },
  PUBLISHED: { label: 'Published', className: 'bg-success/10 text-success' },
  PARTIALLY_PUBLISHED: { label: 'Partial', className: 'bg-warning/10 text-warning' },
  FAILED: { label: 'Failed', className: 'bg-destructive/10 text-destructive' },
};

const targetStatusConfig: Record<TargetStatus, { icon: React.ElementType; color: string }> = {
  PENDING: { icon: Clock, color: 'text-muted-foreground' },
  QUEUED: { icon: Clock, color: 'text-primary' },
  PUBLISHED: { icon: CheckCircle2, color: 'text-success' },
  FAILED: { icon: AlertTriangle, color: 'text-destructive' },
};

interface PostWithTargets extends Post {
  post_targets: (PostTarget & { social_account: SocialAccount })[];
}

export default function PostDetail() {
  const { id } = useParams<{ id: string }>();
  const [post, setPost] = useState<PostWithTargets | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    fetchPost();
  }, [id]);

  const fetchPost = async () => {
    try {
      const { data, error } = await supabase
        .from('posts')
        .select(`
          *,
          post_targets(
            *,
            social_account:social_accounts(*)
          )
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      setPost(data as unknown as PostWithTargets);
    } catch (error) {
      console.error('Error fetching post:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <AppLayout title="Loading...">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="h-8 w-48 bg-muted rounded animate-pulse" />
          <Card className="animate-pulse">
            <CardContent className="p-6">
              <div className="h-40 bg-muted rounded" />
            </CardContent>
          </Card>
        </div>
      </AppLayout>
    );
  }

  if (!post) {
    return (
      <AppLayout title="Post Not Found">
        <div className="text-center py-12">
          <h2 className="text-2xl font-bold mb-4">Post not found</h2>
          <Button asChild>
            <Link to="/posts">Back to Posts</Link>
          </Button>
        </div>
      </AppLayout>
    );
  }

  const status = statusConfig[post.status];

  return (
    <AppLayout 
      title={post.title || 'Post Details'}
      breadcrumbs={[{ label: 'Posts', href: '/posts' }, { label: post.title || 'Post Details' }]}
    >
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Button variant="ghost" asChild>
            <Link to="/posts">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Posts
            </Link>
          </Button>
          <Button asChild>
            <Link to={`/posts/${post.id}/edit`}>
              <Edit className="mr-2 h-4 w-4" />
              Edit Post
            </Link>
          </Button>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Card className="shadow-card">
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="text-2xl">
                    {post.title || 'Untitled Post'}
                  </CardTitle>
                  <div className="flex items-center gap-2 mt-2">
                    <Badge className={status.className}>{status.label}</Badge>
                    <span className="text-sm text-muted-foreground">
                      Created {format(new Date(post.created_at), 'MMM d, yyyy')}
                    </span>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Caption */}
              <div>
                <h3 className="font-semibold mb-2">Caption</h3>
                <p className="text-muted-foreground whitespace-pre-wrap">
                  {post.default_caption || 'No caption'}
                </p>
              </div>

              {/* First Comment */}
              {post.first_comment && (
                <div>
                  <h3 className="font-semibold mb-2 flex items-center gap-2">
                    <MessageSquare className="h-4 w-4" />
                    First Comment
                  </h3>
                  <p className="text-muted-foreground whitespace-pre-wrap">
                    {post.first_comment}
                  </p>
                </div>
              )}

              {/* Link */}
              {post.link_url && (
                <div>
                  <h3 className="font-semibold mb-2 flex items-center gap-2">
                    <LinkIcon className="h-4 w-4" />
                    Link
                  </h3>
                  <a
                    href={post.link_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    {post.link_url}
                  </a>
                </div>
              )}

              {/* Schedule */}
              {post.scheduled_at && (
                <div>
                  <h3 className="font-semibold mb-2 flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    Scheduled For
                  </h3>
                  <p className="text-muted-foreground">
                    {format(new Date(post.scheduled_at), 'PPPp')}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Targets */}
        {post.post_targets && post.post_targets.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <Card className="shadow-card">
              <CardHeader>
                <CardTitle>Publishing Targets</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {post.post_targets.map((target) => {
                    const Icon = platformIcons[target.platform];
                    const targetStatus = targetStatusConfig[target.status];
                    const StatusIcon = targetStatus.icon;

                    return (
                      <div
                        key={target.id}
                        className="flex items-center justify-between p-4 rounded-lg border"
                      >
                        <div className="flex items-center gap-3">
                          <Icon className="h-5 w-5" />
                          <div>
                            <p className="font-medium">
                              {target.social_account?.display_name || target.platform}
                            </p>
                            {target.caption_override && (
                              <p className="text-sm text-muted-foreground line-clamp-1">
                                Custom caption applied
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusIcon className={`h-5 w-5 ${targetStatus.color}`} />
                          <span className="text-sm capitalize">{target.status.toLowerCase()}</span>
                          {target.platform_post_id && (
                            <Badge variant="secondary">ID: {target.platform_post_id}</Badge>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </div>
    </AppLayout>
  );
}
