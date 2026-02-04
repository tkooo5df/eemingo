import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { workspace_id, redirect_uri, frontend_redirect_uri } = await req.json();

    if (!workspace_id || !redirect_uri) {
      return new Response(
        JSON.stringify({ error: 'Missing workspace_id or redirect_uri' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verify user is authenticated
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace('Bearer ', '');
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(
        JSON.stringify({ error: 'Invalid token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const userId = claimsData.claims.sub;

    // Check workspace membership
    const { data: membership, error: membershipError } = await supabase
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', workspace_id)
      .eq('user_id', userId)
      .single();

    if (membershipError || !membership) {
      return new Response(
        JSON.stringify({ error: 'Not a member of this workspace' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const clientKey = Deno.env.get('TIKTOK_CLIENT_KEY');
    if (!clientKey) {
      return new Response(
        JSON.stringify({ error: 'TikTok client key not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Generate state for CSRF protection
    const codeVerifier = crypto.randomUUID() + crypto.randomUUID();
    
    // Generate code challenge for PKCE
    const encoder = new TextEncoder();
    const data = encoder.encode(codeVerifier);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = new Uint8Array(hashBuffer);
    const codeChallenge = btoa(String.fromCharCode(...hashArray))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    // Store OAuth state temporarily (we'll use a simple approach with state containing encoded info)
    const stateData = JSON.stringify({
      workspace_id,
      user_id: userId,
      redirect_uri,
      frontend_redirect_uri: frontend_redirect_uri || redirect_uri,
      code_verifier: codeVerifier,
      created_at: Date.now(),
    });
    
    // Store in base64 as part of state (TikTok allows long state values)
    const encodedState = btoa(stateData);

    // TikTok OAuth URL with required scopes
    const scopes = [
      'user.info.basic',
      'video.publish',
      'video.upload',
    ].join(',');

    const tiktokAuthUrl = new URL('https://www.tiktok.com/v2/auth/authorize/');
    tiktokAuthUrl.searchParams.set('client_key', clientKey);
    tiktokAuthUrl.searchParams.set('scope', scopes);
    tiktokAuthUrl.searchParams.set('response_type', 'code');
    tiktokAuthUrl.searchParams.set('redirect_uri', redirect_uri);
    tiktokAuthUrl.searchParams.set('state', encodedState);
    tiktokAuthUrl.searchParams.set('code_challenge', codeChallenge);
    tiktokAuthUrl.searchParams.set('code_challenge_method', 'S256');

    console.log('[TikTok OAuth] Starting flow for workspace:', workspace_id);
    console.log('[TikTok OAuth] Redirect URI:', redirect_uri);

    return new Response(
      JSON.stringify({ 
        url: tiktokAuthUrl.toString(),
        state: encodedState,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    console.error('[TikTok OAuth Start] Error:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
