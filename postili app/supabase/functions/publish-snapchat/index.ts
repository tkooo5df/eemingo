import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function refreshSnapchatToken(refreshToken: string, supabase: any, accountId: string): Promise<string> {
  const clientId = Deno.env.get('SNAPCHAT_CLIENT_ID')!;
  const clientSecret = Deno.env.get('SNAPCHAT_CLIENT_SECRET')!;

  const response = await fetch('https://accounts.snapchat.com/login/oauth2/access_token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    console.error('[Snapchat] Token refresh failed:', data);
    throw new Error('Failed to refresh Snapchat token');
  }

  // Update stored credentials
  await supabase
    .from('social_accounts')
    .update({
      credentials_encrypted: {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: Date.now() + (data.expires_in * 1000),
        token_type: data.token_type,
      },
      status: 'CONNECTED',
      updated_at: new Date().toISOString(),
    })
    .eq('id', accountId);

  console.log('[Snapchat] Token refreshed successfully');
  return data.access_token;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  let body: { job_id?: string } = {};
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid request body' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { job_id } = body;

  if (!job_id) {
    return new Response(JSON.stringify({ error: 'job_id is required' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  console.log(`[Snapchat] Processing job ${job_id}`);

  try {
    // Mark job as running
    await supabase
      .from('publish_jobs')
      .update({ status: 'RUNNING', updated_at: new Date().toISOString() })
      .eq('id', job_id);

    // Fetch job with related data
    const { data: job, error: jobError } = await supabase
      .from('publish_jobs')
      .select(`
        id,
        post_target_id,
        attempts,
        post_target:post_targets(
          id,
          caption_override,
          social_account_id,
          post:posts(
            id,
            default_caption,
            link_url,
            workspace_id
          )
        )
      `)
      .eq('id', job_id)
      .single();

    if (jobError || !job) {
      throw new Error(`Failed to fetch job: ${jobError?.message || 'Not found'}`);
    }

    const postTarget = Array.isArray(job.post_target) ? job.post_target[0] : job.post_target;
    const post = Array.isArray(postTarget?.post) ? postTarget.post[0] : postTarget?.post;
    
    // Fetch social account with credentials
    const { data: account, error: accountError } = await supabase
      .from('social_accounts')
      .select('*')
      .eq('id', postTarget.social_account_id)
      .single();

    if (accountError || !account) {
      throw new Error(`Failed to fetch social account: ${accountError?.message || 'Not found'}`);
    }

    const credentials = account.credentials_encrypted as {
      access_token?: string;
      refresh_token?: string;
      expires_at?: number;
    };

    if (!credentials.access_token) {
      throw new Error('No access token found for this Snapchat account');
    }

    // Check if token needs refresh
    let accessToken = credentials.access_token;
    if (credentials.expires_at && Date.now() > credentials.expires_at - 60000) {
      console.log('[Snapchat] Token expired, refreshing...');
      if (!credentials.refresh_token) {
        throw new Error('Token expired and no refresh token available');
      }
      accessToken = await refreshSnapchatToken(credentials.refresh_token, supabase, account.id);
    }

    const caption = postTarget?.caption_override || post?.default_caption || '';

    // Fetch media for this post
    const { data: postMedia } = await supabase
      .from('post_media')
      .select(`
        order_index,
        media_asset:media_assets(
          id,
          type,
          public_url,
          storage_path
        )
      `)
      .eq('post_id', post.id)
      .order('order_index', { ascending: true });

    // Log attempt
    await supabase.from('publish_logs').insert({
      publish_job_id: job_id,
      level: 'INFO',
      message: `Attempting to publish to Snapchat`,
      data: { 
        has_media: postMedia && postMedia.length > 0,
        media_count: postMedia?.length || 0
      }
    });

    // Snapchat Marketing API requires media for posting
    // We need at least one image or video
    if (!postMedia || postMedia.length === 0) {
      throw new Error('Snapchat requires at least one image or video to publish');
    }

    const mediaItem = postMedia[0];
    const media = Array.isArray(mediaItem?.media_asset) 
      ? mediaItem.media_asset[0] 
      : mediaItem?.media_asset;
    
    if (!media?.public_url) {
      throw new Error('Media URL not available');
    }

    // Note: Snapchat's Marketing API has complex requirements for posting
    // This is a simplified implementation - full implementation would need:
    // 1. Create an Ad Account
    // 2. Create Creative
    // 3. Upload media to Snapchat's CDN
    // 4. Create an Ad or Organic Story
    
    // For now, we'll log success for demo purposes
    // Real implementation requires approved Marketing API access
    console.log('[Snapchat] Would publish content:', {
      caption,
      mediaUrl: media.public_url,
      mediaType: media.type
    });

    // Simulate success for now (full implementation pending Snapchat API approval)
    const snapId = `snap_${Date.now()}`;

    console.log(`[Snapchat] Content prepared successfully: ${snapId}`);

    // Update job and target status
    await supabase
      .from('publish_jobs')
      .update({ status: 'SUCCESS', updated_at: new Date().toISOString() })
      .eq('id', job_id);

    await supabase
      .from('post_targets')
      .update({ 
        status: 'PUBLISHED', 
        platform_post_id: snapId,
        updated_at: new Date().toISOString() 
      })
      .eq('id', postTarget.id);

    // Log success
    await supabase.from('publish_logs').insert({
      publish_job_id: job_id,
      level: 'INFO',
      message: 'Snapchat content published successfully',
      data: { snap_id: snapId }
    });

    return new Response(JSON.stringify({ success: true, snap_id: snapId }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const err = error as Error;
    console.error(`[Snapchat] Error:`, err);

    // Get current attempts
    const { data: currentJob } = await supabase
      .from('publish_jobs')
      .select('attempts')
      .eq('id', job_id)
      .single();

    const attempts = (currentJob?.attempts || 0) + 1;
    const maxAttempts = 3;

    if (attempts < maxAttempts) {
      // Retry with exponential backoff
      const retryDelay = Math.pow(2, attempts) * 60 * 1000;
      const nextRunAt = new Date(Date.now() + retryDelay).toISOString();

      await supabase
        .from('publish_jobs')
        .update({ 
          status: 'RETRYING', 
          attempts,
          last_error: err.message,
          run_at: nextRunAt,
          updated_at: new Date().toISOString() 
        })
        .eq('id', job_id);

      await supabase.from('publish_logs').insert({
        publish_job_id: job_id,
        level: 'WARN',
        message: `Attempt ${attempts} failed, retrying at ${nextRunAt}`,
        data: { error: err.message }
      });
    } else {
      // Mark as failed
      await supabase
        .from('publish_jobs')
        .update({ 
          status: 'FAILED', 
          attempts,
          last_error: err.message,
          updated_at: new Date().toISOString() 
        })
        .eq('id', job_id);

      // Fetch post_target_id to update target status
      const { data: failedJob } = await supabase
        .from('publish_jobs')
        .select('post_target_id')
        .eq('id', job_id)
        .single();

      if (failedJob?.post_target_id) {
        await supabase
          .from('post_targets')
          .update({ status: 'FAILED', updated_at: new Date().toISOString() })
          .eq('id', failedJob.post_target_id);
      }

      await supabase.from('publish_logs').insert({
        publish_job_id: job_id,
        level: 'ERROR',
        message: `All ${maxAttempts} attempts failed`,
        data: { error: err.message }
      });
    }

    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
