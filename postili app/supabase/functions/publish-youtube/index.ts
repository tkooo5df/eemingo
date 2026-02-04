import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ error: 'Invalid JSON body' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const { job_id } = body;

  if (!job_id) {
    return new Response(
      JSON.stringify({ error: 'job_id is required' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    // Fetch job with related data
    const { data: job, error: jobError } = await supabase
      .from('publish_jobs')
      .select(`
        *,
        post_target:post_targets!inner(
          *,
          post:posts!inner(*),
          social_account:social_accounts!inner(*)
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

    // Log start
    await logPublish(supabase, job_id, 'INFO', 'Starting YouTube publish', { post_id: post.id });

    // Get credentials
    const credentials = account.credentials_encrypted;
    let accessToken = credentials.access_token;

    // Check if token needs refresh
    if (new Date(credentials.expires_at) <= new Date()) {
      accessToken = await refreshAccessToken(supabase, account.id, credentials);
    }

    // Get media
    const { data: mediaItems } = await supabase
      .from('post_media')
      .select('*, media_asset:media_assets!inner(*)')
      .eq('post_id', post.id)
      .order('order_index');

    if (!mediaItems || mediaItems.length === 0) {
      throw new Error('No media found for this post. YouTube requires a video.');
    }

    const videoMedia = mediaItems.find((m: any) => m.media_asset.type === 'VIDEO');
    if (!videoMedia) {
      throw new Error('No video found. YouTube posts require a video.');
    }

    const videoUrl = videoMedia.media_asset.public_url;
    if (!videoUrl) {
      throw new Error('Video URL not available');
    }

    // Download the video
    await logPublish(supabase, job_id, 'INFO', 'Downloading video', { url: videoUrl });
    const videoResponse = await fetch(videoUrl);
    if (!videoResponse.ok) {
      throw new Error('Failed to download video');
    }
    const videoBlob = await videoResponse.blob();

    // Determine if this is a Short (vertical video under 60 seconds)
    const caption = postTarget.caption_override || post.default_caption || '';
    const title = post.title || caption.substring(0, 100) || 'Video';
    const isShort = videoMedia.media_asset.meta?.duration && videoMedia.media_asset.meta.duration <= 60;

    // Prepare video metadata
    const videoMetadata = {
      snippet: {
        title: title.substring(0, 100),
        description: caption,
        categoryId: '22', // People & Blogs
      },
      status: {
        privacyStatus: 'public',
        selfDeclaredMadeForKids: false,
      },
    };

    // If it's a Short, add #Shorts to the description
    if (isShort && !videoMetadata.snippet.description.includes('#Shorts')) {
      videoMetadata.snippet.description = `${videoMetadata.snippet.description}\n\n#Shorts`;
    }

    await logPublish(supabase, job_id, 'INFO', 'Uploading to YouTube', { 
      title: videoMetadata.snippet.title,
      isShort,
    });

    // Upload video using resumable upload
    // Step 1: Initialize the upload
    const initResponse = await fetch(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Upload-Content-Type': videoBlob.type || 'video/mp4',
          'X-Upload-Content-Length': String(videoBlob.size),
        },
        body: JSON.stringify(videoMetadata),
      }
    );

    if (!initResponse.ok) {
      const errorText = await initResponse.text();
      console.error('[YouTube Publish] Init upload failed:', errorText);
      throw new Error(`Failed to initialize upload: ${errorText}`);
    }

    const uploadUrl = initResponse.headers.get('Location');
    if (!uploadUrl) {
      throw new Error('No upload URL returned from YouTube');
    }

    // Step 2: Upload the video content
    const uploadResponse = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': videoBlob.type || 'video/mp4',
        'Content-Length': String(videoBlob.size),
      },
      body: videoBlob,
    });

    if (!uploadResponse.ok) {
      const errorText = await uploadResponse.text();
      console.error('[YouTube Publish] Upload failed:', errorText);
      throw new Error(`Failed to upload video: ${errorText}`);
    }

    const uploadResult = await uploadResponse.json();
    const videoId = uploadResult.id;

    await logPublish(supabase, job_id, 'INFO', 'Video uploaded successfully', { 
      video_id: videoId,
      url: `https://youtube.com/watch?v=${videoId}`,
    });

    // Update job and target status
    await supabase
      .from('publish_jobs')
      .update({ status: 'SUCCESS', updated_at: new Date().toISOString() })
      .eq('id', job_id);

    await supabase
      .from('post_targets')
      .update({ 
        status: 'PUBLISHED', 
        platform_post_id: videoId,
        updated_at: new Date().toISOString() 
      })
      .eq('id', postTarget.id);

    return new Response(
      JSON.stringify({ 
        success: true, 
        video_id: videoId,
        url: `https://youtube.com/watch?v=${videoId}`,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    const err = error as Error;
    console.error('[YouTube Publish] Error:', err.message);

    await logPublish(supabase, job_id, 'ERROR', err.message, {});

    // Update job status for retry
    const { data: job } = await supabase
      .from('publish_jobs')
      .select('attempts, post_target_id')
      .eq('id', job_id)
      .single();

    if (job) {
      const attempts = (job.attempts || 0) + 1;
      const maxAttempts = 3;

      if (attempts >= maxAttempts) {
        await supabase
          .from('publish_jobs')
          .update({ 
            status: 'FAILED', 
            last_error: err.message, 
            attempts,
            updated_at: new Date().toISOString() 
          })
          .eq('id', job_id);

        await supabase
          .from('post_targets')
          .update({ status: 'FAILED', updated_at: new Date().toISOString() })
          .eq('id', job.post_target_id);
      } else {
        // Schedule retry with exponential backoff
        const backoffMinutes = Math.pow(2, attempts) * 5;
        const runAt = new Date(Date.now() + backoffMinutes * 60 * 1000).toISOString();

        await supabase
          .from('publish_jobs')
          .update({ 
            status: 'RETRYING', 
            last_error: err.message, 
            attempts,
            run_at: runAt,
            updated_at: new Date().toISOString() 
          })
          .eq('id', job_id);
      }
    }

    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

async function refreshAccessToken(supabase: any, accountId: string, credentials: any): Promise<string> {
  const clientId = Deno.env.get('GOOGLE_CLIENT_ID')!;
  const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET')!;

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: credentials.refresh_token,
      grant_type: 'refresh_token',
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('[YouTube] Token refresh failed:', errorText);
    throw new Error('Failed to refresh access token');
  }

  const tokens = await response.json();
  
  // Update stored credentials
  const updatedCredentials = {
    ...credentials,
    access_token: tokens.access_token,
    expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
  };

  await supabase
    .from('social_accounts')
    .update({ 
      credentials_encrypted: updatedCredentials, 
      status: 'CONNECTED',
      updated_at: new Date().toISOString() 
    })
    .eq('id', accountId);

  return tokens.access_token;
}

async function logPublish(supabase: any, jobId: string, level: string, message: string, data: any) {
  try {
    await supabase.from('publish_logs').insert({
      publish_job_id: jobId,
      level,
      message,
      data,
    });
  } catch (e) {
    console.error('[YouTube Publish] Failed to log:', e);
  }
}
