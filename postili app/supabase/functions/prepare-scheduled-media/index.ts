import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Extract file ID from various Google Drive URL formats
function extractGoogleDriveFileId(url: string): string | null {
  const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch) return fileMatch[1];
  
  const idMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch) return idMatch[1];
  
  return null;
}

// Download file from external URL
async function downloadExternalFile(url: string): Promise<{ buffer: ArrayBuffer; contentType: string } | null> {
  try {
    // Check if it's a Google Drive URL
    if (url.includes('drive.google.com')) {
      const fileId = extractGoogleDriveFileId(url);
      if (!fileId) return null;
      
      const downloadUrl = `https://drive.google.com/uc?export=download&id=${fileId}&confirm=t`;
      const response = await fetch(downloadUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        redirect: 'follow',
      });

      if (!response.ok) return null;
      
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('text/html')) return null; // Got HTML instead of file
      
      return {
        buffer: await response.arrayBuffer(),
        contentType,
      };
    }

    // Direct URL
    const response = await fetch(url);
    if (!response.ok) return null;

    return {
      buffer: await response.arrayBuffer(),
      contentType: response.headers.get('content-type') || 'application/octet-stream',
    };
  } catch (error) {
    console.error('[PrepareMedia] Download error:', error);
    return null;
  }
}

// Detect media type from content-type
function getMediaType(contentType: string): 'IMAGE' | 'VIDEO' {
  if (contentType.startsWith('image/')) return 'IMAGE';
  return 'VIDEO'; // Default to video for unknown types
}

// Generate storage path
function generateStoragePath(workspaceId: string, contentType: string, mediaType: 'IMAGE' | 'VIDEO'): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  
  const extensions: Record<string, string> = {
    'video/mp4': 'mp4',
    'video/quicktime': 'mov',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
  };
  
  const ext = extensions[contentType] || (mediaType === 'VIDEO' ? 'mp4' : 'jpg');
  return `${workspaceId}/prepared-${timestamp}-${random}.${ext}`;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    let body: { post_id?: string; immediate?: boolean } = {};
    try {
      body = await req.json();
    } catch {
      // No body is fine
    }

    const { post_id, immediate } = body;

    console.log('[PrepareMedia] Starting preparation', { post_id, immediate });

    let postsToProcess: any[] = [];

    if (post_id) {
      // Immediate preparation for a specific post (edited within 30 min of publish)
      const { data, error } = await supabase
        .from('posts')
        .select(`
          id,
          workspace_id,
          scheduled_at,
          post_media:post_media(
            id,
            media_asset:media_assets(id, storage_path, storage_provider, public_url, type, meta)
          )
        `)
        .eq('id', post_id)
        .single();

      if (error) throw new Error(`Failed to fetch post: ${error.message}`);
      if (data) postsToProcess = [data];
    } else {
      // Regular scheduled check - find posts due within 30 minutes
      const thirtyMinutesFromNow = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      const now = new Date().toISOString();

      const { data, error } = await supabase
        .from('posts')
        .select(`
          id,
          workspace_id,
          scheduled_at,
          post_media:post_media(
            id,
            media_asset:media_assets(id, storage_path, storage_provider, public_url, type, meta)
          )
        `)
        .eq('status', 'SCHEDULED')
        .lte('scheduled_at', thirtyMinutesFromNow)
        .gte('scheduled_at', now)
        .limit(20);

      if (error) throw new Error(`Failed to fetch posts: ${error.message}`);
      postsToProcess = data || [];
    }

    console.log(`[PrepareMedia] Found ${postsToProcess.length} posts to process`);

    let prepared = 0;
    let failed = 0;

    for (const post of postsToProcess) {
      for (const pm of post.post_media || []) {
        const asset = pm.media_asset as any;
        
        // Skip if not an external URL or already prepared
        if (!asset?.storage_path?.startsWith('external:')) continue;
        if (asset.meta?.prepared && !immediate) continue;

        const externalUrl = asset.storage_path.replace('external:', '');
        console.log(`[PrepareMedia] Preparing asset ${asset.id} from ${externalUrl}`);

        // Download the file
        const downloaded = await downloadExternalFile(externalUrl);
        
        if (!downloaded) {
          console.error(`[PrepareMedia] Failed to download: ${externalUrl}`);
          failed++;
          continue;
        }

        // Determine media type
        const mediaType = getMediaType(downloaded.contentType);
        
        // Generate storage path
        const storagePath = generateStoragePath(post.workspace_id, downloaded.contentType, mediaType);

        // Upload to Fly media server
        const flyBase = Deno.env.get('FLY_MEDIA_BASE_URL') || '';
        if (!flyBase) {
          console.error('[PrepareMedia] Missing FLY_MEDIA_BASE_URL');
          failed++;
          continue;
        }
        const uploadRes = await fetch(`${flyBase}/upload?path=${encodeURIComponent(storagePath)}&contentType=${encodeURIComponent(downloaded.contentType)}`, {
          method: 'POST',
          headers: { 'Content-Type': downloaded.contentType },
          body: downloaded.buffer,
        });
        if (!uploadRes.ok) {
          console.error('[PrepareMedia] Fly upload error:', await uploadRes.text());
          failed++;
          continue;
        }
        const publicUrl = `${flyBase}/media/${storagePath}`;

        // Update the media asset
        const { error: updateError } = await supabase
          .from('media_assets')
          .update({
            storage_path: storagePath,
            storage_provider: 'FLY',
            public_url: publicUrl,
            meta: {
              ...asset.meta,
              prepared: true,
              prepared_at: new Date().toISOString(),
              original_external_url: externalUrl,
            },
          })
          .eq('id', asset.id);

        if (updateError) {
          console.error(`[PrepareMedia] Update error:`, updateError);
          failed++;
          continue;
        }

        console.log(`[PrepareMedia] Successfully prepared asset ${asset.id}`);
        prepared++;
      }
    }

    return new Response(JSON.stringify({ 
      success: true,
      prepared,
      failed,
      checked_posts: postsToProcess.length
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const err = error as Error;
    console.error('[PrepareMedia] Error:', err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
