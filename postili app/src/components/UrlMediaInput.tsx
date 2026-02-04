import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Link2, Loader2, CheckCircle2, AlertCircle, Cloud } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface UrlMediaInputProps {
  workspaceId: string;
  onMediaAdded: (media: {
    id: string;
    url: string;
    path: string;
    type: 'IMAGE' | 'VIDEO';
  }) => void;
  disabled?: boolean;
}

// Check if URL is a Google Drive link
const isGoogleDriveUrl = (url: string): boolean => {
  return url.includes('drive.google.com');
};

// Detect media type from URL extension
const detectMediaTypeFromUrl = (url: string): 'IMAGE' | 'VIDEO' | null => {
  const urlLower = url.toLowerCase();
  const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'];
  const videoExtensions = ['.mp4', '.mov', '.avi', '.webm', '.mkv', '.m4v', '.3gp', '.flv'];
  
  for (const ext of imageExtensions) {
    if (urlLower.includes(ext)) return 'IMAGE';
  }
  for (const ext of videoExtensions) {
    if (urlLower.includes(ext)) return 'VIDEO';
  }
  
  return null;
};

export function UrlMediaInput({ workspaceId, onMediaAdded, disabled }: UrlMediaInputProps) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'validating' | 'downloading' | 'uploading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [progress, setProgress] = useState(0);
  const [progressText, setProgressText] = useState('');
  const { toast } = useToast();

  // Simulate progress for Google Drive upload
  useEffect(() => {
    let interval: NodeJS.Timeout;
    
    if (status === 'downloading') {
      setProgress(0);
      interval = setInterval(() => {
        setProgress(prev => {
          if (prev >= 40) {
            clearInterval(interval);
            return 40;
          }
          return prev + Math.random() * 8;
        });
      }, 200);
    } else if (status === 'uploading') {
      interval = setInterval(() => {
        setProgress(prev => {
          if (prev >= 90) {
            clearInterval(interval);
            return 90;
          }
          return prev + Math.random() * 10;
        });
      }, 150);
    } else if (status === 'success') {
      setProgress(100);
    }
    
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [status]);

  const handleGoogleDriveUpload = async (gdriveUrl: string) => {
    setStatus('downloading');
    setProgressText('Downloading file from Google Drive...');
    
    // Small delay to show download phase
    await new Promise(resolve => setTimeout(resolve, 500));
    
    setStatus('uploading');
    setProgressText('Uploading to server...');
    
    const { data, error } = await supabase.functions.invoke('proxy-gdrive', {
      body: {
        gdrive_url: gdriveUrl,
        workspace_id: workspaceId,
      },
    });

    if (error) {
      throw new Error(error.message || 'Failed to process Google Drive link');
    }

    if (!data.success) {
      throw new Error(data.error || 'Failed to download from Google Drive');
    }

    return data.media;
  };

  const handleDirectUrlUpload = async (directUrl: string) => {
    const mediaType = detectMediaTypeFromUrl(directUrl);
    if (!mediaType) {
      throw new Error('Could not determine media type. Ensure the URL has a file extension (.mp4, .jpg, etc.)');
    }

    const { data: mediaAsset, error: assetError } = await supabase
      .from('media_assets')
      .insert({
        workspace_id: workspaceId,
        storage_path: `external:${directUrl}`,
        public_url: directUrl,
        type: mediaType,
        storage_provider: 'S3',
        meta: { 
          source: 'external_url',
          originalUrl: directUrl,
        },
      })
      .select()
      .single();

    if (assetError) {
      throw new Error('Failed to save media reference');
    }

    return {
      id: mediaAsset.id,
      url: directUrl,
      path: `external:${directUrl}`,
      type: mediaType,
    };
  };

  const handleSubmit = async () => {
    if (!url.trim()) return;
    
    setLoading(true);
    setStatus('validating');
    setErrorMessage('');
    setProgress(0);
    setProgressText('Validating link...');
    
    try {
      const trimmedUrl = url.trim();
      let media;

      if (isGoogleDriveUrl(trimmedUrl)) {
        media = await handleGoogleDriveUpload(trimmedUrl);
      } else {
        setProgressText('Adding link...');
        media = await handleDirectUrlUpload(trimmedUrl);
      }

      setStatus('success');
      setProgressText('Success!');
      
      onMediaAdded({
        id: media.id,
        url: media.url,
        path: media.path,
        type: media.type,
      });
      
      const isGDrive = isGoogleDriveUrl(trimmedUrl);
      const sizeInfo = media.size ? ` (${formatFileSize(media.size)})` : '';
      
      toast({
        title: 'Added',
        description: `${media.type === 'VIDEO' ? 'Video' : 'Image'}${sizeInfo} ${isGDrive ? 'downloaded and uploaded' : 'added'} successfully`,
      });
      
      setTimeout(() => {
        setUrl('');
        setStatus('idle');
        setProgress(0);
        setProgressText('');
      }, 1500);
      
    } catch (error: any) {
      console.error('URL media error:', error);
      setStatus('error');
      setErrorMessage(error.message || 'Failed to add media from URL');
      toast({
        title: 'Error',
        description: error.message || 'Failed to add media',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  const isProcessing = status === 'validating' || status === 'downloading' || status === 'uploading';

  return (
    <div className="space-y-3">
      <Label className="text-sm text-muted-foreground flex items-center gap-1.5">
        <Link2 className="h-3.5 w-3.5" />
        Add from URL (Google Drive or direct link)
      </Label>
      
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input
            type="url"
            placeholder="https://drive.google.com/file/d/... or direct URL"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (status !== 'idle') {
                setStatus('idle');
                setProgress(0);
                setProgressText('');
              }
            }}
            disabled={disabled || loading}
            className="pr-8"
            dir="ltr"
          />
          <AnimatePresence>
            {status === 'success' && (
              <motion.div
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0 }}
                className="absolute right-2 top-1/2 -translate-y-1/2"
              >
                <CheckCircle2 className="h-4 w-4 text-green-500" />
              </motion.div>
            )}
            {status === 'error' && (
              <motion.div
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0 }}
                className="absolute right-2 top-1/2 -translate-y-1/2"
              >
                <AlertCircle className="h-4 w-4 text-destructive" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        
        <Button
          type="button"
          variant="secondary"
          onClick={handleSubmit}
          disabled={disabled || loading || !url.trim()}
          className="min-w-[80px]"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <Cloud className="h-4 w-4 mr-1" />
              Add
            </>
          )}
        </Button>
      </div>
      
      <AnimatePresence>
        {isProcessing && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-2"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <Loader2 className="h-3 w-3 animate-spin" />
                {progressText}
              </span>
              <span className="text-muted-foreground font-mono">
                {Math.round(progress)}%
              </span>
            </div>
            <Progress value={progress} className="h-2" />
          </motion.div>
        )}
        
        {status === 'success' && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-2 text-xs text-green-600"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>File uploaded successfully - will be deleted after publishing to save space</span>
          </motion.div>
        )}
        
        {errorMessage && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="text-xs text-destructive"
          >
            {errorMessage}
          </motion.p>
        )}
      </AnimatePresence>
      
      <p className="text-xs text-muted-foreground">
        💡 For Google Drive: Make sure the file is shared as "Anyone with the link" - the file will be downloaded and uploaded automatically, then deleted after publishing
      </p>
    </div>
  );
}
