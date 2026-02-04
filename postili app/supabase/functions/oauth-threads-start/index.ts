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

    const appId = Deno.env.get('THREADS_APP_ID');
    if (!appId) {
      throw new Error('THREADS_APP_ID not configured');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Generate state for CSRF protection
    const state = crypto.randomUUID();

    // Store state in database for validation
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 minutes
    const { error: stateError } = await supabase.from('oauth_states').insert({
      state,
      workspace_id,
      user_id,
      platform: 'threads',
      expires_at: expiresAt,
      data: { redirect_uri },
    });

    if (stateError) {
      console.error('[Threads OAuth] Failed to store state:', stateError);
      throw new Error('Failed to initialize OAuth flow');
    }

    // Build the callback URL (Supabase Edge Function URL)
    const callbackUrl = `${supabaseUrl}/functions/v1/oauth-threads-callback`;

    // Threads OAuth 2.0 authorization URL (uses Meta's Threads API)
    // Scopes: threads_basic, threads_content_publish, threads_manage_insights, threads_manage_replies
    const scopes = ['threads_basic', 'threads_content_publish'];
    const authUrl = new URL('https://threads.net/oauth/authorize');
    authUrl.searchParams.set('client_id', appId);
    authUrl.searchParams.set('redirect_uri', callbackUrl);
    authUrl.searchParams.set('scope', scopes.join(','));
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('state', state);

    console.log('[Threads OAuth] Generated auth URL for workspace:', workspace_id);

    return new Response(
      JSON.stringify({ url: authUrl.toString(), state }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Threads OAuth Start] Error:', err.message);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
