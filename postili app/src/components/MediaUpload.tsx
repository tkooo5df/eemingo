import { useState, useRef, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ImagePlus, Video, X, Loader2, Play, GripVertical, CheckCircle2, Upload, Link2 } from 'lucide-react';
import { UrlMediaInput } from './UrlMediaInput';
import { useToast } from '@/hooks/use-toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface UploadedMedia {
  id: string;
  url: string;
  path: string;
  type: 'IMAGE' | 'VIDEO';
}

interface MediaUploadProps {
  workspaceId: string;
  media: UploadedMedia[];
  onMediaChange: (media: UploadedMedia[]) => void;
  maxMedia?: number;
}

const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_VIDEO_SIZE = 100 * 1024 * 1024; // 100MB

// Format upload speed in human-readable format
const formatSpeed = (bytesPerSecond: number): string => {
  if (bytesPerSecond < 1024) {
    return `${Math.round(bytesPerSecond)} B/s`;
  } else if (bytesPerSecond < 1024 * 1024) {
    return `${(bytesPerSecond / 1024).toFixed(1)} KB/s`;
  } else {
    return `${(bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/s`;
  }
};

interface SortableMediaItemProps {
  item: UploadedMedia;
  onRemove: (item: UploadedMedia) => void;
  index: number;
  isNew?: boolean;
}

function SortableMediaItem({ item, onRemove, index, isNew }: SortableMediaItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : 1,
  };

  return (
    <motion.div
      ref={setNodeRef}
      style={style}
      initial={isNew ? { opacity: 0, scale: 0.8 } : false}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="relative aspect-square rounded-lg overflow-hidden group bg-muted"
    >
      {/* Drag handle */}
      <div
        {...attributes}
        {...listeners}
        className="absolute top-1 left-1 z-10 p-1 bg-black/60 text-white rounded cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <GripVertical className="h-3 w-3" />
      </div>
      
      {/* Index badge */}
      <motion.div 
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.1, type: 'spring', stiffness: 500 }}
        className="absolute top-1 left-7 z-10 px-1.5 py-0.5 bg-primary text-primary-foreground text-xs rounded-full font-medium"
      >
        {index + 1}
      </motion.div>

      {item.type === 'VIDEO' ? (
        <div className="relative w-full h-full">
          <video
            src={item.url}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
            <Play className="h-8 w-8 text-white" />
          </div>
        </div>
      ) : (
        <img
          src={item.url}
          alt="Preview"
          className="w-full h-full object-cover"
        />
      )}
      <button
        type="button"
        onClick={() => onRemove(item)}
        className="absolute top-1 right-1 p-1 bg-destructive text-destructive-foreground rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <X className="h-3 w-3" />
      </button>
      {item.type === 'VIDEO' && (
        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 bg-black/60 text-white text-xs rounded">
          Video
        </span>
      )}
      
      {/* Success checkmark overlay for new items */}
      {isNew && (
        <motion.div
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ delay: 1, duration: 0.5 }}
          className="absolute inset-0 flex items-center justify-center bg-primary/20 pointer-events-none"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 400, damping: 15 }}
          >
            <CheckCircle2 className="h-10 w-10 text-primary" />
          </motion.div>
        </motion.div>
      )}
    </motion.div>
  );
}

interface UploadProgress {
  fileName: string;
  progress: number;
  status: 'uploading' | 'processing' | 'complete' | 'error';
  uploadedBytes: number;
  totalBytes: number;
  startTime: number;
  speed: number; // bytes per second
}

export function MediaUpload({ workspaceId, media, onMediaChange, maxMedia = 10 }: MediaUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress[]>([]);
  const [newlyAddedIds, setNewlyAddedIds] = useState<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Clear newly added status after animation
  useEffect(() => {
    if (newlyAddedIds.size > 0) {
      const timer = setTimeout(() => {
        setNewlyAddedIds(new Set());
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [newlyAddedIds]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = media.findIndex((item) => item.id === active.id);
      const newIndex = media.findIndex((item) => item.id === over.id);
      const newMedia = arrayMove(media, oldIndex, newIndex);
      onMediaChange(newMedia);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (media.length + files.length > maxMedia) {
      toast({
        title: 'Error',
        description: `You can upload up to ${maxMedia} files`,
        variant: 'destructive',
      });
      return;
    }

    setUploading(true);
    const newMedia: UploadedMedia[] = [];
    const filesArray = Array.from(files);
    
    // Initialize progress for all files
    setUploadProgress(
      filesArray.map(file => ({
        fileName: file.name,
        progress: 0,
        status: 'uploading' as const,
        uploadedBytes: 0,
        totalBytes: file.size,
        startTime: Date.now(),
        speed: 0,
      }))
    );

    try {
      for (let i = 0; i < filesArray.length; i++) {
        const file = filesArray[i];
        const isImage = file.type.startsWith('image/');
        const isVideo = file.type.startsWith('video/');

        // Validate file type
        if (!isImage && !isVideo) {
          setUploadProgress(prev => prev.map((p, idx) => 
            idx === i ? { ...p, status: 'error' as const, progress: 0 } : p
          ));
          toast({
            title: 'Error',
            description: 'Please upload images or videos only',
            variant: 'destructive',
          });
          continue;
        }

        // Validate file size
        const maxSize = isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;
        if (file.size > maxSize) {
          setUploadProgress(prev => prev.map((p, idx) => 
            idx === i ? { ...p, status: 'error' as const, progress: 0 } : p
          ));
          toast({
            title: 'Error',
            description: isVideo 
              ? 'Video is too large (max 100MB)'
              : 'Image is too large (max 10MB)',
            variant: 'destructive',
          });
          continue;
        }

        const startTime = Date.now();

        const fileExt = file.name.split('.').pop();
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
        const filePath = `${workspaceId}/${fileName}`;

        // Get the current session for authenticated upload
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          setUploadProgress(prev => prev.map((p, idx) => 
            idx === i ? { ...p, status: 'error' as const, progress: 0 } : p
          ));
          toast({
            title: 'Authentication Error',
            description: 'Please log in to upload files',
            variant: 'destructive',
          });
          continue;
        }

        // Use XMLHttpRequest for real upload progress
        const uploadResult = await new Promise<{ error: Error | null }>((resolve) => {
          const xhr = new XMLHttpRequest();
          
          xhr.upload.addEventListener('progress', (event) => {
            if (event.lengthComputable) {
              const elapsed = (Date.now() - startTime) / 1000; // seconds
              const speed = elapsed > 0 ? event.loaded / elapsed : 0;
              const progress = (event.loaded / event.total) * 100;
              
              setUploadProgress(prev => prev.map((p, idx) => 
                idx === i ? { 
                  ...p, 
                  progress: Math.min(progress, 95), // Cap at 95% until complete
                  uploadedBytes: event.loaded,
                  totalBytes: event.total,
                  speed,
                } : p
              ));
            }
          });

          xhr.addEventListener('load', () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve({ error: null });
            } else {
              const details = xhr.responseText || xhr.statusText || 'Unknown error';
              resolve({ error: new Error(`Upload failed (${xhr.status}): ${details}`) });
            }
          });

          xhr.addEventListener('error', () => {
            resolve({ error: new Error('Upload failed') });
          });

          // Upload to Fly server: raw bytes to /upload
          const serverOrigin = window.location.origin;
          const contentType = file.type || 'application/octet-stream';
          xhr.open('POST', `${serverOrigin}/upload?path=${encodeURIComponent(filePath)}&contentType=${encodeURIComponent(contentType)}`);
          xhr.setRequestHeader('Content-Type', contentType);
          xhr.send(file);
        });

        if (uploadResult.error) {
          console.error('Upload error:', uploadResult.error);
          setUploadProgress(prev => prev.map((p, idx) => 
            idx === i ? { ...p, status: 'error' as const, progress: 0 } : p
          ));
          toast({
            title: 'Upload Error',
            description: uploadResult.error.message,
            variant: 'destructive',
          });
          continue;
        }

        // Set to processing
        setUploadProgress(prev => prev.map((p, idx) => 
          idx === i ? { ...p, status: 'processing' as const, progress: 95 } : p
        ));

        // Get public URL from Fly server
        const publicUrl = `${window.location.origin}/media/${filePath}`;

        // Create media asset record
        const { data: mediaAsset, error: assetError } = await supabase
          .from('media_assets')
          .insert({
            workspace_id: workspaceId,
            storage_path: filePath,
            public_url: publicUrl,
            type: isVideo ? 'VIDEO' : 'IMAGE',
            storage_provider: 'FLY',
            meta: { originalName: file.name, size: file.size, mimeType: file.type },
          })
          .select()
          .single();

        if (assetError) {
          console.error('Asset creation error:', assetError);
          setUploadProgress(prev => prev.map((p, idx) => 
            idx === i ? { ...p, status: 'error' as const, progress: 0 } : p
          ));
          continue;
        }

        // Set to complete
        setUploadProgress(prev => prev.map((p, idx) => 
          idx === i ? { ...p, status: 'complete' as const, progress: 100 } : p
        ));

        newMedia.push({
          id: mediaAsset.id,
          url: publicUrl,
          path: filePath,
          type: isVideo ? 'VIDEO' : 'IMAGE',
        });
      }

      // Mark newly added items for animation
      setNewlyAddedIds(new Set(newMedia.map(m => m.id)));
      onMediaChange([...media, ...newMedia]);

      if (newMedia.length > 0) {
        const imageCount = newMedia.filter(m => m.type === 'IMAGE').length;
        const videoCount = newMedia.filter(m => m.type === 'VIDEO').length;
        const parts = [];
        if (imageCount > 0) parts.push(`${imageCount} image${imageCount > 1 ? 's' : ''}`);
        if (videoCount > 0) parts.push(`${videoCount} video${videoCount > 1 ? 's' : ''}`);
        
        toast({
          title: 'Upload Complete',
          description: `Successfully uploaded ${parts.join(' and ')}`,
        });
      }
    } catch (error: any) {
      console.error('Upload error:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to upload files',
        variant: 'destructive',
      });
    } finally {
      // Clear progress after a delay
      setTimeout(() => {
        setUploadProgress([]);
        setUploading(false);
      }, 1000);
      
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const removeMedia = async (mediaToRemove: UploadedMedia) => {
    try {
      // If hosted on Supabase, delete from storage. If hosted on Fly, skip storage delete.
      const isSupabasePublicUrl = mediaToRemove.url.includes('/storage/v1/object/public/media/');
      if (isSupabasePublicUrl) {
        await supabase.storage.from('media').remove([mediaToRemove.path]);
      }
      
      // Delete media asset record
      await supabase.from('media_assets').delete().eq('id', mediaToRemove.id);

      onMediaChange(media.filter(m => m.id !== mediaToRemove.id));
    } catch (error) {
      console.error('Delete error:', error);
    }
  };

  const imageCount = media.filter(m => m.type === 'IMAGE').length;
  const videoCount = media.filter(m => m.type === 'VIDEO').length;

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* Upload progress indicators */}
      <AnimatePresence>
        {uploadProgress.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-2 overflow-hidden"
          >
            {uploadProgress.map((item, index) => (
              <motion.div
                key={`${item.fileName}-${index}`}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.1 }}
                className="bg-muted/50 rounded-lg p-3 space-y-2"
              >
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2 truncate flex-1">
                    {item.status === 'complete' ? (
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 500 }}
                      >
                        <CheckCircle2 className="h-4 w-4 text-green-500" />
                      </motion.div>
                    ) : item.status === 'error' ? (
                      <X className="h-4 w-4 text-destructive" />
                    ) : (
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    )}
                    <span className="truncate">{item.fileName}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.status === 'uploading' && item.speed > 0 && (
                      <span className="text-xs text-muted-foreground">
                        {formatSpeed(item.speed)}
                      </span>
                    )}
                    <motion.span
                      key={Math.round(item.progress)}
                      initial={{ opacity: 0.5, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {item.status === 'complete' ? 'Done' : 
                       item.status === 'error' ? 'Failed' :
                       item.status === 'processing' ? 'Processing...' :
                       `${Math.round(item.progress)}%`}
                    </motion.span>
                  </div>
                </div>
                <div className="relative h-1.5 bg-muted rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ 
                      width: `${item.progress}%`,
                      backgroundColor: item.status === 'complete' ? 'hsl(var(--primary))' :
                                       item.status === 'error' ? 'hsl(var(--destructive))' :
                                       'hsl(var(--primary))'
                    }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className="absolute inset-y-0 left-0 rounded-full"
                  />
                  {item.status === 'uploading' && (
                    <motion.div
                      animate={{ x: ['-100%', '200%'] }}
                      transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
                      className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                    />
                  )}
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Media previews with drag and drop */}
      <AnimatePresence mode="popLayout">
        {media.length > 0 && (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={media.map(m => m.id)} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-3 gap-2">
                {media.map((item, index) => (
                  <SortableMediaItem
                    key={item.id}
                    item={item}
                    onRemove={removeMedia}
                    index={index}
                    isNew={newlyAddedIds.has(item.id)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </AnimatePresence>

      {/* Carousel hint */}
      {media.length > 1 && media.every(m => m.type === 'IMAGE') && (
        <motion.p 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-xs text-primary bg-primary/10 rounded-lg px-3 py-2 text-center"
        >
          ✨ {media.length} images will be posted as Carousel on Instagram
        </motion.p>
      )}

      {/* URL Input for Google Drive / External URLs */}
      {media.length < maxMedia && (
        <UrlMediaInput
          workspaceId={workspaceId}
          disabled={uploading}
          onMediaAdded={(newItem) => {
            setNewlyAddedIds(new Set([newItem.id]));
            onMediaChange([...media, newItem]);
          }}
        />
      )}

      {/* Upload button */}
      {media.length < maxMedia && (
        <motion.div whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }}>
          <Button
            type="button"
            variant="outline"
            className="w-full relative overflow-hidden group"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            <motion.div
              className="absolute inset-0 bg-primary/5"
              initial={{ x: '-100%' }}
              whileHover={{ x: '100%' }}
              transition={{ duration: 0.5 }}
            />
            {uploading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <Upload className="mr-2 h-4 w-4 group-hover:scale-110 transition-transform" />
                Upload from Device ({media.length}/{maxMedia})
              </>
            )}
          </Button>
        </motion.div>
      )}

      {/* Stats and instructions */}
      {media.length > 0 && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center space-y-1"
        >
          <p className="text-xs text-muted-foreground">
            {imageCount > 0 && `${imageCount} image${imageCount > 1 ? 's' : ''}`}
            {imageCount > 0 && videoCount > 0 && ' • '}
            {videoCount > 0 && `${videoCount} video${videoCount > 1 ? 's' : ''}`}
          </p>
          <p className="text-xs text-muted-foreground">
            Drag to reorder media
          </p>
        </motion.div>
      )}
    </div>
  );
}
