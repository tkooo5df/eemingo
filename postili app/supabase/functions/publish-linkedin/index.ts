import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface LinkedInCredentials {
  access_token: string;
  refresh_token?: string;
  expires_at?: string;
  organization_urn?: string;
  member_urn?: string;
}

interface MediaAsset {
  public_url: string | null;
  type: 'IMAGE' | 'VIDEO';
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  let jobId: string | null = null;

  try {
    const body = await req.json();
    jobId = body.job_id;
    
    console.log(`[LinkedIn] Processing job: ${jobId}`);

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
      .eq('id', jobId)
      .single();

    if (jobError || !job) {
      throw new Error(`Job not found: ${jobError?.message}`);
    }

    const postTarget = job.post_target;
    const post = postTarget.post;
    const account = postTarget.social_account;

    if (account.platform !== 'LINKEDIN') {
      throw new Error('Invalid platform for this publisher');
    }

    const credentials = account.credentials_encrypted as LinkedInCredentials;
    const caption = postTarget.caption_override || post.default_caption || '';
    const firstComment = postTarget.first_comment_override || post.first_comment;

    // Check if job is already running or completed to prevent duplicate publishing
    if (job.status === 'RUNNING' || job.status === 'SUCCESS') {
      console.log(`[LinkedIn] Job ${jobId} already ${job.status}, skipping`);
      return new Response(JSON.stringify({ success: true, message: 'Job already processed' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch media for this post
    const { data: postMedia } = await supabase
      .from('post_media')
      .select('media_asset_id, order_index, media_asset:media_assets(public_url, type)')
      .eq('post_id', post.id)
      .order('order_index', { ascending: true });

    // Collect all media - separate images and videos
    // LinkedIn supports: multiple images OR single video (not both)
    const allImages: { url: string }[] = [];
    let videoUrl: string | null = null;
    
    if (postMedia && postMedia.length > 0) {
      for (const pm of postMedia) {
        const asset = pm.media_asset as unknown as MediaAsset;
        if (asset?.public_url) {
          if (asset.type === 'VIDEO') {
            // Take first video only (LinkedIn only supports 1 video per post)
            if (!videoUrl) {
              videoUrl = asset.public_url;
            }
          } else {
            // Collect all images (LinkedIn supports up to 9 images)
            allImages.push({ url: asset.public_url });
          }
        }
      }
    }

    // Determine media strategy: if there's a video, use video-only; otherwise use all images
    const hasVideo = !!videoUrl;
    const hasImages = allImages.length > 0;

    // Update job status to RUNNING immediately to prevent duplicate processing
    const { error: updateError } = await supabase
      .from('publish_jobs')
      .update({ status: 'RUNNING', attempts: job.attempts + 1 })
      .eq('id', jobId)
      .eq('status', job.status); // Optimistic lock - only update if status hasn't changed
    
    if (updateError) {
      console.log(`[LinkedIn] Failed to acquire lock for job ${jobId}, may be processed by another worker`);
      return new Response(JSON.stringify({ success: true, message: 'Job being processed by another worker' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await supabase.from('publish_logs').insert({
      publish_job_id: jobId,
      level: 'INFO',
      message: 'Starting LinkedIn publish',
      data: { 
        author: credentials.organization_urn || credentials.member_urn, 
        has_video: hasVideo, 
        image_count: allImages.length 
      }
    });

    // Determine the author URN
    const author = credentials.organization_urn || credentials.member_urn;
    
    let postId: string;

    if (hasImages && !hasVideo) {
      // MULTI-IMAGE FLOW: Upload all images and create post with multiple media
      console.log(`[LinkedIn] Uploading ${allImages.length} image(s)`);
      
      const uploadedAssets: string[] = [];
      
      for (let i = 0; i < allImages.length; i++) {
        const imageUrl = allImages[i].url;
        console.log(`[LinkedIn] Registering image upload ${i + 1}/${allImages.length}: ${imageUrl}`);
        
        // Register image upload
        const registerResponse = await fetch('https://api.linkedin.com/v2/assets?action=registerUpload', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${credentials.access_token}`,
            'Content-Type': 'application/json',
            'X-Restli-Protocol-Version': '2.0.0'
          },
          body: JSON.stringify({
            registerUploadRequest: {
              recipes: ['urn:li:digitalmediaRecipe:feedshare-image'],
              owner: author,
              serviceRelationships: [{
                relationshipType: 'OWNER',
                identifier: 'urn:li:userGeneratedContent'
              }]
            }
          })
        });

        if (!registerResponse.ok) {
          const errorText = await registerResponse.text();
          throw new Error(`LinkedIn register upload error for image ${i + 1}: ${registerResponse.status} - ${errorText}`);
        }

        const registerResult = await registerResponse.json();
        const uploadUrl = registerResult.value.uploadMechanism['com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest'].uploadUrl;
        const asset = registerResult.value.asset;

        console.log(`[LinkedIn] Got upload URL for image ${i + 1}, asset: ${asset}`);

        // Download image from storage
        const imageResponse = await fetch(imageUrl);
        if (!imageResponse.ok) {
          throw new Error(`Failed to fetch image ${i + 1} from storage: ${imageResponse.status}`);
        }
        const imageBlob = await imageResponse.blob();
        const imageBuffer = await imageBlob.arrayBuffer();

        console.log(`[LinkedIn] Downloaded image ${i + 1}, size: ${imageBuffer.byteLength} bytes`);

        // Upload image binary to LinkedIn
        const uploadResponse = await fetch(uploadUrl, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${credentials.access_token}`,
            'Content-Type': imageBlob.type || 'image/png'
          },
          body: imageBuffer
        });

        if (!uploadResponse.ok) {
          const errorText = await uploadResponse.text();
          throw new Error(`LinkedIn image upload error for image ${i + 1}: ${uploadResponse.status} - ${errorText}`);
        }

        console.log(`[LinkedIn] Image ${i + 1} uploaded successfully`);
        uploadedAssets.push(asset);
      }

      await supabase.from('publish_logs').insert({
        publish_job_id: jobId,
        level: 'INFO',
        message: `Uploaded ${uploadedAssets.length} image(s) to LinkedIn`,
        data: { assets: uploadedAssets }
      });

      // Create post with all images
      const mediaArray = uploadedAssets.map((asset, idx) => ({
        status: 'READY',
        description: { text: caption.substring(0, 200) },
        media: asset,
        title: { text: post.title || `Image ${idx + 1}` }
      }));

      const postBody = {
        author: author,
        lifecycleState: 'PUBLISHED',
        specificContent: {
          'com.linkedin.ugc.ShareContent': {
            shareCommentary: { text: caption },
            shareMediaCategory: 'IMAGE',
            media: mediaArray
          }
        },
        visibility: {
          'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC'
        }
      };

      const postResponse = await fetch('https://api.linkedin.com/v2/ugcPosts', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${credentials.access_token}`,
          'Content-Type': 'application/json',
          'X-Restli-Protocol-Version': '2.0.0'
        },
        body: JSON.stringify(postBody)
      });

      if (!postResponse.ok) {
        const errorText = await postResponse.text();
        throw new Error(`LinkedIn post error: ${postResponse.status} - ${errorText}`);
      }

      const postResult = await postResponse.json();
      postId = postResult.id;

      console.log(`[LinkedIn] Post with ${uploadedAssets.length} image(s) created: ${postId}`);

    } else if (hasVideo) {
      // Video upload flow (single video only)
      console.log(`[LinkedIn] Registering video upload for: ${videoUrl}`);

      const registerResponse = await fetch('https://api.linkedin.com/v2/assets?action=registerUpload', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${credentials.access_token}`,
          'Content-Type': 'application/json',
          'X-Restli-Protocol-Version': '2.0.0'
        },
        body: JSON.stringify({
          registerUploadRequest: {
            recipes: ['urn:li:digitalmediaRecipe:feedshare-video'],
            owner: author,
            serviceRelationships: [{
              relationshipType: 'OWNER',
              identifier: 'urn:li:userGeneratedContent'
            }]
          }
        })
      });

      if (!registerResponse.ok) {
        const errorText = await registerResponse.text();
        throw new Error(`LinkedIn register upload (video) error: ${registerResponse.status} - ${errorText}`);
      }

      const registerResult = await registerResponse.json();
      const uploadUrl = registerResult.value.uploadMechanism['com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest'].uploadUrl;
      const asset = registerResult.value.asset;

      await supabase.from('publish_logs').insert({
        publish_job_id: jobId,
        level: 'INFO',
        message: 'Registered video upload with LinkedIn',
        data: { asset }
      });

      // Download video from storage
      const videoResponse = await fetch(videoUrl!);
      if (!videoResponse.ok) {
        throw new Error(`Failed to fetch video from storage: ${videoResponse.status}`);
      }
      const videoBlob = await videoResponse.blob();
      const videoBuffer = await videoBlob.arrayBuffer();

      console.log(`[LinkedIn] Downloaded video, size: ${videoBuffer.byteLength} bytes`);

      // Upload video binary to LinkedIn
      const uploadResponse = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${credentials.access_token}`,
          'Content-Type': videoBlob.type || 'video/mp4'
        },
        body: videoBuffer
      });

      if (!uploadResponse.ok) {
        const errorText = await uploadResponse.text();
        throw new Error(`LinkedIn video upload error: ${uploadResponse.status} - ${errorText}`);
      }

      await supabase.from('publish_logs').insert({
        publish_job_id: jobId,
        level: 'INFO',
        message: 'Video uploaded to LinkedIn',
        data: { asset }
      });

      // Small wait for LinkedIn processing (best-effort)
      await new Promise((r) => setTimeout(r, 2500));

      // Create post with video
      const postBody = {
        author: author,
        lifecycleState: 'PUBLISHED',
        specificContent: {
          'com.linkedin.ugc.ShareContent': {
            shareCommentary: { text: caption },
            shareMediaCategory: 'VIDEO',
            media: [{
              status: 'READY',
              description: { text: caption.substring(0, 200) },
              media: asset,
              title: { text: post.title || 'Shared Video' }
            }]
          }
        },
        visibility: {
          'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC'
        }
      };

      const postResponse = await fetch('https://api.linkedin.com/v2/ugcPosts', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${credentials.access_token}`,
          'Content-Type': 'application/json',
          'X-Restli-Protocol-Version': '2.0.0'
        },
        body: JSON.stringify(postBody)
      });

      if (!postResponse.ok) {
        const errorText = await postResponse.text();
        throw new Error(`LinkedIn post (video) error: ${postResponse.status} - ${errorText}`);
      }

      const postResult = await postResponse.json();
      postId = postResult.id;

      console.log(`[LinkedIn] Post with video created: ${postId}`);

    } else {
      // Text-only or link post
      interface ShareContent {
        shareCommentary: { text: string };
        shareMediaCategory: string;
        media?: { status: string; originalUrl: string }[];
      }
      
      const shareContent: ShareContent = {
        shareCommentary: { text: caption },
        shareMediaCategory: 'NONE'
      };

      // Add link if provided
      if (post.link_url) {
        shareContent.shareMediaCategory = 'ARTICLE';
        shareContent.media = [{
          status: 'READY',
          originalUrl: post.link_url
        }];
      }

      const postBody = {
        author: author,
        lifecycleState: 'PUBLISHED',
        specificContent: {
          'com.linkedin.ugc.ShareContent': shareContent
        },
        visibility: {
          'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC'
        }
      };

      const response = await fetch('https://api.linkedin.com/v2/ugcPosts', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${credentials.access_token}`,
          'Content-Type': 'application/json',
          'X-Restli-Protocol-Version': '2.0.0'
        },
        body: JSON.stringify(postBody)
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`LinkedIn API error: ${response.status} - ${errorText}`);
      }

      const result = await response.json();
      postId = result.id;
    }

    await supabase.from('publish_logs').insert({
      publish_job_id: jobId,
      level: 'INFO',
      message: 'Post published successfully',
      data: { post_id: postId }
    });

    // Post first comment if provided
    if (firstComment && postId) {
      try {
        const commentResponse = await fetch(`https://api.linkedin.com/v2/socialActions/${encodeURIComponent(postId)}/comments`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${credentials.access_token}`,
            'Content-Type': 'application/json',
            'X-Restli-Protocol-Version': '2.0.0'
          },
          body: JSON.stringify({
            actor: author,
            message: { text: firstComment }
          })
        });

        await supabase.from('publish_logs').insert({
          publish_job_id: jobId,
          level: commentResponse.ok ? 'INFO' : 'WARN',
          message: commentResponse.ok ? 'First comment posted' : 'Failed to post first comment',
          data: { status: commentResponse.status }
        });
      } catch (commentError) {
        console.error('[LinkedIn] Comment error:', commentError);
      }
    }

    // Update statuses
    await supabase
      .from('publish_jobs')
      .update({ status: 'SUCCESS' })
      .eq('id', jobId);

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
    console.error('[LinkedIn] Error:', err);

    // Best-effort: mark job/target as retrying/failed so it doesn't stay stuck
    if (jobId) {
      try {
        const { data: job } = await supabase
          .from('publish_jobs')
          .select('id, attempts, post_target_id')
          .eq('id', jobId)
          .single();

        const nextAttempt = (job?.attempts ?? 0) + 1;
        const willRetry = nextAttempt < 3;

        await supabase
          .from('publish_logs')
          .insert({
            publish_job_id: jobId,
            level: 'ERROR',
            message: 'LinkedIn publish failed',
            data: { error: err.message }
          });

        await supabase
          .from('publish_jobs')
          .update({
            status: willRetry ? 'RETRYING' : 'FAILED',
            last_error: err.message,
            run_at: willRetry ? new Date(Date.now() + 5 * 60 * 1000).toISOString() : undefined,
          })
          .eq('id', jobId);

        if (job?.post_target_id) {
          await supabase
            .from('post_targets')
            .update({ status: willRetry ? 'QUEUED' : 'FAILED' })
            .eq('id', job.post_target_id);
        }
      } catch (e) {
        console.error('[LinkedIn] Failed to persist error state:', e);
      }
    }

    return new Response(JSON.stringify({ error: err.message || 'Unknown error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
