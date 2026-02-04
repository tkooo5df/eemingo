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
    const { workspace_id, redirect_uri, user_id } = await req.json();

    if (!workspace_id || !redirect_uri || !user_id) {
      throw new Error('workspace_id, redirect_uri, and user_id are required');
    }

    const clientId = Deno.env.get('LINKEDIN_CLIENT_ID');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    if (!clientId) {
      throw new Error('LINKEDIN_CLIENT_ID is not configured');
    }

    // LinkedIn OAuth 2.0 scopes for sharing posts
    const scopes = [
      'openid',
      'profile',
      'w_member_social'
    ].join(' ');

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
        platform: 'LINKEDIN',
        data: { redirect_uri, timestamp: Date.now() },
        expires_at: expiresAt.toISOString()
      });

    if (stateError) {
      console.error('[LinkedIn OAuth Start] Error storing state:', stateError);
      throw new Error('Failed to initialize OAuth flow');
    }

    // Build LinkedIn authorization URL
    const authUrl = new URL('https://www.linkedin.com/oauth/v2/authorization');
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirect_uri);
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('scope', scopes);

    console.log('Generated LinkedIn OAuth URL for workspace:', workspace_id);

    return new Response(
      JSON.stringify({ url: authUrl.toString(), state }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: unknown) {
    console.error('Error in oauth-linkedin-start:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: message }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
