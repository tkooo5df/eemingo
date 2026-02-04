import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    let code: string | null = null;
    let state: string | null = null;

    // TikTok redirects with GET request and query parameters
    if (req.method === 'GET') {
      const url = new URL(req.url);
      code = url.searchParams.get('code');
      state = url.searchParams.get('state');
      
      // Check for error from TikTok
      const error = url.searchParams.get('error');
      const errorDescription = url.searchParams.get('error_description');
      
      if (error) {
        console.error('[TikTok OAuth] Error from TikTok:', error, errorDescription);
        // Redirect to frontend with error
        let frontendUrl = 'https://postili.lovable.app/accounts';
        try {
          if (state) {
            const stateData = JSON.parse(atob(state));
            frontendUrl = stateData.frontend_redirect_uri || frontendUrl;
          }
        } catch {}
        return Response.redirect(`${frontendUrl}?error=${encodeURIComponent(errorDescription || error)}`, 302);
      }
    } else if (req.method === 'POST') {
      // Also support POST for manual callback handling
      const body = await req.json();
      code = body.code;
      state = body.state;
    }

    if (!code || !state) {
      console.error('[TikTok OAuth] Missing code or state');
      return new Response(
        JSON.stringify({ error: 'Missing code or state' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Decode state to get workspace info and code verifier
    let stateData;
    try {
      stateData = JSON.parse(atob(state));
    } catch {
      console.error('[TikTok OAuth] Invalid state');
      return new Response(
        JSON.stringify({ error: 'Invalid state' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { workspace_id, user_id, code_verifier, created_at, redirect_uri, frontend_redirect_uri } = stateData;
    const frontendUrl = frontend_redirect_uri || 'https://postili.lovable.app/accounts';

    // Check if state is expired (15 minutes)
    if (Date.now() - created_at > 15 * 60 * 1000) {
      console.error('[TikTok OAuth] State expired');
      return Response.redirect(`${frontendUrl}?error=${encodeURIComponent('OAuth state expired')}`, 302);
    }

    const clientKey = Deno.env.get('TIKTOK_CLIENT_KEY');
    const clientSecret = Deno.env.get('TIKTOK_CLIENT_SECRET');

    if (!clientKey || !clientSecret) {
      console.error('[TikTok OAuth] Missing credentials');
      return Response.redirect(`${frontendUrl}?error=${encodeURIComponent('TikTok credentials not configured')}`, 302);
    }

    // Exchange code for access token
    const tokenUrl = 'https://open.tiktokapis.com/v2/oauth/token/';
    const tokenBody = new URLSearchParams({
      client_key: clientKey,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirect_uri,
      code_verifier,
    });

    console.log('[TikTok OAuth] Exchanging code for token...');

    const tokenResponse = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: tokenBody.toString(),
    });

    const tokenData = await tokenResponse.json();

    if (tokenData.error || !tokenData.access_token) {
      console.error('[TikTok OAuth] Token error:', tokenData);
      const errorMsg = tokenData.error_description || tokenData.error || 'Failed to get access token';
      return Response.redirect(`${frontendUrl}?error=${encodeURIComponent(errorMsg)}`, 302);
    }

    const { access_token, refresh_token, expires_in, open_id, scope } = tokenData;

    // Fetch user info
    console.log('[TikTok OAuth] Fetching user info...');
    const userInfoResponse = await fetch(
      'https://open.tiktokapis.com/v2/user/info/?fields=open_id,union_id,avatar_url,display_name,username',
      {
        headers: {
          Authorization: `Bearer ${access_token}`,
        },
      }
    );

    const userInfoData = await userInfoResponse.json();
    
    if (userInfoData.error?.code !== 'ok' && userInfoData.error) {
      console.error('[TikTok OAuth] User info error:', userInfoData);
    }

    const userInfo = userInfoData.data?.user || {};
    const displayName = userInfo.display_name || userInfo.username || `TikTok User`;

    console.log('[TikTok OAuth] Got user:', displayName);

    // Store in database
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceClient = createClient(
      supabaseUrl,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Check if account already exists
    const { data: existingAccount } = await serviceClient
      .from('social_accounts')
      .select('id')
      .eq('workspace_id', workspace_id)
      .eq('platform', 'TIKTOK')
      .eq('metadata->>open_id', open_id)
      .single();

    const credentials = {
      access_token,
      refresh_token,
      expires_at: Date.now() + (expires_in * 1000),
      open_id,
      scope,
    };

    const metadata = {
      open_id,
      username: userInfo.username,
      avatar_url: userInfo.avatar_url,
      union_id: userInfo.union_id,
    };

    if (existingAccount) {
      // Update existing account
      const { error: updateError } = await serviceClient
        .from('social_accounts')
        .update({
          display_name: displayName,
          credentials_encrypted: credentials,
          metadata,
          status: 'CONNECTED',
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingAccount.id);

      if (updateError) {
        console.error('[TikTok OAuth] Update error:', updateError);
        return Response.redirect(`${frontendUrl}?error=${encodeURIComponent('Failed to save account')}`, 302);
      }

      console.log('[TikTok OAuth] Updated existing account');
    } else {
      // Create new account
      const { error: insertError } = await serviceClient
        .from('social_accounts')
        .insert({
          workspace_id,
          platform: 'TIKTOK',
          display_name: displayName,
          auth_type: 'OAUTH',
          credentials_encrypted: credentials,
          metadata,
          status: 'CONNECTED',
        });

      if (insertError) {
        console.error('[TikTok OAuth] Insert error:', insertError);
        return Response.redirect(`${frontendUrl}?error=${encodeURIComponent('Failed to save account')}`, 302);
      }

      console.log('[TikTok OAuth] Created new account');
    }

    // Redirect to frontend with success
    console.log('[TikTok OAuth] Redirecting to frontend:', frontendUrl);
    return Response.redirect(`${frontendUrl}?success=tiktok&display_name=${encodeURIComponent(displayName)}`, 302);

  } catch (error: unknown) {
    console.error('[TikTok OAuth Callback] Error:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    
    // Try to redirect to a fallback URL
    return Response.redirect(`https://postili.lovable.app/accounts?error=${encodeURIComponent(message)}`, 302);
  }
});
