import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Clock, Rocket, Calendar, ArrowRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useWorkspace } from '@/hooks/useWorkspace';
import { motion, AnimatePresence } from 'framer-motion';
import { format, differenceInSeconds } from 'date-fns';
import { Link } from 'react-router-dom';
import { Platform, PLATFORM_CONFIG } from '@/types/database';

interface NextPost {
  id: string;
  title: string;
  default_caption: string;
  scheduled_at: string;
  platforms: Platform[];
}

interface TimeRemaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function NextPostCountdown() {
  const { currentWorkspace } = useWorkspace();
  const [nextPost, setNextPost] = useState<NextPost | null>(null);
  const [timeRemaining, setTimeRemaining] = useState<TimeRemaining | null>(null);
  const [loading, setLoading] = useState(true);

  // Fetch next scheduled post
  useEffect(() => {
    if (!currentWorkspace) return;

    const fetchNextPost = async () => {
      const { data, error } = await supabase
        .from('posts')
        .select(`
          id,
          title,
          default_caption,
          scheduled_at,
          post_targets(platform)
        `)
        .eq('workspace_id', currentWorkspace.id)
        .eq('status', 'SCHEDULED')
        .gt('scheduled_at', new Date().toISOString())
        .order('scheduled_at', { ascending: true })
        .limit(1)
        .single();

      if (!error && data) {
        const platforms = (data.post_targets || []).map((t: any) => t.platform as Platform);
        setNextPost({
          id: data.id,
          title: data.title,
          default_caption: data.default_caption,
          scheduled_at: data.scheduled_at,
          platforms: [...new Set(platforms)]
        });
      } else {
        setNextPost(null);
      }
      setLoading(false);
    };

    fetchNextPost();

    // Refresh every 5 minutes
    const interval = setInterval(fetchNextPost, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [currentWorkspace]);

  // Update countdown every second
  useEffect(() => {
    if (!nextPost) return;

    const updateCountdown = () => {
      const now = new Date();
      const scheduled = new Date(nextPost.scheduled_at);
      
      if (scheduled <= now) {
        setTimeRemaining(null);
        return;
      }

      const totalSeconds = differenceInSeconds(scheduled, now);
      const days = Math.floor(totalSeconds / (24 * 60 * 60));
      const hours = Math.floor((totalSeconds % (24 * 60 * 60)) / (60 * 60));
      const minutes = Math.floor((totalSeconds % (60 * 60)) / 60);
      const seconds = totalSeconds % 60;

      setTimeRemaining({ days, hours, minutes, seconds });
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [nextPost]);

  if (loading) {
    return (
      <Card className="overflow-hidden border-0 shadow-card">
        <CardContent className="p-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-muted animate-pulse" />
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-muted rounded w-32 animate-pulse" />
              <div className="h-6 bg-muted rounded w-48 animate-pulse" />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!nextPost || !timeRemaining) {
    return (
      <Card className="overflow-hidden border-0 shadow-card bg-gradient-to-br from-muted/50 to-muted/30">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-xl bg-muted">
                <Calendar className="h-6 w-6 text-muted-foreground" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">No scheduled posts</p>
                <p className="text-lg font-semibold">Schedule your next post</p>
              </div>
            </div>
            <Link 
              to="/posts/new" 
              className="flex items-center gap-2 text-primary hover:underline text-sm"
            >
              Create Post
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const TimeUnit = ({ value, label }: { value: number; label: string }) => (
    <div className="flex flex-col items-center">
      <motion.div
        key={value}
        initial={{ scale: 1.2, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="text-2xl md:text-3xl font-bold tabular-nums bg-background/80 backdrop-blur-sm px-3 py-2 rounded-lg shadow-sm min-w-[3rem] text-center"
      >
        {String(value).padStart(2, '0')}
      </motion.div>
      <span className="text-xs text-muted-foreground mt-1">{label}</span>
    </div>
  );

  return (
    <Card className="overflow-hidden border-0 shadow-card">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent" />
      
      <CardContent className="p-6 relative">
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          {/* Icon & Title */}
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <motion.div 
              className="p-3 rounded-xl gradient-primary"
              animate={{ scale: [1, 1.05, 1] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <Rocket className="h-6 w-6 text-white" />
            </motion.div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Next Post</span>
              </div>
              <Link 
                to={`/posts/${nextPost.id}`}
                className="font-semibold truncate block hover:text-primary transition-colors"
              >
                {nextPost.title || nextPost.default_caption?.slice(0, 40) || 'Scheduled Post'}
              </Link>
              <p className="text-xs text-muted-foreground mt-1">
                {format(new Date(nextPost.scheduled_at), 'PPp')}
              </p>
            </div>
          </div>

          {/* Countdown Timer */}
          <div className="flex items-center gap-2 md:gap-3">
            {timeRemaining.days > 0 && (
              <>
                <TimeUnit value={timeRemaining.days} label="Days" />
                <span className="text-xl font-bold text-muted-foreground">:</span>
              </>
            )}
            <TimeUnit value={timeRemaining.hours} label="Hours" />
            <span className="text-xl font-bold text-muted-foreground">:</span>
            <TimeUnit value={timeRemaining.minutes} label="Min" />
            <span className="text-xl font-bold text-muted-foreground">:</span>
            <TimeUnit value={timeRemaining.seconds} label="Sec" />
          </div>

          {/* Platforms */}
          <div className="flex gap-1 flex-wrap md:flex-nowrap">
            {nextPost.platforms.slice(0, 3).map((platform) => {
              const config = PLATFORM_CONFIG[platform];
              return (
                <Badge
                  key={platform}
                  variant="outline"
                  className={`${config?.bgClass || ''} text-xs`}
                >
                  {config?.name || platform}
                </Badge>
              );
            })}
            {nextPost.platforms.length > 3 && (
              <Badge variant="outline" className="text-xs">
                +{nextPost.platforms.length - 3}
              </Badge>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
