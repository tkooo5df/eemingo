import { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { 
  RefreshCw, 
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Info,
  AlertCircle,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useWorkspace } from '@/hooks/useWorkspace';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';
import type { LogLevel, JobStatus } from '@/types/database';

interface PublishLog {
  id: string;
  publish_job_id: string;
  timestamp: string;
  level: LogLevel;
  message: string;
  data: Record<string, unknown>;
}

interface PublishJobWithLogs {
  id: string;
  run_at: string;
  status: JobStatus;
  attempts: number;
  last_error: string | null;
  created_at: string;
  post_target: {
    platform: string;
    post: {
      id: string;
      title: string | null;
      default_caption: string | null;
    };
    social_account: {
      display_name: string;
    };
  };
  publish_logs: PublishLog[];
}

const statusConfig: Record<JobStatus, { icon: React.ElementType; color: string; label: string }> = {
  QUEUED: { icon: Clock, color: 'text-muted-foreground', label: 'Queued' },
  RUNNING: { icon: RefreshCw, color: 'text-info', label: 'Running' },
  SUCCESS: { icon: CheckCircle2, color: 'text-success', label: 'Success' },
  FAILED: { icon: AlertTriangle, color: 'text-destructive', label: 'Failed' },
  RETRYING: { icon: RefreshCw, color: 'text-warning', label: 'Retrying' },
};

const logLevelConfig: Record<LogLevel, { icon: React.ElementType; color: string }> = {
  INFO: { icon: Info, color: 'text-info' },
  WARN: { icon: AlertCircle, color: 'text-warning' },
  ERROR: { icon: AlertTriangle, color: 'text-destructive' },
};

export default function Activity() {
  const { currentWorkspace } = useWorkspace();
  const [jobs, setJobs] = useState<PublishJobWithLogs[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<JobStatus | 'ALL'>('ALL');
  const [expandedJobs, setExpandedJobs] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!currentWorkspace) return;
    fetchJobs();
  }, [currentWorkspace, statusFilter]);

  const fetchJobs = async () => {
    if (!currentWorkspace) return;

    try {
      let query = supabase
        .from('publish_jobs')
        .select(`
          *,
          post_target:post_targets(
            platform,
            post:posts(id, title, default_caption),
            social_account:social_accounts(display_name)
          ),
          publish_logs(*)
        `)
        .order('created_at', { ascending: false })
        .limit(50);

      if (statusFilter !== 'ALL') {
        query = query.eq('status', statusFilter);
      }

      const { data, error } = await query;

      if (error) throw error;
      setJobs((data || []) as unknown as PublishJobWithLogs[]);
    } catch (error) {
      console.error('Error fetching jobs:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleExpanded = (jobId: string) => {
    setExpandedJobs(prev => {
      const next = new Set(prev);
      if (next.has(jobId)) {
        next.delete(jobId);
      } else {
        next.add(jobId);
      }
      return next;
    });
  };

  const filteredJobs = jobs.filter((job) => {
    if (!searchQuery) return true;
    const searchLower = searchQuery.toLowerCase();
    return (
      job.post_target?.post?.title?.toLowerCase().includes(searchLower) ||
      job.post_target?.post?.default_caption?.toLowerCase().includes(searchLower) ||
      job.post_target?.social_account?.display_name?.toLowerCase().includes(searchLower)
    );
  });

  return (
    <AppLayout 
      title="Activity"
      breadcrumbs={[{ label: 'Activity' }]}
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Activity Log</h1>
            <p className="text-muted-foreground">
              Monitor publish attempts and view logs
            </p>
          </div>
          <Button onClick={fetchJobs} variant="outline">
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search activity..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select
            value={statusFilter}
            onValueChange={(value) => setStatusFilter(value as JobStatus | 'ALL')}
          >
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Status</SelectItem>
              <SelectItem value="QUEUED">Queued</SelectItem>
              <SelectItem value="RUNNING">Running</SelectItem>
              <SelectItem value="SUCCESS">Success</SelectItem>
              <SelectItem value="FAILED">Failed</SelectItem>
              <SelectItem value="RETRYING">Retrying</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Jobs List */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="animate-pulse">
                <CardContent className="p-6">
                  <div className="h-20 bg-muted rounded" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : filteredJobs.length === 0 ? (
          <Card className="shadow-card">
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Clock className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">No activity yet</h3>
              <p className="text-muted-foreground text-center">
                Publish jobs will appear here once you schedule posts
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredJobs.map((job) => {
              const status = statusConfig[job.status];
              const StatusIcon = status.icon;
              const isExpanded = expandedJobs.has(job.id);

              return (
                <motion.div
                  key={job.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <Card className="shadow-card">
                    <CardContent className="p-0">
                      <button
                        onClick={() => toggleExpanded(job.id)}
                        className="w-full p-6 text-left"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-4">
                            <div className={`p-2 rounded-lg bg-muted`}>
                              <StatusIcon className={`h-5 w-5 ${status.color}`} />
                            </div>
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <span className="font-semibold">
                                  {job.post_target?.post?.title || 'Untitled Post'}
                                </span>
                                <Badge variant="outline">{job.post_target?.platform}</Badge>
                                <Badge className={
                                  job.status === 'SUCCESS' ? 'bg-success/10 text-success' :
                                  job.status === 'FAILED' ? 'bg-destructive/10 text-destructive' :
                                  job.status === 'RUNNING' ? 'bg-info/10 text-info' :
                                  'bg-muted text-muted-foreground'
                                }>
                                  {status.label}
                                </Badge>
                              </div>
                              <p className="text-sm text-muted-foreground">
                                {job.post_target?.social_account?.display_name} • 
                                Attempt {job.attempts} • 
                                {format(new Date(job.run_at), 'MMM d, h:mm a')}
                              </p>
                              {job.last_error && (
                                <p className="text-sm text-destructive mt-1">
                                  {job.last_error}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {job.publish_logs?.length > 0 && (
                              <Badge variant="secondary">
                                {job.publish_logs.length} logs
                              </Badge>
                            )}
                            {isExpanded ? (
                              <ChevronUp className="h-5 w-5 text-muted-foreground" />
                            ) : (
                              <ChevronDown className="h-5 w-5 text-muted-foreground" />
                            )}
                          </div>
                        </div>
                      </button>

                      <AnimatePresence>
                        {isExpanded && job.publish_logs?.length > 0 && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden border-t"
                          >
                            <div className="p-4 bg-muted/50 space-y-2">
                              {job.publish_logs
                                .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
                                .map((log) => {
                                  const logConfig = logLevelConfig[log.level];
                                  const LogIcon = logConfig.icon;
                                  return (
                                    <div
                                      key={log.id}
                                      className="flex items-start gap-3 text-sm"
                                    >
                                      <LogIcon className={`h-4 w-4 mt-0.5 ${logConfig.color}`} />
                                      <div className="flex-1">
                                        <span className="text-muted-foreground">
                                          {format(new Date(log.timestamp), 'HH:mm:ss')}
                                        </span>
                                        <span className="mx-2">—</span>
                                        <span>{log.message}</span>
                                      </div>
                                    </div>
                                  );
                                })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
