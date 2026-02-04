import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Delete media files from storage after successful publishing
async function deleteMediaFromStorage(supabase: any, storagePaths: string[]) {
  const pathsToDelete = storagePaths.filter(path => 
    path && !path.startsWith('external:')
  );
  
  if (pathsToDelete.length === 0) {
    console.log('[Cleanup] No files to delete from storage');
    return { deleted: 0, errors: [] };
  }

  console.log(`[Cleanup] Deleting ${pathsToDelete.length} files:`, pathsToDelete);
  
  const { data, error } = await supabase.storage
    .from('media')
    .remove(pathsToDelete);

  if (error) {
    console.error('[Cleanup] Storage delete error:', error);
    return { deleted: 0, errors: [error.message] };
  }

  console.log(`[Cleanup] Successfully deleted ${pathsToDelete.length} files`);
  return { deleted: pathsToDelete.length, errors: [] };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const body = await req.json().catch(() => ({}));
    const { job_id, post_id, mode, force } = body;

    // Mode 1: Clean up after a specific job completes successfully
    if (job_id) {
      console.log(`[Cleanup] Processing cleanup for job: ${job_id}`);

      // Get the job and its media
      const { data: job, error: jobError } = await supabase
        .from('publish_jobs')
        .select('id, status, post_target_id')
        .eq('id', job_id)
        .single();

      if (jobError || !job) {
        return new Response(JSON.stringify({ error: 'Job not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Only clean up if job was successful
      if (job.status !== 'SUCCESS') {
        return new Response(JSON.stringify({ 
          message: 'Job not successful yet, skipping cleanup',
          status: job.status 
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Get post_target to find post_id
      const { data: postTarget } = await supabase
        .from('post_targets')
        .select('post_id')
        .eq('id', job.post_target_id)
        .single();

      if (!postTarget?.post_id) {
        return new Response(JSON.stringify({ error: 'Post not found for job' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const targetPostId = postTarget.post_id;

      // Check if all targets for this post are in final state (PUBLISHED or FAILED)
      const { data: allTargets } = await supabase
        .from('post_targets')
        .select('status')
        .eq('post_id', targetPostId);

      const allFinished = allTargets?.every((t: any) => 
        t.status === 'PUBLISHED' || t.status === 'FAILED'
      );

      if (!allFinished && !force) {
        console.log('[Cleanup] Not all targets finished yet, deferring cleanup');
        return new Response(JSON.stringify({ 
          message: 'Not all targets finished yet',
          finished: allTargets?.filter((t: any) => t.status === 'PUBLISHED' || t.status === 'FAILED').length,
          total: allTargets?.length
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Clean up media for this post
      return await cleanupPostMedia(supabase, targetPostId);
    }

    // Mode 2: Clean up by post_id directly
    if (post_id) {
      console.log(`[Cleanup] Processing cleanup for post: ${post_id}`);
      return await cleanupPostMedia(supabase, post_id);
    }

    // Mode 3: Batch cleanup of old published posts (run periodically)
    if (mode === 'batch') {
      console.log('[Cleanup] Running batch cleanup');

      // Find posts that are fully published/failed and older than 5 minutes
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

      const { data: finishedPosts } = await supabase
        .from('posts')
        .select(`
          id,
          status,
          updated_at,
          post_media:post_media(
            media_asset:media_assets(id, storage_path, storage_provider, public_url, meta)
          )
        `)
        .in('status', ['PUBLISHED', 'FAILED'])
        .lt('updated_at', fiveMinutesAgo)
        .limit(50);

      let totalDeleted = 0;
      const cleanedPosts: string[] = [];

      for (const post of finishedPosts || []) {
        const storagePaths: string[] = [];
        const assetIds: string[] = [];

        for (const pm of post.post_media || []) {
          const asset = pm.media_asset as any;
          // Only delete if it's prepared media (has prepared flag) and still has public_url
          if (asset?.storage_path && 
              asset.storage_provider === 'SUPABASE' && 
              asset.public_url &&
              asset.meta?.prepared) {
            storagePaths.push(asset.storage_path);
            assetIds.push(asset.id);
          }
        }

        if (storagePaths.length > 0) {
          const result = await deleteMediaFromStorage(supabase, storagePaths);
          totalDeleted += result.deleted;

          if (result.deleted > 0) {
            cleanedPosts.push(post.id);
            
            // Mark assets as cleaned and restore original external URL
            for (const assetId of assetIds) {
              const { data: currentAsset } = await supabase
                .from('media_assets')
                .select('meta, storage_path')
                .eq('id', assetId)
                .single();

              const originalUrl = currentAsset?.meta?.original_external_url;
              
              await supabase
                .from('media_assets')
                .update({ 
                  storage_path: originalUrl ? `external:${originalUrl}` : (currentAsset?.storage_path || ''),
                  storage_provider: originalUrl ? 'S3' : 'SUPABASE',
                  public_url: null,
                  meta: {
                    ...(currentAsset?.meta || {}),
                    cleaned_at: new Date().toISOString(),
                    prepared: false
                  }
                })
                .eq('id', assetId);
            }
          }
        }
      }

      return new Response(JSON.stringify({ 
        success: true,
        posts_cleaned: cleanedPosts.length,
        files_deleted: totalDeleted
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Invalid request. Provide job_id, post_id, or mode=batch' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Cleanup] Error:', err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

// Helper function to clean up media for a post
async function cleanupPostMedia(supabase: any, postId: string) {
  // Get all media for this post
  const { data: postMedia } = await supabase
    .from('post_media')
    .select('media_asset:media_assets(id, storage_path, storage_provider, public_url, meta)')
    .eq('post_id', postId);

  if (!postMedia || postMedia.length === 0) {
    return new Response(JSON.stringify({ message: 'No media to clean up' }), {
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }

  // Collect storage paths and asset IDs for prepared media only
  const storagePaths: string[] = [];
  const assetIds: string[] = [];

  for (const pm of postMedia) {
    const asset = pm.media_asset as any;
    // Only clean up prepared media (downloaded from external URLs)
    if (asset?.storage_path && 
        asset.storage_provider === 'SUPABASE' && 
        asset.meta?.prepared) {
      storagePaths.push(asset.storage_path);
      assetIds.push(asset.id);
    }
  }

  if (storagePaths.length === 0) {
    return new Response(JSON.stringify({ message: 'No prepared media to clean up' }), {
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }

  // Delete from storage
  const deleteResult = await deleteMediaFromStorage(supabase, storagePaths);

  // Update media_assets - restore external URL and mark as cleaned
  if (deleteResult.deleted > 0) {
    for (const assetId of assetIds) {
      const { data: currentAsset } = await supabase
        .from('media_assets')
        .select('meta, storage_path')
        .eq('id', assetId)
        .single();

      const originalUrl = currentAsset?.meta?.original_external_url;

      await supabase
        .from('media_assets')
        .update({ 
          storage_path: originalUrl ? `external:${originalUrl}` : null,
          storage_provider: originalUrl ? 'S3' : 'SUPABASE',
          public_url: null,
          meta: {
            ...(currentAsset?.meta || {}),
            cleaned_at: new Date().toISOString(),
            prepared: false
          }
        })
        .eq('id', assetId);
    }
  }

  console.log(`[Cleanup] Cleaned post ${postId}: deleted ${deleteResult.deleted} files`);

  return new Response(JSON.stringify({ 
    success: true,
    deleted: deleteResult.deleted,
    post_id: postId
  }), {
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}