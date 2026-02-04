import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function refreshTwitterToken(refreshToken: string, supabase: any, accountId: string): Promise<string> {
  const clientId = Deno.env.get('TWITTER_CLIENT_ID')!;
  const clientSecret = Deno.env.get('TWITTER_CLIENT_SECRET')!;

  const response = await fetch('https://api.twitter.com/2/oauth2/token', {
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
    console.error('[Twitter] Token refresh failed:', data);
    throw new Error('Failed to refresh Twitter token');
  }

  // Update stored credentials
  await supabase
    .from('social_accounts')
    .update({
      credentials_encrypted: {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: Date.now() + (data.expires_in * 1000),
      },
      status: 'CONNECTED',
      updated_at: new Date().toISOString(),
    })
    .eq('id', accountId);

  console.log('[Twitter] Token refreshed successfully');
  return data.access_token;
}

async function sendTweet(accessToken: string, tweetText: string): Promise<any> {
  const response = await fetch('https://api.twitter.com/2/tweets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text: tweetText }),
  });

  const responseText = await response.text();
  console.log('[Twitter] Response status:', response.status);

  if (!response.ok) {
    throw new Error(`Twitter API error: ${response.status} - ${responseText}`);
  }

  return JSON.parse(responseText);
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

  console.log(`[Twitter] Processing job ${job_id}`);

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
            default_caption,
            link_url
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
      throw new Error('No access token found for this Twitter account');
    }

    // Check if token needs refresh
    let accessToken = credentials.access_token;
    if (credentials.expires_at && Date.now() > credentials.expires_at - 60000) {
      console.log('[Twitter] Token expired, refreshing...');
      if (!credentials.refresh_token) {
        throw new Error('Token expired and no refresh token available');
      }
      accessToken = await refreshTwitterToken(credentials.refresh_token, supabase, account.id);
    }

    const caption = postTarget?.caption_override || post?.default_caption || '';
    const linkUrl = post?.link_url || '';
    
    // Compose tweet text (max 280 chars)
    let tweetText = caption;
    if (linkUrl) {
      tweetText = `${caption}\n\n${linkUrl}`;
    }
    
    // Trim if exceeds 280 characters
    if (tweetText.length > 280) {
      tweetText = tweetText.substring(0, 277) + '...';
    }

    if (!tweetText.trim()) {
      throw new Error('Tweet text cannot be empty');
    }

    // Log attempt
    await supabase.from('publish_logs').insert({
      publish_job_id: job_id,
      level: 'INFO',
      message: `Attempting to publish tweet`,
      data: { tweet_length: tweetText.length }
    });

    // Send tweet
    const result = await sendTweet(accessToken, tweetText);
    const tweetId = result.data?.id;

    console.log(`[Twitter] Tweet published successfully: ${tweetId}`);

    // Update job and target status
    await supabase
      .from('publish_jobs')
      .update({ status: 'SUCCESS', updated_at: new Date().toISOString() })
      .eq('id', job_id);

    await supabase
      .from('post_targets')
      .update({ 
        status: 'PUBLISHED', 
        platform_post_id: tweetId,
        updated_at: new Date().toISOString() 
      })
      .eq('id', postTarget.id);

    // Log success
    await supabase.from('publish_logs').insert({
      publish_job_id: job_id,
      level: 'INFO',
      message: 'Tweet published successfully',
      data: { tweet_id: tweetId }
    });

    return new Response(JSON.stringify({ success: true, tweet_id: tweetId }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const err = error as Error;
    console.error(`[Twitter] Error:`, err);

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
