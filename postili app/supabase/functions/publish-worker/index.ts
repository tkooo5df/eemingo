import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Declare EdgeRuntime for TypeScript
declare const EdgeRuntime: {
  waitUntil: (promise: Promise<any>) => void;
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    console.log('[Worker] Starting publish worker run');

    // Fetch due jobs
    const { data: jobs, error } = await supabase
      .from('publish_jobs')
      .select(`
        id,
        post_target_id,
        run_at,
        status,
        attempts,
        post_target:post_targets(
          platform,
          social_account:social_accounts(platform, status)
        )
      `)
      .in('status', ['QUEUED', 'RETRYING'])
      .lte('run_at', new Date().toISOString())
      .order('run_at', { ascending: true })
      .limit(10);

    if (error) {
      throw new Error(`Failed to fetch jobs: ${error.message}`);
    }

    console.log(`[Worker] Found ${jobs?.length || 0} due jobs`);

    const results: { job_id: string; status: string; error?: string }[] = [];
    const successfulJobIds: string[] = [];

    for (const job of jobs || []) {
      const postTarget = Array.isArray(job.post_target) ? job.post_target[0] : job.post_target;
      const platform = postTarget?.platform;
      const socialAccount = Array.isArray(postTarget?.social_account) 
        ? postTarget.social_account[0] 
        : postTarget?.social_account;
      const accountStatus = socialAccount?.status;

      // Skip if account is not connected
      if (accountStatus !== 'CONNECTED') {
        console.log(`[Worker] Skipping job ${job.id}: account not connected`);
        await supabase
          .from('publish_jobs')
          .update({ status: 'FAILED', last_error: 'Social account not connected' })
          .eq('id', job.id);
        continue;
      }

      // Check if media is prepared (not external URLs)
      const { data: postData } = await supabase
        .from('post_targets')
        .select(`
          post:posts(
            post_media:post_media(
              media_asset:media_assets(storage_path, storage_provider)
            )
          )
        `)
        .eq('id', job.post_target_id)
        .single();

      const post = postData?.post as any;
      const mediaAssets = post?.post_media || [];
      const hasUnpreparedMedia = mediaAssets.some((pm: any) => 
        pm.media_asset?.storage_path?.startsWith('external:')
      );

      if (hasUnpreparedMedia) {
        console.log(`[Worker] Skipping job ${job.id}: media not yet prepared, triggering prep`);
        // Trigger immediate media preparation
        await supabase.functions.invoke('prepare-scheduled-media', {
          body: { post_id: post?.id, immediate: true }
        }).catch(e => console.error('[Worker] Prep error:', e));
        continue; // Skip this job, will retry next minute
      }

      // Attempt to claim the job to avoid double processing
      const claimResult = await supabase
        .from('publish_jobs')
        .update({ status: 'RUNNING', updated_at: new Date().toISOString() })
        .eq('id', job.id)
        .in('status', ['QUEUED', 'RETRYING'])
        .select('id')
        .single();

      if (!claimResult || !claimResult.data) {
        console.log(`[Worker] Skipping job ${job.id}: already claimed by another worker`);
        continue;
      }

      try {
        let publisherFunction = '';
        
        switch (platform) {
          case 'TELEGRAM':
            publisherFunction = 'publish-telegram';
            break;
          case 'LINKEDIN':
            publisherFunction = 'publish-linkedin';
            break;
          case 'INSTAGRAM':
            publisherFunction = 'publish-instagram';
            break;
          case 'FACEBOOK':
            publisherFunction = 'publish-facebook';
            break;
          case 'TIKTOK':
            publisherFunction = 'publish-tiktok';
            break;
          case 'TWITTER':
            publisherFunction = 'publish-twitter';
            break;
          case 'SNAPCHAT':
            publisherFunction = 'publish-snapchat';
            break;
          case 'YOUTUBE':
            publisherFunction = 'publish-youtube';
            break;
          case 'THREADS':
            publisherFunction = 'publish-threads';
            break;
          default:
            throw new Error(`Unsupported platform: ${platform}`);
        }

        console.log(`[Worker] Invoking ${publisherFunction} for job ${job.id}`);

        // Call the platform-specific publisher
        const { error: invokeError } = await supabase.functions.invoke(publisherFunction, {
          body: { job_id: job.id }
        });

        if (invokeError) {
          throw invokeError;
        }

        results.push({ job_id: job.id, status: 'processed' });
        successfulJobIds.push(job.id);
        
      } catch (err: unknown) {
        const error = err as Error;
        console.error(`[Worker] Error processing job ${job.id}:`, error);
        
        await supabase.from('publish_logs').insert({
          publish_job_id: job.id,
          level: 'ERROR',
          message: `Worker error: ${error.message || 'Unknown error'}`,
          data: { error: error.message || 'Unknown error' }
        });

        results.push({ job_id: job.id, status: 'error', error: error.message || 'Unknown error' });
      }
    }

    // Trigger cleanup for successful jobs in background
    if (successfulJobIds.length > 0 && typeof EdgeRuntime !== 'undefined') {
      for (const jobId of successfulJobIds) {
        EdgeRuntime.waitUntil(
          supabase.functions.invoke('cleanup-media', {
            body: { job_id: jobId }
          }).catch(e => console.error('[Worker] Cleanup error:', e))
        );
      }
    }

    // Also trigger prepare-scheduled-media to download upcoming scheduled posts
    if (typeof EdgeRuntime !== 'undefined') {
      EdgeRuntime.waitUntil(
        supabase.functions.invoke('prepare-scheduled-media', {
          body: {}
        }).catch(e => console.error('[Worker] Prepare media error:', e))
      );
    }

    console.log('[Worker] Completed worker run');

    return new Response(JSON.stringify({ 
      success: true, 
      processed: results.length,
      results 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Worker] Fatal error:', err);
    return new Response(JSON.stringify({ error: err.message || 'Unknown error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
