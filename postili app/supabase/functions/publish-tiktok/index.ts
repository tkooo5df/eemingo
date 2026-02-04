import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface TikTokSettings {
  privacy_level: string;
  disable_comment: boolean;
  disable_duet: boolean;
  disable_stitch: boolean;
  brand_content_toggle: boolean;
  brand_organic_toggle: boolean;
  is_aigc: boolean;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceClient = createClient(
    supabaseUrl,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  try {
    const { job_id } = await req.json();
    if (!job_id) {
      throw new Error('job_id is required');
    }

    console.log('[publish-tiktok] Starting publish for job:', job_id);

    // Fetch job with related target, account, post and media
    const { data: job, error: jobError } = await serviceClient
      .from('publish_jobs')
      .select(`
        id,
        attempts,
        post_target:post_targets(
          id,
          platform,
          caption_override,
          social_account:social_accounts(id, credentials_encrypted, status),
          post:posts(
            id,
            default_caption,
            post_media(
              order_index,
              media_asset:media_assets(id, public_url, storage_path, type)
            )
          )
        )
      `)
      .eq('id', job_id)
      .single();

    if (jobError || !job) {
      throw new Error(`Job not found: ${jobError?.message || 'Unknown'}`);
    }

    const postTarget = Array.isArray(job.post_target) ? job.post_target[0] : job.post_target;
    const socialAccount = Array.isArray(postTarget?.social_account) 
      ? postTarget.social_account[0] 
      : postTarget?.social_account;

    if (!postTarget || !socialAccount) {
      throw new Error('Invalid job: missing post target or social account');
    }

    if (postTarget.platform !== 'TIKTOK') {
      throw new Error('Invalid platform for this publisher');
    }

    if (socialAccount.status !== 'CONNECTED') {
      await serviceClient
        .from('publish_jobs')
        .update({ status: 'FAILED', last_error: 'Social account not connected', updated_at: new Date().toISOString() })
        .eq('id', job_id);
      return new Response(JSON.stringify({ error: 'Account not connected' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Mark job as running (idempotent)
    await serviceClient
      .from('publish_jobs')
      .update({ status: 'RUNNING', updated_at: new Date().toISOString() })
      .eq('id', job_id);

    const credentials = socialAccount.credentials_encrypted as {
      access_token: string;
      refresh_token: string;
      expires_at: number;
    };

    if (!credentials?.access_token) {
      throw new Error('No access token found for TikTok account');
    }

    // Refresh token if expired
    let accessToken = credentials.access_token;
    if (credentials.expires_at && Date.now() > credentials.expires_at) {
      console.log('[publish-tiktok] Token expired, refreshing...');
      
      const clientKey = Deno.env.get('TIKTOK_CLIENT_KEY');
      const clientSecret = Deno.env.get('TIKTOK_CLIENT_SECRET');
      
      if (!clientKey || !clientSecret) {
        throw new Error('TikTok credentials not configured');
      }

      const refreshResponse = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_key: clientKey,
          client_secret: clientSecret,
          grant_type: 'refresh_token',
          refresh_token: credentials.refresh_token,
        }).toString(),
      });

      const refreshData = await refreshResponse.json();
      
      if (refreshData.access_token) {
        accessToken = refreshData.access_token;
        
        await serviceClient
          .from('social_accounts')
          .update({
            credentials_encrypted: {
              ...credentials,
              access_token: refreshData.access_token,
              refresh_token: refreshData.refresh_token || credentials.refresh_token,
              expires_at: Date.now() + (refreshData.expires_in * 1000),
            },
            updated_at: new Date().toISOString(),
          })
          .eq('id', target.social_account.id);
      } else {
        throw new Error('Token refresh failed');
      }
    }

    // Get TikTok settings from target
    const tiktokSettings = ((postTarget as any).settings as { tiktok?: TikTokSettings })?.tiktok || {
      privacy_level: 'PUBLIC_TO_EVERYONE',
      disable_comment: false,
      disable_duet: false,
      disable_stitch: false,
      brand_content_toggle: false,
      brand_organic_toggle: false,
      is_aigc: false,
    };

    // Get video media
    const videoMedia = (postTarget.post as any).post_media
      ?.sort((a: any, b: any) => a.order_index - b.order_index)
      ?.find((pm: any) => pm.media_asset?.type === 'VIDEO');

    if (!videoMedia?.media_asset?.public_url) {
      throw new Error('No video found for TikTok post');
    }

    const videoUrl = videoMedia.media_asset.public_url;
    const caption = postTarget.caption_override || (postTarget.post as any).default_caption || '';

    console.log('[publish-tiktok] Initializing post with settings:', tiktokSettings);

    // Initialize the post request
    const initResponse = await fetch('https://open.tiktokapis.com/v2/post/publish/video/init/', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({
        post_info: {
          title: caption.substring(0, 2200),
          privacy_level: tiktokSettings.privacy_level,
          disable_comment: tiktokSettings.disable_comment,
          disable_duet: tiktokSettings.disable_duet,
          disable_stitch: tiktokSettings.disable_stitch,
          brand_content_toggle: tiktokSettings.brand_content_toggle,
          brand_organic_toggle: tiktokSettings.brand_organic_toggle,
          is_aigc: tiktokSettings.is_aigc,
        },
        source_info: {
          source: 'PULL_FROM_URL',
          video_url: videoUrl,
        },
      }),
    });

    const initData = await initResponse.json();
    
    console.log('[publish-tiktok] Init response:', JSON.stringify(initData));

    if (initData.error?.code && initData.error.code !== 'ok') {
      throw new Error(initData.error.message || `TikTok API error: ${initData.error.code}`);
    }

    const publishId = initData.data?.publish_id;

    // Update job and target status
    await serviceClient
      .from('publish_jobs')
      .update({ status: 'SUCCESS', updated_at: new Date().toISOString() })
      .eq('id', job_id);

    await serviceClient
      .from('post_targets')
      .update({
        status: 'PUBLISHED',
        platform_post_id: publishId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', postTarget.id);

    // Log success
    await serviceClient.from('publish_logs').insert({
      publish_job_id: job_id,
      level: 'INFO',
      message: 'Successfully published to TikTok',
      data: { publish_id: publishId },
    });

    console.log('[publish-tiktok] Published successfully, publish_id:', publishId);

    return new Response(
      JSON.stringify({ success: true, publish_id: publishId }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: unknown) {
    console.error('[publish-tiktok] Error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    // Best-effort retry policy
    try {
      const { job_id } = await req.json().catch(() => ({ job_id: undefined }));
      if (job_id) {
        const { data: job } = await serviceClient
          .from('publish_jobs')
          .select('attempts, post_target_id')
          .eq('id', job_id)
          .single();

        const attempts = (job?.attempts || 0) + 1;
        const MAX_ATTEMPTS = 3;
        const shouldRetry = attempts < MAX_ATTEMPTS;

        await serviceClient.from('publish_logs').insert({
          publish_job_id: job_id,
          level: shouldRetry ? 'WARN' : 'ERROR',
          message: shouldRetry ? `Attempt ${attempts} failed, retrying` : `All ${MAX_ATTEMPTS} attempts failed`,
          data: { error: message },
        });

        const retryDelay = Math.pow(2, attempts) * 60 * 1000; // 2,4,8 minutes

        await serviceClient
          .from('publish_jobs')
          .update({
            status: shouldRetry ? 'RETRYING' : 'FAILED',
            attempts,
            last_error: message,
            run_at: shouldRetry ? new Date(Date.now() + retryDelay).toISOString() : undefined,
            updated_at: new Date().toISOString(),
          })
          .eq('id', job_id);

        if (!shouldRetry && job?.post_target_id) {
          await serviceClient
            .from('post_targets')
            .update({ status: 'FAILED', updated_at: new Date().toISOString() })
            .eq('id', job.post_target_id);
        }
      }
    } catch (e) {
      console.error('[publish-tiktok] Retry handling failed:', e);
    }

    return new Response(
      JSON.stringify({ success: false, error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
