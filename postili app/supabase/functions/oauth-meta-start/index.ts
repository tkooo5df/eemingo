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

  try {
    const META_APP_ID = Deno.env.get('META_APP_ID');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    if (!META_APP_ID) {
      throw new Error('META_APP_ID not configured');
    }

    const { workspace_id, platform, redirect_uri, user_id } = await req.json();

    if (!workspace_id || !platform || !redirect_uri || !user_id) {
      throw new Error('Missing required parameters (workspace_id, platform, redirect_uri, user_id)');
    }

    // Define scopes based on platform
    let scopes: string[];
    
    if (platform === 'FACEBOOK') {
      scopes = [
        'pages_show_list',
        'pages_read_engagement', 
        'pages_manage_posts',
        'pages_manage_engagement',
        'pages_read_user_content',
        'publish_video'
      ];
    } else if (platform === 'INSTAGRAM') {
      scopes = [
        'instagram_basic',
        'instagram_content_publish',
        'instagram_manage_comments',
        'pages_show_list',
        'pages_read_engagement'
      ];
    } else {
      throw new Error('Invalid platform');
    }

    // Generate cryptographically secure state token
    const state = crypto.randomUUID();
    
    // Initialize Supabase client with service role
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    // Store state server-side for CSRF protection
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
    const { error: stateError } = await supabase
      .from('oauth_states')
      .insert({
        state,
        workspace_id,
        user_id,
        platform,
        data: { redirect_uri, timestamp: Date.now() },
        expires_at: expiresAt.toISOString()
      });

    if (stateError) {
      console.error('[Meta OAuth Start] Error storing state:', stateError);
      throw new Error('Failed to initialize OAuth flow');
    }

    // Build Facebook OAuth URL
    const authUrl = new URL('https://www.facebook.com/v21.0/dialog/oauth');
    authUrl.searchParams.set('client_id', META_APP_ID);
    authUrl.searchParams.set('redirect_uri', redirect_uri);
    authUrl.searchParams.set('scope', scopes.join(','));
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('response_type', 'code');

    console.log(`[Meta OAuth Start] Generated OAuth URL for workspace: ${workspace_id}, platform: ${platform}`);

    return new Response(JSON.stringify({ 
      auth_url: authUrl.toString(),
      state 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Meta OAuth Start] Error:', err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
