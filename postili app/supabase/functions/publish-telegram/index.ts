import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface TelegramCredentials {
  chat_id: string;
}

interface PublishRequest {
  job_id: string;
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
    console.log('[Telegram] Downloading external file:', url);
    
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
    console.error('[Telegram] Download error:', error);
    return null;
  }
}

async function prepareMediaIfNeeded(
  supabase: any,
  asset: MediaAsset,
  workspaceId: string
): Promise<string | null> {
  // If already a valid Supabase URL, return it
  if (!asset.storage_path?.startsWith('external:') && asset.public_url && !asset.public_url.includes('drive.google.com')) {
    return asset.public_url;
  }

  console.log('[Telegram] Preparing external media:', asset.id);
  
  const externalUrl = asset.storage_path?.replace('external:', '') || asset.public_url || '';
  const downloaded = await downloadExternalFile(externalUrl);
  
  if (!downloaded) {
    console.error('[Telegram] Failed to download external file');
    return null;
  }

  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  const ext = downloaded.contentType.includes('video') ? 'mp4' : 'jpg';
  const storagePath = `${workspaceId}/prepared-${timestamp}-${random}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('media')
    .upload(storagePath, downloaded.buffer, { contentType: downloaded.contentType, upsert: false });

  if (uploadError) {
    console.error('[Telegram] Upload error:', uploadError);
    return null;
  }

  const { data: urlData } = supabase.storage.from('media').getPublicUrl(storagePath);

  await (supabase as any).from('media_assets').update({
    storage_path: storagePath,
    storage_provider: 'SUPABASE',
    public_url: urlData.publicUrl,
    meta: { prepared: true, prepared_at: new Date().toISOString(), original_external_url: externalUrl },
  }).eq('id', asset.id);

  console.log('[Telegram] Media prepared:', urlData.publicUrl);
  return urlData.publicUrl;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Parse request body once at the beginning
  let parsedBody: PublishRequest | null = null;
  try {
    parsedBody = await req.json() as PublishRequest;
  } catch (parseError) {
    console.error('[Telegram] Failed to parse request body:', parseError);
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

  try {
    console.log(`[Telegram] Processing job: ${job_id}`);

    // Fetch job with all related data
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
    const post = postTarget.post;
    const account = postTarget.social_account;

    if (account.platform !== 'TELEGRAM') {
      throw new Error('Invalid platform for this publisher');
    }

    const credentials = account.credentials_encrypted as TelegramCredentials;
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

    // Update job status to running
    await supabase
      .from('publish_jobs')
      .update({ status: 'RUNNING', attempts: job.attempts + 1 })
      .eq('id', job_id);

    // Log start
    await supabase.from('publish_logs').insert({
      publish_job_id: job_id,
      level: 'INFO',
      message: 'Starting Telegram publish',
      data: { chat_id: credentials.chat_id, has_media: !!mediaUrl, media_type: mediaType }
    });

    let messageId: number;

    if (mediaUrl && mediaType === 'VIDEO') {
      // Send video
      console.log(`[Telegram] Sending video: ${mediaUrl}`);
      
      const telegramVideoUrl = `https://api.telegram.org/bot${botToken}/sendVideo`;
      const response = await fetch(telegramVideoUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: credentials.chat_id,
          video: mediaUrl,
          caption: caption,
          parse_mode: 'HTML',
        }),
      });

      const result = await response.json();

      if (!result.ok) {
        throw new Error(result.description || 'Telegram API error');
      }

      messageId = result.result.message_id;
      
    } else if (mediaUrl && mediaType === 'IMAGE') {
      // Send photo with caption
      console.log(`[Telegram] Sending photo: ${mediaUrl}`);
      
      const telegramPhotoUrl = `https://api.telegram.org/bot${botToken}/sendPhoto`;
      const response = await fetch(telegramPhotoUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: credentials.chat_id,
          photo: mediaUrl,
          caption: caption,
          parse_mode: 'HTML',
        }),
      });

      const result = await response.json();

      if (!result.ok) {
        throw new Error(result.description || 'Telegram API error');
      }

      messageId = result.result.message_id;
    } else {
      // Send text message
      const telegramUrl = `https://api.telegram.org/bot${botToken}/sendMessage`;
      const response = await fetch(telegramUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: credentials.chat_id,
          text: caption,
          parse_mode: 'HTML',
          disable_web_page_preview: !post.link_url,
        }),
      });

      const result = await response.json();

      if (!result.ok) {
        throw new Error(result.description || 'Telegram API error');
      }

      messageId = result.result.message_id;
    }

    // Log success
    await supabase.from('publish_logs').insert({
      publish_job_id: job_id,
      level: 'INFO',
      message: `${mediaType === 'VIDEO' ? 'Video' : mediaUrl ? 'Photo' : 'Message'} sent successfully`,
      data: { message_id: messageId }
    });

    // Send first comment as reply if provided
    if (firstComment) {
      const telegramMsgUrl = `https://api.telegram.org/bot${botToken}/sendMessage`;
      const replyResponse = await fetch(telegramMsgUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: credentials.chat_id,
          text: firstComment,
          reply_to_message_id: messageId,
          parse_mode: 'HTML',
        }),
      });

      const replyResult = await replyResponse.json();
      
      await supabase.from('publish_logs').insert({
        publish_job_id: job_id,
        level: replyResult.ok ? 'INFO' : 'WARN',
        message: replyResult.ok ? 'First comment sent' : 'Failed to send first comment',
        data: replyResult
      });
    }

    // Update job and target status
    await supabase
      .from('publish_jobs')
      .update({ status: 'SUCCESS' })
      .eq('id', job_id);

    await supabase
      .from('post_targets')
      .update({ status: 'PUBLISHED', platform_post_id: String(messageId) })
      .eq('id', postTarget.id);

    // Check if all targets are published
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

    console.log(`[Telegram] Job ${job_id} completed successfully`);

    return new Response(JSON.stringify({ success: true, message_id: messageId }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Telegram] Error:', err);

    // Log error and update job status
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

    if (newStatus === 'FAILED' && job?.post_target_id) {
      await supabase
        .from('post_targets')
        .update({ status: 'FAILED' })
        .eq('id', job.post_target_id);
    }

    return new Response(JSON.stringify({ error: err.message || 'Unknown error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
