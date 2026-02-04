import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { 
  Plus, 
  Search, 
  Calendar,
  MoreHorizontal,
  Edit3,
  Trash2,
  Eye,
  LayoutList,
  CalendarDays,
  Clock,
  FileText,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Filter,
  ArrowUpDown,
  Sparkles,
  Image as ImageIcon
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useWorkspace } from '@/hooks/useWorkspace';
import { type Post, type PostStatus } from '@/types/database';
import { motion, AnimatePresence } from 'framer-motion';
import { format, formatDistanceToNow } from 'date-fns';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import { PostsCalendar } from '@/components/PostsCalendar';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const statusConfig: Record<PostStatus, { 
  label: string; 
  icon: React.ComponentType<{ className?: string }>;
  className: string;
  dotClass: string;
}> = {
  DRAFT: { 
    label: 'Draft', 
    icon: FileText,
    className: 'bg-muted/80 text-muted-foreground border-muted-foreground/20',
    dotClass: 'bg-muted-foreground'
  },
  SCHEDULED: { 
    label: 'Scheduled', 
    icon: Clock,
    className: 'bg-primary/10 text-primary border-primary/20',
    dotClass: 'bg-primary animate-pulse'
  },
  PUBLISHED: { 
    label: 'Published', 
    icon: CheckCircle2,
    className: 'bg-success/10 text-success border-success/20',
    dotClass: 'bg-success'
  },
  PARTIALLY_PUBLISHED: { 
    label: 'Partial', 
    icon: AlertCircle,
    className: 'bg-warning/10 text-warning border-warning/20',
    dotClass: 'bg-warning'
  },
  FAILED: { 
    label: 'Failed', 
    icon: XCircle,
    className: 'bg-destructive/10 text-destructive border-destructive/20',
    dotClass: 'bg-destructive'
  },
};

const StatCard = ({ 
  label, 
  value, 
  icon: Icon, 
  gradient 
}: { 
  label: string; 
  value: number; 
  icon: React.ComponentType<{ className?: string }>;
  gradient: string;
}) => (
  <motion.div
    initial={{ opacity: 0, scale: 0.95 }}
    animate={{ opacity: 1, scale: 1 }}
    className="relative group"
  >
    <div className={cn(
      "absolute inset-0 rounded-xl blur-xl opacity-40 group-hover:opacity-60 transition-opacity",
      gradient
    )} />
    <Card className="relative border-0 bg-card/50 backdrop-blur-sm shadow-card hover:shadow-elevated transition-all">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground font-medium">{label}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
          </div>
          <div className={cn("p-2.5 rounded-lg", gradient)}>
            <Icon className="h-5 w-5 text-white" />
          </div>
        </div>
      </CardContent>
    </Card>
  </motion.div>
);

const PostCardSkeleton = () => (
  <Card className="border border-border/50 bg-card/50 backdrop-blur-sm">
    <CardContent className="p-5">
      <div className="flex gap-4">
        <Skeleton className="h-20 w-20 rounded-lg flex-shrink-0" />
        <div className="flex-1 space-y-3">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    </CardContent>
  </Card>
);

export default function Posts() {
  const { currentWorkspace, currentRole } = useWorkspace();
  const { toast } = useToast();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<PostStatus | 'ALL'>('ALL');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');

  const canEdit = currentRole && ['OWNER', 'ADMIN', 'EDITOR'].includes(currentRole);

  useEffect(() => {
    if (!currentWorkspace) return;
    fetchPosts();
  }, [currentWorkspace, statusFilter]);

  const fetchPosts = async () => {
    if (!currentWorkspace) return;

    try {
      let query = supabase
        .from('posts')
        .select('*')
        .eq('workspace_id', currentWorkspace.id)
        .order('created_at', { ascending: false });

      if (statusFilter !== 'ALL') {
        query = query.eq('status', statusFilter);
      }

      const { data, error } = await query;

      if (error) throw error;
      setPosts((data || []) as Post[]);
    } catch (error) {
      console.error('Error fetching posts:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (postId: string) => {
    if (!confirm('Are you sure you want to delete this post?')) return;

    try {
      const { error } = await supabase
        .from('posts')
        .delete()
        .eq('id', postId);

      if (error) throw error;

      toast({
        title: 'Post Deleted',
        description: 'The post has been permanently removed.',
      });

      fetchPosts();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  const filteredPosts = posts
    .filter((post) => {
      if (!searchQuery) return true;
      const searchLower = searchQuery.toLowerCase();
      return (
        post.title?.toLowerCase().includes(searchLower) ||
        post.default_caption?.toLowerCase().includes(searchLower)
      );
    })
    .sort((a, b) => {
      const dateA = new Date(a.created_at).getTime();
      const dateB = new Date(b.created_at).getTime();
      return sortOrder === 'newest' ? dateB - dateA : dateA - dateB;
    });

  const stats = {
    total: posts.length,
    drafts: posts.filter(p => p.status === 'DRAFT').length,
    scheduled: posts.filter(p => p.status === 'SCHEDULED').length,
    published: posts.filter(p => p.status === 'PUBLISHED').length,
  };

  return (
    <AppLayout 
      title="Posts"
      breadcrumbs={[{ label: 'Posts' }]}
    >
      <div className="space-y-6">
        {/* Header Section */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Content Library</h1>
            <p className="text-muted-foreground mt-1">
              Manage and schedule your social media content
            </p>
          </div>
          {canEdit && (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
            >
              <Button asChild size="lg" className="gradient-primary border-0 shadow-glow group">
                <Link to="/posts/new" className="gap-2">
                  <Plus className="h-5 w-5 group-hover:rotate-90 transition-transform" />
                  Create Post
                </Link>
              </Button>
            </motion.div>
          )}
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard 
            label="Total Posts" 
            value={stats.total} 
            icon={FileText}
            gradient="bg-gradient-to-br from-primary/80 to-primary"
          />
          <StatCard 
            label="Drafts" 
            value={stats.drafts} 
            icon={Edit3}
            gradient="bg-gradient-to-br from-muted-foreground/80 to-muted-foreground"
          />
          <StatCard 
            label="Scheduled" 
            value={stats.scheduled} 
            icon={Clock}
            gradient="bg-gradient-to-br from-info/80 to-info"
          />
          <StatCard 
            label="Published" 
            value={stats.published} 
            icon={CheckCircle2}
            gradient="bg-gradient-to-br from-success/80 to-success"
          />
        </div>

        {/* Controls Bar */}
        <Card className="border border-border/50 bg-card/30 backdrop-blur-sm">
          <CardContent className="p-4">
            <div className="flex flex-col lg:flex-row gap-4">
              {/* View Toggle */}
              <div className="flex gap-1 p-1 bg-muted/50 rounded-lg">
                <Button
                  variant={viewMode === 'list' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setViewMode('list')}
                  className={cn(
                    "gap-2 transition-all",
                    viewMode === 'list' && "shadow-sm"
                  )}
                >
                  <LayoutList className="h-4 w-4" />
                  List
                </Button>
                <Button
                  variant={viewMode === 'calendar' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setViewMode('calendar')}
                  className={cn(
                    "gap-2 transition-all",
                    viewMode === 'calendar' && "shadow-sm"
                  )}
                >
                  <CalendarDays className="h-4 w-4" />
                  Calendar
                </Button>
              </div>

              {viewMode === 'list' && (
                <>
                  {/* Search */}
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search posts by title or content..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10 bg-background/50 border-border/50 focus:border-primary/50"
                    />
                  </div>

                  {/* Filters */}
                  <div className="flex gap-2">
                    <Select
                      value={statusFilter}
                      onValueChange={(value) => setStatusFilter(value as PostStatus | 'ALL')}
                    >
                      <SelectTrigger className="w-[140px] bg-background/50 border-border/50">
                        <Filter className="h-4 w-4 mr-2 text-muted-foreground" />
                        <SelectValue placeholder="Status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All Status</SelectItem>
                        <SelectItem value="DRAFT">Draft</SelectItem>
                        <SelectItem value="SCHEDULED">Scheduled</SelectItem>
                        <SelectItem value="PUBLISHED">Published</SelectItem>
                        <SelectItem value="FAILED">Failed</SelectItem>
                      </SelectContent>
                    </Select>

                    <Select
                      value={sortOrder}
                      onValueChange={(value) => setSortOrder(value as 'newest' | 'oldest')}
                    >
                      <SelectTrigger className="w-[130px] bg-background/50 border-border/50">
                        <ArrowUpDown className="h-4 w-4 mr-2 text-muted-foreground" />
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="newest">Newest</SelectItem>
                        <SelectItem value="oldest">Oldest</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Calendar View */}
        <AnimatePresence mode="wait">
          {viewMode === 'calendar' && (
            <motion.div
              key="calendar"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <PostsCalendar />
            </motion.div>
          )}

          {/* List View */}
          {viewMode === 'list' && (
            <motion.div
              key="list"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              {loading ? (
                <div className="space-y-3">
                  {[1, 2, 3, 4].map((i) => (
                    <PostCardSkeleton key={i} />
                  ))}
                </div>
              ) : filteredPosts.length === 0 ? (
                <Card className="border border-dashed border-border/50 bg-card/30 backdrop-blur-sm">
                  <CardContent className="flex flex-col items-center justify-center py-16">
                    <div className="relative">
                      <div className="absolute inset-0 bg-primary/20 rounded-full blur-2xl animate-pulse-glow" />
                      <div className="relative p-4 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20">
                        <Sparkles className="h-10 w-10 text-primary" />
                      </div>
                    </div>
                    <h3 className="text-xl font-semibold mt-6 mb-2">
                      {searchQuery || statusFilter !== 'ALL'
                        ? 'No matching posts'
                        : 'Start creating content'}
                    </h3>
                    <p className="text-muted-foreground text-center max-w-sm mb-6">
                      {searchQuery || statusFilter !== 'ALL'
                        ? 'Try adjusting your search or filter criteria'
                        : 'Create your first post and start engaging with your audience across all platforms.'}
                    </p>
                    {canEdit && !searchQuery && statusFilter === 'ALL' && (
                      <Button asChild className="gradient-primary border-0 shadow-glow">
                        <Link to="/posts/new" className="gap-2">
                          <Plus className="h-4 w-4" />
                          Create Your First Post
                        </Link>
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {filteredPosts.map((post, index) => {
                    const status = statusConfig[post.status];
                    const StatusIcon = status.icon;
                    return (
                      <motion.div
                        key={post.id}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.03 }}
                      >
                        <Card className="group border border-border/50 bg-card/50 backdrop-blur-sm hover:bg-card/80 hover:border-primary/20 hover:shadow-elevated transition-all duration-300">
                          <CardContent className="p-5">
                            <div className="flex gap-4">
                              {/* Thumbnail Placeholder */}
                              <div className="hidden sm:flex h-20 w-20 rounded-lg bg-muted/50 border border-border/50 items-center justify-center flex-shrink-0 group-hover:border-primary/20 transition-colors">
                                <ImageIcon className="h-8 w-8 text-muted-foreground/50" />
                              </div>

                              {/* Content */}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-3 mb-2">
                                      <Link 
                                        to={`/posts/${post.id}`}
                                        className="font-semibold text-lg truncate hover:text-primary transition-colors"
                                      >
                                        {post.title || 'Untitled Post'}
                                      </Link>
                                      <Badge 
                                        variant="outline" 
                                        className={cn(
                                          "flex items-center gap-1.5 px-2.5 py-0.5 font-medium",
                                          status.className
                                        )}
                                      >
                                        <span className={cn("w-1.5 h-1.5 rounded-full", status.dotClass)} />
                                        {status.label}
                                      </Badge>
                                    </div>
                                    
                                    {post.default_caption && (
                                      <p className="text-muted-foreground text-sm line-clamp-1 mb-3">
                                        {post.default_caption}
                                      </p>
                                    )}
                                    
                                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                      <span className="flex items-center gap-1.5">
                                        <Calendar className="h-3.5 w-3.5" />
                                        {formatDistanceToNow(new Date(post.created_at), { addSuffix: true })}
                                      </span>
                                      {post.scheduled_at && (
                                        <span className="flex items-center gap-1.5 text-primary">
                                          <Clock className="h-3.5 w-3.5" />
                                          {format(new Date(post.scheduled_at), 'MMM d, h:mm a')}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Actions */}
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button 
                                        variant="ghost" 
                                        size="icon"
                                        className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                                      >
                                        <MoreHorizontal className="h-4 w-4" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-48">
                                      <DropdownMenuItem asChild>
                                        <Link to={`/posts/${post.id}`} className="gap-2">
                                          <Eye className="h-4 w-4" />
                                          View Details
                                        </Link>
                                      </DropdownMenuItem>
                                      {canEdit && (
                                        <>
                                          <DropdownMenuItem asChild>
                                            <Link to={`/posts/${post.id}/edit`} className="gap-2">
                                              <Edit3 className="h-4 w-4" />
                                              Edit Post
                                            </Link>
                                          </DropdownMenuItem>
                                          <DropdownMenuSeparator />
                                          <DropdownMenuItem
                                            onClick={() => handleDelete(post.id)}
                                            className="gap-2 text-destructive focus:text-destructive"
                                          >
                                            <Trash2 className="h-4 w-4" />
                                            Delete
                                          </DropdownMenuItem>
                                        </>
                                      )}
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AppLayout>
  );
}
