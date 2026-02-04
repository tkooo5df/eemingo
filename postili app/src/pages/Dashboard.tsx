import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  Calendar, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  PlusCircle,
  ArrowRight,
  FileText,
  Share2,
  Users,
  Zap,
  Eye
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useWorkspace } from '@/hooks/useWorkspace';
import { motion } from 'framer-motion';
import { format, startOfDay, endOfDay } from 'date-fns';
import { NextPostCountdown } from '@/components/NextPostCountdown';

interface DashboardStats {
  scheduledToday: number;
  published: number;
  failed: number;
  draft: number;
}

const statusConfig: Record<string, { label: string; className: string; icon: React.ElementType }> = {
  PUBLISHED: { label: 'Published', className: 'bg-success/10 text-success border-success/20', icon: CheckCircle2 },
  FAILED: { label: 'Failed', className: 'bg-destructive/10 text-destructive border-destructive/20', icon: AlertTriangle },
  SCHEDULED: { label: 'Scheduled', className: 'bg-primary/10 text-primary border-primary/20', icon: Clock },
  DRAFT: { label: 'Draft', className: 'bg-muted text-muted-foreground border-muted', icon: FileText },
};

export default function Dashboard() {
  const { currentWorkspace } = useWorkspace();
  const [stats, setStats] = useState<DashboardStats>({
    scheduledToday: 0,
    published: 0,
    failed: 0,
    draft: 0,
  });
  const [recentPosts, setRecentPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentWorkspace) return;

    const fetchStats = async () => {
      setLoading(true);
      const today = new Date();
      const todayStart = startOfDay(today).toISOString();
      const todayEnd = endOfDay(today).toISOString();

      try {
        const [scheduledRes, publishedRes, failedRes, draftRes, recentRes] = await Promise.all([
          supabase
            .from('posts')
            .select('id', { count: 'exact' })
            .eq('workspace_id', currentWorkspace.id)
            .eq('status', 'SCHEDULED')
            .gte('scheduled_at', todayStart)
            .lte('scheduled_at', todayEnd),
          supabase
            .from('posts')
            .select('id', { count: 'exact' })
            .eq('workspace_id', currentWorkspace.id)
            .eq('status', 'PUBLISHED'),
          supabase
            .from('posts')
            .select('id', { count: 'exact' })
            .eq('workspace_id', currentWorkspace.id)
            .eq('status', 'FAILED'),
          supabase
            .from('posts')
            .select('id', { count: 'exact' })
            .eq('workspace_id', currentWorkspace.id)
            .eq('status', 'DRAFT'),
          supabase
            .from('posts')
            .select('*')
            .eq('workspace_id', currentWorkspace.id)
            .order('created_at', { ascending: false })
            .limit(5),
        ]);

        setStats({
          scheduledToday: scheduledRes.count || 0,
          published: publishedRes.count || 0,
          failed: failedRes.count || 0,
          draft: draftRes.count || 0,
        });

        setRecentPosts(recentRes.data || []);
      } catch (error) {
        console.error('Error fetching dashboard stats:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, [currentWorkspace]);

  const statCards = [
    {
      title: 'Scheduled Today',
      value: stats.scheduledToday,
      icon: Calendar,
      color: 'from-primary/20 to-primary/5',
      iconColor: 'text-primary',
      trend: '+12%',
    },
    {
      title: 'Published',
      value: stats.published,
      icon: CheckCircle2,
      color: 'from-success/20 to-success/5',
      iconColor: 'text-success',
      trend: '+8%',
    },
    {
      title: 'Failed',
      value: stats.failed,
      icon: AlertTriangle,
      color: 'from-destructive/20 to-destructive/5',
      iconColor: 'text-destructive',
      trend: '-3%',
    },
    {
      title: 'Drafts',
      value: stats.draft,
      icon: Clock,
      color: 'from-muted to-muted/50',
      iconColor: 'text-muted-foreground',
      trend: '0%',
    },
  ];

  const quickActions = [
    { title: 'Create New Post', icon: PlusCircle, href: '/posts/new', color: 'gradient-primary text-white' },
    { title: 'Connect Account', icon: Share2, href: '/accounts', color: 'bg-secondary hover:bg-secondary/80' },
    { title: 'Team Management', icon: Users, href: '/settings/team', color: 'bg-secondary hover:bg-secondary/80' },
  ];

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 },
    },
  };

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 },
  };

  return (
    <AppLayout title="Dashboard">
      <div className="space-y-8">
        {/* Welcome Section */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col gap-2"
        >
          <div className="flex items-center gap-2">
            <h1 className="text-2xl lg:text-3xl font-bold">
              Welcome back! 👋
            </h1>
            <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
              <Zap className="h-3 w-3 mr-1" />
              Active
            </Badge>
          </div>
          <p className="text-muted-foreground">
            Here's an overview of your social media activity
          </p>
        </motion.div>

        {/* Next Post Countdown */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <NextPostCountdown />
        </motion.div>

        {/* Stats Grid */}
        <motion.div
          variants={container}
          initial="hidden"
          animate="show"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {loading ? (
            [...Array(4)].map((_, i) => (
              <Card key={i} className="overflow-hidden">
                <CardContent className="p-6">
                  <Skeleton className="h-4 w-24 mb-3" />
                  <Skeleton className="h-8 w-16" />
                </CardContent>
              </Card>
            ))
          ) : (
            statCards.map((stat) => (
              <motion.div key={stat.title} variants={item}>
                <Card className="overflow-hidden card-hover border-0 shadow-card">
                  <CardContent className="p-6 relative">
                    <div className={`absolute inset-0 bg-gradient-to-br ${stat.color} opacity-50`} />
                    
                    <div className="relative flex items-start justify-between">
                      <div className="space-y-2">
                        <p className="text-sm font-medium text-muted-foreground">
                          {stat.title}
                        </p>
                        <div className="flex items-baseline gap-2">
                          <p className="text-3xl font-bold">{stat.value}</p>
                          <span className="text-xs text-muted-foreground">{stat.trend}</span>
                        </div>
                      </div>
                      <div className={`p-3 rounded-xl bg-background/80 backdrop-blur-sm shadow-sm`}>
                        <stat.icon className={`h-5 w-5 ${stat.iconColor}`} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))
          )}
        </motion.div>

        {/* Content Grid */}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Recent Posts */}
          <motion.div 
            variants={item} 
            initial="hidden" 
            animate="show"
            className="lg:col-span-2"
          >
            <Card className="shadow-card border-0 h-full">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-lg">Recent Posts</CardTitle>
                  <CardDescription>Latest posts in your workspace</CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild className="gap-1">
                  <Link to="/posts">
                    View All
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="space-y-4">
                    {[...Array(3)].map((_, i) => (
                      <div key={i} className="flex items-center gap-4 p-3">
                        <Skeleton className="h-10 w-10 rounded-lg" />
                        <div className="flex-1 space-y-2">
                          <Skeleton className="h-4 w-3/4" />
                          <Skeleton className="h-3 w-1/2" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : recentPosts.length === 0 ? (
                  <div className="empty-state py-12">
                    <div className="empty-state-icon">
                      <FileText className="h-8 w-8 text-muted-foreground" />
                    </div>
                    <h3 className="text-lg font-semibold mb-2">No posts yet</h3>
                    <p className="text-muted-foreground text-sm mb-4">
                      Create your first post to get started
                    </p>
                    <Button asChild size="sm" className="gradient-primary border-0">
                      <Link to="/posts/new">
                        <PlusCircle className="mr-2 h-4 w-4" />
                        Create Post
                      </Link>
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {recentPosts.map((post, index) => {
                      const status = statusConfig[post.status] || statusConfig.DRAFT;
                      const StatusIcon = status.icon;
                      return (
                        <motion.div
                          key={post.id}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: index * 0.05 }}
                        >
                          <Link
                            to={`/posts/${post.id}`}
                            className="flex items-center gap-4 p-3 rounded-xl hover:bg-muted/50 transition-all duration-200 group"
                          >
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted/80">
                              <StatusIcon className={`h-5 w-5 ${status.className.split(' ')[1]}`} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-medium truncate group-hover:text-primary transition-colors">
                                {post.title || post.default_caption?.slice(0, 40) || 'Untitled Post'}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                {format(new Date(post.created_at), 'MMM d, yyyy')}
                              </p>
                            </div>
                            <Badge variant="outline" className={status.className}>
                              {status.label}
                            </Badge>
                            <Eye className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                          </Link>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>

          {/* Quick Actions */}
          <motion.div variants={item} initial="hidden" animate="show">
            <Card className="shadow-card border-0 h-full">
              <CardHeader>
                <CardTitle className="text-lg">Quick Actions</CardTitle>
                <CardDescription>Fast access to common tasks</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {quickActions.map((action, index) => (
                  <motion.div
                    key={action.title}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                  >
                    <Button 
                      variant="ghost" 
                      className={`w-full justify-start h-12 rounded-xl ${action.color} border-0`} 
                      asChild
                    >
                      <Link to={action.href}>
                        <action.icon className="mr-3 h-5 w-5" />
                        {action.title}
                      </Link>
                    </Button>
                  </motion.div>
                ))}

                {/* Stats Summary */}
                <div className="mt-6 pt-6 border-t border-border/50">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Total Posts</span>
                    <span className="font-semibold">{stats.published + stats.scheduledToday + stats.draft + stats.failed}</span>
                  </div>
                  <div className="mt-3 flex gap-1">
                    <div 
                      className="h-2 rounded-full bg-success transition-all duration-500"
                      style={{ width: `${(stats.published / Math.max(stats.published + stats.draft + stats.failed + stats.scheduledToday, 1)) * 100}%` }}
                    />
                    <div 
                      className="h-2 rounded-full bg-primary transition-all duration-500"
                      style={{ width: `${(stats.scheduledToday / Math.max(stats.published + stats.draft + stats.failed + stats.scheduledToday, 1)) * 100}%` }}
                    />
                    <div 
                      className="h-2 rounded-full bg-muted transition-all duration-500"
                      style={{ width: `${(stats.draft / Math.max(stats.published + stats.draft + stats.failed + stats.scheduledToday, 1)) * 100}%` }}
                    />
                  </div>
                  <div className="mt-2 flex gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-success" />
                      Published
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-primary" />
                      Scheduled
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-muted" />
                      Draft
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </div>
    </AppLayout>
  );
}
