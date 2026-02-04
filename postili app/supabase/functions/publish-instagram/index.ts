import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface InstagramCredentials {
  access_token: string;
  ig_user_id: string;
  page_id: string;
  expires_at?: string;
}

interface MediaAsset {
  id: string;
  public_url: string | null;
  storage_path: string;
  type: 'IMAGE' | 'VIDEO';
  meta?: { prepared?: boolean };
}

interface PublishRequest {
  job_id: string;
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
    console.log('[Instagram] Downloading external file:', url);
    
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
    console.error('[Instagram] Download error:', error);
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

  console.log('[Instagram] Preparing external media:', asset.id);
  
  const externalUrl = asset.storage_path?.replace('external:', '') || asset.public_url || '';
  const downloaded = await downloadExternalFile(externalUrl);
  
  if (!downloaded) {
    console.error('[Instagram] Failed to download external file');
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
      console.error('[Instagram] Fly upload error:', await res.text());
      return null;
    }
    const publicUrl = `${flyBase}/media/${storagePath}`;
    await (supabase as any).from('media_assets').update({
      storage_path: storagePath,
      storage_provider: 'FLY',
      public_url: publicUrl,
      meta: { prepared: true, prepared_at: new Date().toISOString(), original_external_url: externalUrl },
    }).eq('id', asset.id);
    console.log('[Instagram] Media prepared:', publicUrl);
    return publicUrl;
  } else {
    const { error: uploadError } = await supabase.storage
      .from('media')
      .upload(storagePath, downloaded.buffer, { contentType: downloaded.contentType, upsert: false });
    if (uploadError) {
      console.error('[Instagram] Upload error:', uploadError);
      return null;
    }
    const { data: urlData } = supabase.storage.from('media').getPublicUrl(storagePath);
    await (supabase as any).from('media_assets').update({
      storage_path: storagePath,
      storage_provider: 'SUPABASE',
      public_url: urlData.publicUrl,
      meta: { prepared: true, prepared_at: new Date().toISOString(), original_external_url: externalUrl },
    }).eq('id', asset.id);
    console.log('[Instagram] Media prepared:', urlData.publicUrl);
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

  // Parse request body once at the beginning
  let parsedBody: PublishRequest | null = null;
  try {
    parsedBody = await req.json() as PublishRequest;
  } catch (parseError) {
    console.error('[Instagram] Failed to parse request body:', parseError);
    return new Response(JSON.stringify({ error: 'Invalid request body' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const job_id = parsedBody?.job_id;

  if (!job_id) {
    return new Response(JSON.stringify({ error: 'Missing job_id' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let postTargetId: string | null = null;

  try {
    console.log(`[Instagram] Processing job: ${job_id}`);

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

    if (account.platform !== 'INSTAGRAM') {
      throw new Error('Invalid platform for this publisher');
    }

    const credentials = account.credentials_encrypted as InstagramCredentials;
    const caption = postTarget.caption_override || post.default_caption || '';
    const firstComment = postTarget.first_comment_override || post.first_comment;

    // Fetch media for this post
    const { data: postMedia } = await supabase
      .from('post_media')
      .select('media_asset_id, order_index, media_asset:media_assets(id, public_url, storage_path, type, meta)')
      .eq('post_id', post.id)
      .order('order_index', { ascending: true });

    // Get workspace_id for media preparation
    const workspaceId = post.workspace_id;

    // Update job status
    await supabase
      .from('publish_jobs')
      .update({ status: 'RUNNING', attempts: job.attempts + 1 })
      .eq('id', job_id);

    // Prepare all media items (download external URLs to Supabase Storage)
    const preparedMediaItems: { asset: MediaAsset; preparedUrl: string }[] = [];
    
    for (const pm of postMedia || []) {
      if (!pm.media_asset) continue;
      const asset = pm.media_asset as unknown as MediaAsset;
      const preparedUrl = await prepareMediaIfNeeded(supabase, asset, workspaceId);
      if (preparedUrl) {
        preparedMediaItems.push({ asset, preparedUrl });
      }
    }

    const imageItems = preparedMediaItems.filter(item => item.asset.type === 'IMAGE');
    const videoItems = preparedMediaItems.filter(item => item.asset.type === 'VIDEO');

    await supabase.from('publish_logs').insert({
      publish_job_id: job_id,
      level: 'INFO',
      message: 'Starting Instagram publish',
      data: { 
        ig_user_id: credentials.ig_user_id, 
        media_count: preparedMediaItems.length,
        image_count: imageItems.length,
        video_count: videoItems.length 
      }
    });

    let mediaId: string;

    // Determine publish type: Carousel (multiple images), Single Image, or Video
    if (imageItems.length > 1) {
      // CAROUSEL POST (multiple images)
      console.log(`[Instagram] Publishing carousel with ${imageItems.length} images`);

      // Step 1: Create individual item containers for each image
      const childContainerIds: string[] = [];

      for (const item of imageItems) {
        const childContainerResponse = await fetch(
          `https://graph.facebook.com/v21.0/${credentials.ig_user_id}/media`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              image_url: item.preparedUrl,
              is_carousel_item: true,
              access_token: credentials.access_token
            })
          }
        );

        const childResult = await childContainerResponse.json();
        if (childResult.error) {
          console.error('[Instagram] Child container error:', childResult.error);
          throw new Error(`Failed to create carousel item: ${childResult.error.message}`);
        }

        childContainerIds.push(childResult.id);
        console.log(`[Instagram] Created carousel item container: ${childResult.id}`);
      }

      await supabase.from('publish_logs').insert({
        publish_job_id: job_id,
        level: 'INFO',
        message: 'Carousel item containers created',
        data: { child_container_ids: childContainerIds }
      });

      // Step 2: Create the carousel container
      const carouselContainerResponse = await fetch(
        `https://graph.facebook.com/v21.0/${credentials.ig_user_id}/media`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            media_type: 'CAROUSEL',
            caption: caption,
            children: childContainerIds.join(','),
            access_token: credentials.access_token
          })
        }
      );

      const carouselContainerResult = await carouselContainerResponse.json();
      if (carouselContainerResult.error) {
        throw new Error(`Failed to create carousel: ${carouselContainerResult.error.message}`);
      }

      const carouselContainerId = carouselContainerResult.id;
      console.log(`[Instagram] Created carousel container: ${carouselContainerId}`);

      await supabase.from('publish_logs').insert({
        publish_job_id: job_id,
        level: 'INFO',
        message: 'Carousel container created',
        data: { carousel_container_id: carouselContainerId }
      });

      // Step 3: Publish the carousel
      const publishResponse = await fetch(
        `https://graph.facebook.com/v21.0/${credentials.ig_user_id}/media_publish`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            creation_id: carouselContainerId,
            access_token: credentials.access_token
          })
        }
      );

      const publishResult = await publishResponse.json();
      if (publishResult.error) {
        throw new Error(publishResult.error.message);
      }
      mediaId = publishResult.id;

      await supabase.from('publish_logs').insert({
        publish_job_id: job_id,
        level: 'INFO',
        message: 'Carousel published successfully',
        data: { media_id: mediaId, item_count: imageItems.length }
      });

    } else {
      // SINGLE MEDIA POST (image or video)
      let mediaUrl: string | null = null;
      let mediaType: 'IMAGE' | 'VIDEO' = 'IMAGE';
      
      if (preparedMediaItems.length > 0) {
        const firstItem = preparedMediaItems[0];
        mediaUrl = firstItem.preparedUrl;
        mediaType = firstItem.asset.type || 'IMAGE';
      } else if (post.link_url) {
        mediaUrl = post.link_url;
      }

      if (!mediaUrl) {
        throw new Error('Instagram requires an image or video URL. Please add media to your post.');
      }

      console.log(`[Instagram] Publishing single ${mediaType}: ${mediaUrl}`);

      // Step 1: Create media container based on type
      let containerBody: Record<string, string>;
      
      if (mediaType === 'VIDEO') {
        containerBody = {
          video_url: mediaUrl,
          caption: caption,
          media_type: 'REELS',
          access_token: credentials.access_token
        };
      } else {
        containerBody = {
          image_url: mediaUrl,
          caption: caption,
          access_token: credentials.access_token
        };
      }

      const containerResponse = await fetch(
        `https://graph.facebook.com/v21.0/${credentials.ig_user_id}/media`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(containerBody)
        }
      );

      const containerResult = await containerResponse.json();
      if (containerResult.error) {
        throw new Error(containerResult.error.message);
      }
      const mediaContainerId = containerResult.id;

      await supabase.from('publish_logs').insert({
        publish_job_id: job_id,
        level: 'INFO',
        message: `${mediaType} container created`,
        data: { container_id: mediaContainerId, media_type: mediaType }
      });

      // For videos, wait for processing
      if (mediaType === 'VIDEO') {
        let isReady = false;
        let attempts = 0;
        const maxAttempts = 30;

        while (!isReady && attempts < maxAttempts) {
          await new Promise(resolve => setTimeout(resolve, 10000));
          
          const statusResponse = await fetch(
            `https://graph.facebook.com/v21.0/${mediaContainerId}?fields=status_code&access_token=${credentials.access_token}`
          );
          const statusResult = await statusResponse.json();
          
          console.log(`[Instagram] Video status check ${attempts + 1}: ${statusResult.status_code}`);
          
          if (statusResult.status_code === 'FINISHED') {
            isReady = true;
          } else if (statusResult.status_code === 'ERROR') {
            throw new Error('Video processing failed on Instagram');
          }
          
          attempts++;
        }

        if (!isReady) {
          throw new Error('Video processing timeout - please try again');
        }
      }

      // Step 2: Publish the container
      const publishResponse = await fetch(
        `https://graph.facebook.com/v21.0/${credentials.ig_user_id}/media_publish`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            creation_id: mediaContainerId,
            access_token: credentials.access_token
          })
        }
      );

      const publishResult = await publishResponse.json();
      if (publishResult.error) {
        throw new Error(publishResult.error.message);
      }
      mediaId = publishResult.id;

      await supabase.from('publish_logs').insert({
        publish_job_id: job_id,
        level: 'INFO',
        message: `${mediaType} published successfully`,
        data: { media_id: mediaId }
      });
    }

    // Post first comment if provided
    if (firstComment && mediaId) {
      try {
        const commentResponse = await fetch(
          `https://graph.facebook.com/v21.0/${mediaId}/comments`,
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
        console.error('[Instagram] Comment error:', commentError);
      }
    }

    // Update statuses
    await supabase
      .from('publish_jobs')
      .update({ status: 'SUCCESS' })
      .eq('id', job_id);

    await supabase
      .from('post_targets')
      .update({ status: 'PUBLISHED', platform_post_id: mediaId })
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

    return new Response(JSON.stringify({ success: true, media_id: mediaId }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Instagram] Error:', err);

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
    
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
