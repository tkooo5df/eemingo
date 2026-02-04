import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useWorkspace } from '@/hooks/useWorkspace';
import { type Post, type PostStatus } from '@/types/database';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, isToday, addMonths, subMonths } from 'date-fns';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';

const statusColors: Record<PostStatus, string> = {
  DRAFT: 'bg-muted text-muted-foreground',
  SCHEDULED: 'bg-primary text-primary-foreground',
  PUBLISHED: 'bg-success text-white',
  PARTIALLY_PUBLISHED: 'bg-warning text-white',
  FAILED: 'bg-destructive text-white',
};

const statusLabels: Record<PostStatus, string> = {
  DRAFT: 'Draft',
  SCHEDULED: 'Scheduled',
  PUBLISHED: 'Published',
  PARTIALLY_PUBLISHED: 'Partial',
  FAILED: 'Failed',
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface PostsCalendarProps {
  onDayClick?: (date: Date) => void;
}

export function PostsCalendar({ onDayClick }: PostsCalendarProps) {
  const { currentWorkspace } = useWorkspace();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);

  useEffect(() => {
    if (!currentWorkspace) return;
    fetchPosts();
  }, [currentWorkspace, currentMonth]);

  const fetchPosts = async () => {
    if (!currentWorkspace) return;

    setLoading(true);
    try {
      const monthStart = startOfMonth(currentMonth);
      const monthEnd = endOfMonth(currentMonth);

      const { data, error } = await supabase
        .from('posts')
        .select('*')
        .eq('workspace_id', currentWorkspace.id)
        .or(`scheduled_at.gte.${monthStart.toISOString()},created_at.gte.${monthStart.toISOString()}`)
        .or(`scheduled_at.lte.${monthEnd.toISOString()},created_at.lte.${monthEnd.toISOString()}`)
        .order('scheduled_at', { ascending: true });

      if (error) throw error;
      setPosts((data || []) as Post[]);
    } catch (error) {
      console.error('Error fetching posts:', error);
    } finally {
      setLoading(false);
    }
  };

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });

  const startDay = monthStart.getDay();
  const paddingDays = Array.from({ length: startDay }, (_, i) => {
    const date = new Date(monthStart);
    date.setDate(date.getDate() - (startDay - i));
    return date;
  });

  const allDays = [...paddingDays, ...days];

  const getPostsForDay = (date: Date) => {
    return posts.filter(post => {
      const postDate = post.scheduled_at ? new Date(post.scheduled_at) : new Date(post.created_at);
      return isSameDay(postDate, date);
    });
  };

  const handleDayClick = (date: Date) => {
    setSelectedDay(isSameDay(date, selectedDay || new Date(0)) ? null : date);
    onDayClick?.(date);
  };

  const selectedDayPosts = selectedDay ? getPostsForDay(selectedDay) : [];

  return (
    <Card className="shadow-card">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5" />
            Posts Calendar
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-[140px] text-center font-semibold">
              {format(currentMonth, 'MMMM yyyy')}
            </span>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {/* Days header */}
        <div className="grid grid-cols-7 gap-1 mb-2">
          {DAYS.map(day => (
            <div key={day} className="text-center text-sm font-medium text-muted-foreground py-2">
              {day}
            </div>
          ))}
        </div>

        {/* Calendar grid */}
        <div className="grid grid-cols-7 gap-1">
          {allDays.map((day, index) => {
            const dayPosts = getPostsForDay(day);
            const isCurrentMonth = isSameMonth(day, currentMonth);
            const isSelected = selectedDay && isSameDay(day, selectedDay);
            const isDayToday = isToday(day);

            return (
              <motion.button
                key={index}
                onClick={() => handleDayClick(day)}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className={`
                  relative min-h-[80px] p-1 rounded-lg border transition-colors text-start
                  ${isCurrentMonth ? 'bg-card' : 'bg-muted/30 opacity-50'}
                  ${isSelected ? 'ring-2 ring-primary border-primary' : 'border-border hover:border-primary/50'}
                  ${isDayToday ? 'bg-primary/5' : ''}
                `}
              >
                <div className={`
                  text-sm font-medium mb-1
                  ${isDayToday ? 'bg-primary text-primary-foreground w-6 h-6 rounded-full flex items-center justify-center' : ''}
                `}>
                  {format(day, 'd')}
                </div>

                {/* Posts indicators */}
                <div className="space-y-0.5">
                  {dayPosts.slice(0, 3).map((post) => (
                    <div
                      key={post.id}
                      className={`text-[10px] px-1 py-0.5 rounded truncate ${statusColors[post.status]}`}
                      title={post.title || 'Untitled post'}
                    >
                      {post.title?.substring(0, 10) || 'Post'}
                    </div>
                  ))}
                  {dayPosts.length > 3 && (
                    <div className="text-[10px] text-muted-foreground text-center">
                      +{dayPosts.length - 3} more
                    </div>
                  )}
                </div>

                {/* Post count badge */}
                {dayPosts.length > 0 && (
                  <div className="absolute top-1 right-1 w-4 h-4 bg-primary text-primary-foreground text-[10px] rounded-full flex items-center justify-center">
                    {dayPosts.length}
                  </div>
                )}
              </motion.button>
            );
          })}
        </div>

        {/* Selected day posts detail */}
        <AnimatePresence>
          {selectedDay && selectedDayPosts.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-4 border-t pt-4"
            >
              <h4 className="font-semibold mb-3 flex items-center gap-2">
                <CalendarIcon className="h-4 w-4" />
                Posts on {format(selectedDay, 'MMMM d')}
              </h4>
              <div className="space-y-2">
                {selectedDayPosts.map(post => (
                  <Link
                    key={post.id}
                    to={`/posts/${post.id}`}
                    className="block"
                  >
                    <motion.div
                      whileHover={{ x: 4 }}
                      className="flex items-center justify-between p-3 rounded-lg border hover:border-primary/50 hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">
                          {post.title || 'Untitled post'}
                        </p>
                        {post.scheduled_at && (
                          <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                            <Clock className="h-3 w-3" />
                            {format(new Date(post.scheduled_at), 'h:mm a')}
                          </p>
                        )}
                      </div>
                      <Badge className={statusColors[post.status]}>
                        {statusLabels[post.status]}
                      </Badge>
                    </motion.div>
                  </Link>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Empty state for selected day */}
        <AnimatePresence>
          {selectedDay && selectedDayPosts.length === 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-4 border-t pt-4 text-center py-6"
            >
              <p className="text-muted-foreground">
                No posts on {format(selectedDay, 'MMMM d')}
              </p>
              <Button asChild variant="outline" className="mt-2">
                <Link to="/posts/new">
                  Create new post
                </Link>
              </Button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Legend */}
        <div className="mt-4 pt-4 border-t">
          <div className="flex flex-wrap gap-3 justify-center">
            {Object.entries(statusLabels).map(([status, label]) => (
              <div key={status} className="flex items-center gap-1.5">
                <div className={`w-3 h-3 rounded ${statusColors[status as PostStatus]}`} />
                <span className="text-xs text-muted-foreground">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
