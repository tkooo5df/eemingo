import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ThreadsCredentials {
  access_token: string;
  user_id: string;
  expires_at: string;
}

interface MediaAsset {
  type: 'IMAGE' | 'VIDEO';
  public_url: string;
}

const MAX_ATTEMPTS = 3;

// Refresh Threads access token
async function refreshThreadsToken(
  credentials: ThreadsCredentials,
  supabase: any,
  accountId: string
): Promise<string> {
  const expiresAt = new Date(credentials.expires_at);
  const now = new Date();
  
  // Refresh if expires within 7 days
  if (expiresAt.getTime() - now.getTime() > 7 * 24 * 60 * 60 * 1000) {
    return credentials.access_token;
  }

  console.log('[Threads Publish] Refreshing access token');

  const response = await fetch(
    `https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=${credentials.access_token}`,
    { method: 'GET' }
  );

  const data = await response.json();

  if (!response.ok || data.error) {
    console.error('[Threads Publish] Token refresh failed:', data);
    throw new Error('Failed to refresh access token');
  }

  const newCredentials = {
    ...credentials,
    access_token: data.access_token,
    expires_at: new Date(Date.now() + data.expires_in * 1000).toISOString(),
  };

  await supabase
    .from('social_accounts')
    .update({ 
      credentials_encrypted: newCredentials,
      updated_at: new Date().toISOString(),
    })
    .eq('id', accountId);

  return data.access_token;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  let jobId: string | undefined;
  let requestBody: any;

  try {
    requestBody = await req.json();
    jobId = requestBody.job_id;

    if (!jobId) {
      throw new Error('job_id is required');
    }

    // Fetch job with related data
    const { data: job, error: jobError } = await supabase
      .from('publish_jobs')
      .select(`
        id,
        attempts,
        post_target:post_targets(
          id,
          platform,
          caption_override,
          first_comment_override,
          social_account:social_accounts(id, credentials_encrypted, status),
          post:posts(id, default_caption, first_comment, workspace_id)
        )
      `)
      .eq('id', jobId)
      .single();

    if (jobError || !job) {
      throw new Error(`Job not found: ${jobError?.message || 'Unknown'}`);
    }

    const postTarget = Array.isArray(job.post_target) ? job.post_target[0] : job.post_target;
    const socialAccount = Array.isArray(postTarget?.social_account) 
      ? postTarget.social_account[0] 
      : postTarget?.social_account;
    const post = Array.isArray(postTarget?.post) ? postTarget.post[0] : postTarget?.post;

    if (postTarget?.platform !== 'THREADS') {
      throw new Error('Not a Threads post target');
    }

    if (socialAccount?.status !== 'CONNECTED') {
      throw new Error('Social account not connected');
    }

    const credentials = socialAccount.credentials_encrypted as ThreadsCredentials;
    const caption = postTarget.caption_override || post?.default_caption || '';

    // Fetch media assets
    const { data: mediaData } = await supabase
      .from('post_media')
      .select('media_asset:media_assets(type, public_url)')
      .eq('post_id', post.id)
      .order('order_index', { ascending: true });

    const media: MediaAsset[] = (mediaData || [])
      .map((pm: any) => pm.media_asset)
      .filter((m: any) => m?.public_url);

    // Update job to RUNNING
    await supabase
      .from('publish_jobs')
      .update({ status: 'RUNNING' })
      .eq('id', jobId);

    await supabase.from('publish_logs').insert({
      publish_job_id: jobId,
      level: 'INFO',
      message: 'Starting Threads publish',
      data: { media_count: media.length },
    });

    // Refresh token if needed
    const accessToken = await refreshThreadsToken(credentials, supabase, socialAccount.id);
    const userId = credentials.user_id;

    let containerId: string;
    let mediaType: string;

    // Create media container based on content
    if (media.length === 0) {
      // Text-only post
      mediaType = 'TEXT';
      const createResponse = await fetch(
        `https://graph.threads.net/v1.0/${userId}/threads`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            media_type: 'TEXT',
            text: caption,
            access_token: accessToken,
          }),
        }
      );

      const createData = await createResponse.json();

      if (!createResponse.ok || createData.error) {
        throw new Error(`Failed to create text post: ${createData.error?.message || JSON.stringify(createData)}`);
      }

      containerId = createData.id;
    } else if (media.length === 1) {
      // Single media post
      const mediaItem = media[0];
      mediaType = mediaItem.type;

      const params: any = {
        access_token: accessToken,
        text: caption,
      };

      if (mediaItem.type === 'IMAGE') {
        params.media_type = 'IMAGE';
        params.image_url = mediaItem.public_url;
      } else {
        params.media_type = 'VIDEO';
        params.video_url = mediaItem.public_url;
      }

      const createResponse = await fetch(
        `https://graph.threads.net/v1.0/${userId}/threads`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        }
      );

      const createData = await createResponse.json();

      if (!createResponse.ok || createData.error) {
        throw new Error(`Failed to create media post: ${createData.error?.message || JSON.stringify(createData)}`);
      }

      containerId = createData.id;
    } else {
      // Carousel post (multiple media)
      mediaType = 'CAROUSEL';
      
      // First, create individual item containers
      const itemContainerIds: string[] = [];

      for (const mediaItem of media) {
        const params: any = {
          access_token: accessToken,
          is_carousel_item: true,
        };

        if (mediaItem.type === 'IMAGE') {
          params.media_type = 'IMAGE';
          params.image_url = mediaItem.public_url;
        } else {
          params.media_type = 'VIDEO';
          params.video_url = mediaItem.public_url;
        }

        const itemResponse = await fetch(
          `https://graph.threads.net/v1.0/${userId}/threads`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(params),
          }
        );

        const itemData = await itemResponse.json();

        if (!itemResponse.ok || itemData.error) {
          throw new Error(`Failed to create carousel item: ${itemData.error?.message || JSON.stringify(itemData)}`);
        }

        itemContainerIds.push(itemData.id);
      }

      // Create carousel container
      const carouselResponse = await fetch(
        `https://graph.threads.net/v1.0/${userId}/threads`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            media_type: 'CAROUSEL',
            children: itemContainerIds.join(','),
            text: caption,
            access_token: accessToken,
          }),
        }
      );

      const carouselData = await carouselResponse.json();

      if (!carouselResponse.ok || carouselData.error) {
        throw new Error(`Failed to create carousel: ${carouselData.error?.message || JSON.stringify(carouselData)}`);
      }

      containerId = carouselData.id;
    }

    // Wait for media processing if video
    if (mediaType === 'VIDEO' || mediaType === 'CAROUSEL') {
      await supabase.from('publish_logs').insert({
        publish_job_id: jobId,
        level: 'INFO',
        message: 'Waiting for media processing',
      });

      let status = 'IN_PROGRESS';
      let attempts = 0;
      const maxWaitAttempts = 30; // 30 * 10 seconds = 5 minutes max wait

      while (status === 'IN_PROGRESS' && attempts < maxWaitAttempts) {
        await new Promise(resolve => setTimeout(resolve, 10000)); // Wait 10 seconds

        const statusResponse = await fetch(
          `https://graph.threads.net/v1.0/${containerId}?fields=status&access_token=${accessToken}`
        );
        const statusData = await statusResponse.json();
        status = statusData.status || 'FINISHED';
        attempts++;
      }

      if (status === 'ERROR') {
        throw new Error('Media processing failed');
      }
    }

    // Publish the thread
    const publishResponse = await fetch(
      `https://graph.threads.net/v1.0/${userId}/threads_publish`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creation_id: containerId,
          access_token: accessToken,
        }),
      }
    );

    const publishData = await publishResponse.json();

    if (!publishResponse.ok || publishData.error) {
      throw new Error(`Failed to publish: ${publishData.error?.message || JSON.stringify(publishData)}`);
    }

    const threadId = publishData.id;

    await supabase.from('publish_logs').insert({
      publish_job_id: jobId,
      level: 'INFO',
      message: 'Thread published successfully',
      data: { thread_id: threadId },
    });

    // Update job and target status
    await supabase
      .from('publish_jobs')
      .update({ status: 'SUCCESS', updated_at: new Date().toISOString() })
      .eq('id', jobId);

    await supabase
      .from('post_targets')
      .update({ 
        status: 'PUBLISHED', 
        platform_post_id: threadId,
        updated_at: new Date().toISOString() 
      })
      .eq('id', postTarget.id);

    // Update post status
    const { data: allTargets } = await supabase
      .from('post_targets')
      .select('status')
      .eq('post_id', post.id);

    const allPublished = allTargets?.every((t: any) => t.status === 'PUBLISHED');
    
    await supabase
      .from('posts')
      .update({ 
        status: allPublished ? 'PUBLISHED' : 'PARTIALLY_PUBLISHED',
        updated_at: new Date().toISOString() 
      })
      .eq('id', post.id);

    return new Response(
      JSON.stringify({ success: true, thread_id: threadId }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Threads Publish] Error:', err.message);

    if (jobId) {
      const { data: jobData } = await supabase
        .from('publish_jobs')
        .select('attempts, post_target_id')
        .eq('id', jobId)
        .single();

      const attempts = (jobData?.attempts || 0) + 1;
      const shouldRetry = attempts < MAX_ATTEMPTS;

      await supabase.from('publish_logs').insert({
        publish_job_id: jobId,
        level: shouldRetry ? 'WARN' : 'ERROR',
        message: shouldRetry ? `Attempt ${attempts} failed, retrying` : `All ${MAX_ATTEMPTS} attempts failed`,
        data: { error: err.message },
      });

      // Calculate retry delay with exponential backoff
      const retryDelay = Math.pow(2, attempts) * 60 * 1000; // 2, 4, 8 minutes

      await supabase
        .from('publish_jobs')
        .update({
          status: shouldRetry ? 'RETRYING' : 'FAILED',
          attempts,
          last_error: err.message,
          run_at: shouldRetry ? new Date(Date.now() + retryDelay).toISOString() : undefined,
          updated_at: new Date().toISOString(),
        })
        .eq('id', jobId);

      if (!shouldRetry && jobData?.post_target_id) {
        await supabase
          .from('post_targets')
          .update({ status: 'FAILED', updated_at: new Date().toISOString() })
          .eq('id', jobData.post_target_id);
      }
    }

    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
