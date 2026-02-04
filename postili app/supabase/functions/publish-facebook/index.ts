import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface FacebookCredentials {
  access_token: string;
  page_id: string;
  user_token?: string;
  expires_at?: string;
}

interface MediaAsset {
  id: string;
  public_url: string | null;
  storage_path: string;
  type: 'IMAGE' | 'VIDEO';
  meta?: { prepared?: boolean };
}

// Inline media preparation functions
function extractGoogleDriveFileId(url: string): string | null {
  const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch) return fileMatch[1];
  const idMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch) return idMatch[1];
  const exportMatch = url.match(/export=download&id=([a-zA-Z0-9_-]+)/);
  if (exportMatch) return exportMatch[1];
  return null;
}

async function downloadExternalFile(url: string): Promise<{ buffer: ArrayBuffer; contentType: string } | null> {
  try {
    console.log('[Facebook] Downloading external file:', url);
    
    if (url.includes('drive.google.com') || url.includes('google.com')) {
      const fileId = extractGoogleDriveFileId(url);
      if (!fileId) return null;
      
      const downloadUrl = `https://drive.google.com/uc?export=download&id=${fileId}&confirm=t`;
      const response = await fetch(downloadUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        redirect: 'follow',
      });

      if (!response.ok) return null;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('text/html')) return null;
      
      return { buffer: await response.arrayBuffer(), contentType: contentType || 'video/mp4' };
    }

    const response = await fetch(url);
    if (!response.ok) return null;
    return { buffer: await response.arrayBuffer(), contentType: response.headers.get('content-type') || 'video/mp4' };
  } catch (error) {
    console.error('[Facebook] Download error:', error);
    return null;
  }
}

async function prepareMediaIfNeeded(
  supabase: any,
  asset: MediaAsset,
  workspaceId: string
): Promise<string | null> {
  if (!asset.storage_path?.startsWith('external:') && asset.public_url && !asset.public_url.includes('drive.google.com')) {
    return asset.public_url;
  }

  console.log('[Facebook] Preparing external media:', asset.id);
  
  const externalUrl = asset.storage_path?.replace('external:', '') || asset.public_url || '';
  const downloaded = await downloadExternalFile(externalUrl);
  
  if (!downloaded) {
    console.error('[Facebook] Failed to download external file');
    return null;
  }

  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  const ext = downloaded.contentType.includes('video') ? 'mp4' : 'jpg';
  const storagePath = `${workspaceId}/prepared-${timestamp}-${random}.${ext}`;

  const flyBase = Deno.env.get('FLY_MEDIA_BASE_URL') || '';
  if (flyBase) {
    const res = await fetch(`${flyBase}/upload?path=${encodeURIComponent(storagePath)}&contentType=${encodeURIComponent(downloaded.contentType)}`, {
      method: 'POST',
      headers: { 'Content-Type': downloaded.contentType },
      body: downloaded.buffer,
    });
    if (!res.ok) {
      console.error('[Facebook] Fly upload error:', await res.text());
      return null;
    }
    const publicUrl = `${flyBase}/media/${storagePath}`;
    await (supabase as any).from('media_assets').update({
      storage_path: storagePath,
      storage_provider: 'FLY',
      public_url: publicUrl,
      meta: { prepared: true, prepared_at: new Date().toISOString(), original_external_url: externalUrl },
    }).eq('id', asset.id);
    console.log('[Facebook] Media prepared:', publicUrl);
    return publicUrl;
  } else {
    const { error: uploadError } = await supabase.storage
      .from('media')
      .upload(storagePath, downloaded.buffer, { contentType: downloaded.contentType, upsert: false });
    if (uploadError) {
      console.error('[Facebook] Upload error:', uploadError);
      return null;
    }
    const { data: urlData } = supabase.storage.from('media').getPublicUrl(storagePath);
    await (supabase as any).from('media_assets').update({
      storage_path: storagePath,
      storage_provider: 'SUPABASE',
      public_url: urlData.publicUrl,
      meta: { prepared: true, prepared_at: new Date().toISOString(), original_external_url: externalUrl },
    }).eq('id', asset.id);
    console.log('[Facebook] Media prepared:', urlData.publicUrl);
    return urlData.publicUrl;
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  let job_id: string | null = null;
  let postTargetId: string | null = null;

  try {
    const body = await req.json();
    job_id = body.job_id;
    
    if (!job_id) {
      return new Response(JSON.stringify({ error: 'Missing job_id' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    console.log(`[Facebook] Processing job: ${job_id}`);

    // Fetch job with all related data including media
    const { data: job, error: jobError } = await supabase
      .from('publish_jobs')
      .select(`
        *,
        post_target:post_targets(
          *,
          post:posts(*),
          social_account:social_accounts(*)
        )
      `)
      .eq('id', job_id)
      .single();

    if (jobError || !job) {
      throw new Error(`Job not found: ${jobError?.message}`);
    }

    const postTarget = job.post_target;
    postTargetId = postTarget.id;
    const post = postTarget.post;
    const account = postTarget.social_account;

    if (account.platform !== 'FACEBOOK') {
      throw new Error('Invalid platform for this publisher');
    }

    const credentials = account.credentials_encrypted as FacebookCredentials;
    const caption = postTarget.caption_override || post.default_caption || '';
    const firstComment = postTarget.first_comment_override || post.first_comment;

    // Get workspace_id for media preparation
    const workspaceId = post.workspace_id;

    // Fetch media for this post
    const { data: postMedia } = await supabase
      .from('post_media')
      .select('media_asset_id, order_index, media_asset:media_assets(id, public_url, storage_path, type, meta)')
      .eq('post_id', post.id)
      .order('order_index', { ascending: true });

    // Get first media item and prepare if needed
    let mediaUrl: string | null = null;
    let mediaType: 'IMAGE' | 'VIDEO' = 'IMAGE';
    
    if (postMedia && postMedia.length > 0 && postMedia[0].media_asset) {
      const mediaAsset = postMedia[0].media_asset as unknown as MediaAsset;
      mediaType = mediaAsset.type || 'IMAGE';
      
      // Prepare media if it's an external URL
      mediaUrl = await prepareMediaIfNeeded(supabase, mediaAsset, workspaceId);
      
      if (!mediaUrl) {
        throw new Error('Failed to prepare media for publishing. External file could not be downloaded.');
      }
    }

    // Update job status
    await supabase
      .from('publish_jobs')
      .update({ status: 'RUNNING', attempts: job.attempts + 1 })
      .eq('id', job_id);

    await supabase.from('publish_logs').insert({
      publish_job_id: job_id,
      level: 'INFO',
      message: 'Starting Facebook publish',
      data: { page_id: credentials.page_id, has_media: !!mediaUrl, media_type: mediaType }
    });

    let postId: string;

    // Determine post type: video, photo, link, or text
    if (mediaUrl && mediaType === 'VIDEO') {
      // Video post
      console.log(`[Facebook] Publishing video: ${mediaUrl}`);
      
      const response = await fetch(
        `https://graph.facebook.com/v21.0/${credentials.page_id}/videos`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            file_url: mediaUrl,
            description: caption,
            access_token: credentials.access_token
          })
        }
      );

      const result = await response.json();
      if (result.error) {
        throw new Error(result.error.message);
      }
      postId = result.id;
      
      await supabase.from('publish_logs').insert({
        publish_job_id: job_id,
        level: 'INFO',
        message: 'Video uploaded to Facebook',
        data: { video_id: postId }
      });
      
    } else if (mediaUrl && mediaType === 'IMAGE') {
      // Photo post
      console.log(`[Facebook] Publishing photo: ${mediaUrl}`);
      
      const response = await fetch(
        `https://graph.facebook.com/v21.0/${credentials.page_id}/photos`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: mediaUrl,
            caption: caption,
            access_token: credentials.access_token
          })
        }
      );

      const result = await response.json();
      if (result.error) {
        throw new Error(result.error.message);
      }
      postId = result.post_id || result.id;
    } else if (post.link_url) {
      // Post with link
      const response = await fetch(
        `https://graph.facebook.com/v21.0/${credentials.page_id}/feed`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: caption,
            link: post.link_url,
            access_token: credentials.access_token
          })
        }
      );

      const result = await response.json();
      if (result.error) {
        throw new Error(result.error.message);
      }
      postId = result.id;
    } else {
      // Text-only post
      const response = await fetch(
        `https://graph.facebook.com/v21.0/${credentials.page_id}/feed`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: caption,
            access_token: credentials.access_token
          })
        }
      );

      const result = await response.json();
      if (result.error) {
        throw new Error(result.error.message);
      }
      postId = result.id;
    }

    await supabase.from('publish_logs').insert({
      publish_job_id: job_id,
      level: 'INFO',
      message: 'Post published successfully',
      data: { post_id: postId }
    });

    // Post first comment if provided
    if (firstComment && postId) {
      try {
        const commentResponse = await fetch(
          `https://graph.facebook.com/v21.0/${postId}/comments`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: firstComment,
              access_token: credentials.access_token
            })
          }
        );

        const commentResult = await commentResponse.json();
        await supabase.from('publish_logs').insert({
          publish_job_id: job_id,
          level: commentResult.error ? 'WARN' : 'INFO',
          message: commentResult.error ? 'Failed to post first comment' : 'First comment posted',
          data: commentResult
        });
      } catch (commentError) {
        console.error('[Facebook] Comment error:', commentError);
      }
    }

    // Update statuses
    await supabase
      .from('publish_jobs')
      .update({ status: 'SUCCESS' })
      .eq('id', job_id);

    await supabase
      .from('post_targets')
      .update({ status: 'PUBLISHED', platform_post_id: postId })
      .eq('id', postTarget.id);

    // Update post status
    const { data: allTargets } = await supabase
      .from('post_targets')
      .select('status')
      .eq('post_id', post.id);

    const allPublished = allTargets?.every(t => t.status === 'PUBLISHED');
    const anyFailed = allTargets?.some(t => t.status === 'FAILED');

    await supabase
      .from('posts')
      .update({ 
        status: allPublished ? 'PUBLISHED' : anyFailed ? 'PARTIALLY_PUBLISHED' : 'SCHEDULED' 
      })
      .eq('id', post.id);

    return new Response(JSON.stringify({ success: true, post_id: postId }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Facebook] Error:', err);

    if (job_id) {
      // Log error to publish_logs
      await supabase.from('publish_logs').insert({
        publish_job_id: job_id,
        level: 'ERROR',
        message: err.message || 'Unknown error',
        data: { stack: err.stack }
      });

      // Check if should retry (max 3 attempts)
      const { data: job } = await supabase
        .from('publish_jobs')
        .select('attempts, post_target_id')
        .eq('id', job_id)
        .single();

      const newStatus = (job?.attempts || 0) < 3 ? 'RETRYING' : 'FAILED';
      
      await supabase
        .from('publish_jobs')
        .update({ 
          status: newStatus, 
          last_error: err.message || 'Unknown error',
          run_at: newStatus === 'RETRYING' 
            ? new Date(Date.now() + 5 * 60 * 1000).toISOString() // Retry in 5 min
            : undefined
        })
        .eq('id', job_id);

      // Update post_target status if failed
      const targetId = postTargetId || job?.post_target_id;
      if (newStatus === 'FAILED' && targetId) {
        await supabase
          .from('post_targets')
          .update({ status: 'FAILED' })
          .eq('id', targetId);
      }
    }
    
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
