import { useMemo, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkspace } from '@/hooks/useWorkspace';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Trash2, Copy, RefreshCcw, Image as ImageIcon, Film } from 'lucide-react';
import { motion } from 'framer-motion';

type MediaType = 'IMAGE' | 'VIDEO';
type StorageProvider = 'SUPABASE' | 'S3' | 'FLY';

interface MediaAssetRow {
  id: string;
  workspace_id: string;
  type: MediaType;
  storage_provider: StorageProvider;
  storage_path: string;
  public_url: string | null;
  meta: Record<string, any> | null;
  created_at: string;
}

export default function StorageAdmin() {
  const { currentWorkspace } = useWorkspace();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | MediaType>('ALL');
  const [providerFilter, setProviderFilter] = useState<'ALL' | StorageProvider>('ALL');

  const {
    data,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['media_assets', currentWorkspace?.id],
    queryFn: async () => {
      if (!currentWorkspace?.id) return [];
      const { data, error } = await supabase
        .from('media_assets')
        .select('*')
        .eq('workspace_id', currentWorkspace.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as MediaAssetRow[];
    },
    enabled: !!currentWorkspace?.id,
  });

  const assets = useMemo(() => {
    let list = (data || []).slice();
    if (typeFilter !== 'ALL') {
      list = list.filter(a => a.type === typeFilter);
    }
    if (providerFilter !== 'ALL') {
      list = list.filter(a => a.storage_provider === providerFilter);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(a => 
        (a.public_url || '').toLowerCase().includes(q) ||
        a.storage_path.toLowerCase().includes(q)
      );
    }
    return list;
  }, [data, typeFilter, providerFilter, search]);

  const deleteAsset = async (asset: MediaAssetRow) => {
    try {
      if (asset.storage_provider === 'SUPABASE') {
        await supabase.storage.from('media').remove([asset.storage_path]);
      }
      await supabase.from('media_assets').delete().eq('id', asset.id);
      toast({ title: 'Deleted', description: 'Media asset removed' });
      refetch();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to delete asset', variant: 'destructive' });
    }
  };

  const copyUrl = async (url: string | null) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: 'Copied', description: 'URL copied to clipboard' });
    } catch {
      toast({ title: 'Error', description: 'Could not copy URL', variant: 'destructive' });
    }
  };

  return (
    <AppLayout
      title="Storage Admin"
      breadcrumbs={[{ label: 'Manage', href: '/dashboard' }, { label: 'Storage Admin' }]}
    >
      <div className="p-4 lg:p-6 space-y-6">
        <Card>
          <CardHeader className="flex items-center justify-between">
            <div>
              <CardTitle>Media Library</CardTitle>
              <CardDescription>View and manage uploaded media for this workspace</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                <RefreshCcw className="h-4 w-4 mr-2" />
                Refresh
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col md:flex-row gap-3 mb-4">
              <Input
                placeholder="Search by path or URL..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="md:w-1/3"
              />
              <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as any)}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Types</SelectItem>
                  <SelectItem value="IMAGE">Images</SelectItem>
                  <SelectItem value="VIDEO">Videos</SelectItem>
                </SelectContent>
              </Select>
              <Select value={providerFilter} onValueChange={(v) => setProviderFilter(v as any)}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Provider" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Providers</SelectItem>
                  <SelectItem value="SUPABASE">Supabase</SelectItem>
                  <SelectItem value="FLY">Fly.io</SelectItem>
                  <SelectItem value="S3">External URL</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-40 rounded-xl" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {assets.map((asset) => (
                  <motion.div
                    key={asset.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    <div className="rounded-xl border bg-card text-card-foreground shadow-sm overflow-hidden">
                      <div className="aspect-video bg-muted flex items-center justify-center">
                        {asset.type === 'IMAGE' ? (
                          asset.public_url ? (
                            <img
                              src={asset.public_url}
                              alt={asset.storage_path}
                              className="w-full h-full object-cover"
                              onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')}
                            />
                          ) : (
                            <ImageIcon className="h-8 w-8 text-muted-foreground" />
                          )
                        ) : (
                          asset.public_url ? (
                            <video
                              className="w-full h-full"
                              src={asset.public_url}
                              controls={false}
                              onError={(e) => ((e.target as HTMLVideoElement).style.display = 'none')}
                            />
                          ) : (
                            <Film className="h-8 w-8 text-muted-foreground" />
                          )
                        )}
                      </div>
                      <div className="p-3 space-y-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{asset.type}</Badge>
                          <Badge variant="secondary">{asset.storage_provider}</Badge>
                        </div>
                        <div className="text-xs text-muted-foreground break-all">
                          {asset.storage_path}
                        </div>
                        <div className="flex items-center gap-2">
                          {asset.public_url && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => window.open(asset.public_url!, '_blank')}
                            >
                              <ExternalLink className="h-4 w-4 mr-2" />
                              Open
                            </Button>
                          )}
                          <Button size="sm" variant="outline" onClick={() => copyUrl(asset.public_url)}>
                            <Copy className="h-4 w-4 mr-2" />
                            Copy URL
                          </Button>
                          <Button size="sm" variant="destructive" onClick={() => deleteAsset(asset)}>
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete
                          </Button>
                        </div>
                        {asset.storage_provider === 'FLY' && (
                          <div className="text-[11px] text-muted-foreground">
                            Deleting removes database record only. Files on Fly volume persist.
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))}
                {assets.length === 0 && !isLoading && (
                  <div className="text-sm text-muted-foreground">No media found</div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
