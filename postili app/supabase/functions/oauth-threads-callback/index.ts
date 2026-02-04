import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    // Handle GET request (redirect from Threads)
    if (req.method === 'GET') {
      const url = new URL(req.url);
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      const error = url.searchParams.get('error');
      const errorDescription = url.searchParams.get('error_description');

      if (error) {
        console.error('[Threads OAuth Callback] Error from Threads:', error, errorDescription);
        return Response.redirect(
          `${supabaseUrl.replace('.supabase.co', '.lovable.app')}/accounts?error=${encodeURIComponent(errorDescription || error)}&provider=threads`,
          302
        );
      }

      if (!code || !state) {
        return Response.redirect(
          `${supabaseUrl.replace('.supabase.co', '.lovable.app')}/accounts?error=Missing code or state&provider=threads`,
          302
        );
      }

      // Validate state
      const { data: stateData, error: stateError } = await supabase
        .from('oauth_states')
        .select('*')
        .eq('state', state)
        .eq('platform', 'threads')
        .single();

      if (stateError || !stateData) {
        console.error('[Threads OAuth] Invalid state:', stateError);
        return Response.redirect(
          `${supabaseUrl.replace('.supabase.co', '.lovable.app')}/accounts?error=Invalid state&provider=threads`,
          302
        );
      }

      // Check if state has expired
      if (new Date(stateData.expires_at) < new Date()) {
        await supabase.from('oauth_states').delete().eq('state', state);
        return Response.redirect(
          `${supabaseUrl.replace('.supabase.co', '.lovable.app')}/accounts?error=Session expired&provider=threads`,
          302
        );
      }

      // Delete the used state
      await supabase.from('oauth_states').delete().eq('state', state);

      const appId = Deno.env.get('THREADS_APP_ID')!;
      const appSecret = Deno.env.get('THREADS_APP_SECRET')!;
      const callbackUrl = `${supabaseUrl}/functions/v1/oauth-threads-callback`;

      // Exchange code for short-lived access token
      const tokenResponse = await fetch('https://graph.threads.net/oauth/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: appId,
          client_secret: appSecret,
          grant_type: 'authorization_code',
          redirect_uri: callbackUrl,
          code,
        }),
      });

      const tokenData = await tokenResponse.json();

      if (!tokenResponse.ok || tokenData.error) {
        console.error('[Threads OAuth] Token exchange failed:', tokenData);
        return Response.redirect(
          `${supabaseUrl.replace('.supabase.co', '.lovable.app')}/accounts?error=${encodeURIComponent(tokenData.error?.message || 'Token exchange failed')}&provider=threads`,
          302
        );
      }

      const shortLivedToken = tokenData.access_token;
      const userId = tokenData.user_id;

      // Exchange short-lived token for long-lived token
      const longLivedResponse = await fetch(
        `https://graph.threads.net/access_token?grant_type=th_exchange_token&client_secret=${appSecret}&access_token=${shortLivedToken}`,
        { method: 'GET' }
      );

      const longLivedData = await longLivedResponse.json();

      if (!longLivedResponse.ok || longLivedData.error) {
        console.error('[Threads OAuth] Long-lived token exchange failed:', longLivedData);
        // Fall back to short-lived token
      }

      const accessToken = longLivedData.access_token || shortLivedToken;
      const expiresIn = longLivedData.expires_in || 3600; // Default 1 hour for short-lived

      // Get user profile
      const profileResponse = await fetch(
        `https://graph.threads.net/v1.0/me?fields=id,username,threads_profile_picture_url,threads_biography&access_token=${accessToken}`
      );

      const profileData = await profileResponse.json();

      if (!profileResponse.ok || profileData.error) {
        console.error('[Threads OAuth] Profile fetch failed:', profileData);
        return Response.redirect(
          `${supabaseUrl.replace('.supabase.co', '.lovable.app')}/accounts?error=Failed to fetch profile&provider=threads`,
          302
        );
      }

      const displayName = `@${profileData.username}`;

      // Check for existing account
      const { data: existingAccount } = await supabase
        .from('social_accounts')
        .select('id')
        .eq('workspace_id', stateData.workspace_id)
        .eq('platform', 'THREADS')
        .single();

      const credentials = {
        access_token: accessToken,
        user_id: userId || profileData.id,
        expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
      };

      const metadata = {
        username: profileData.username,
        profile_picture_url: profileData.threads_profile_picture_url,
        biography: profileData.threads_biography,
      };

      if (existingAccount) {
        // Update existing account
        const { error: updateError } = await supabase
          .from('social_accounts')
          .update({
            credentials_encrypted: credentials,
            display_name: displayName,
            status: 'CONNECTED',
            metadata,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingAccount.id);

        if (updateError) {
          console.error('[Threads OAuth] Update failed:', updateError);
          return Response.redirect(
            `${supabaseUrl.replace('.supabase.co', '.lovable.app')}/accounts?error=Failed to update account&provider=threads`,
            302
          );
        }
      } else {
        // Create new account
        const { error: insertError } = await supabase
          .from('social_accounts')
          .insert({
            workspace_id: stateData.workspace_id,
            platform: 'THREADS',
            display_name: displayName,
            auth_type: 'OAUTH',
            credentials_encrypted: credentials,
            status: 'CONNECTED',
            metadata,
          });

        if (insertError) {
          console.error('[Threads OAuth] Insert failed:', insertError);
          return Response.redirect(
            `${supabaseUrl.replace('.supabase.co', '.lovable.app')}/accounts?error=Failed to create account&provider=threads`,
            302
          );
        }
      }

      console.log('[Threads OAuth] Successfully connected:', displayName);

      // Get the frontend redirect URI from state data
      const frontendUrl = stateData.data?.redirect_uri || 'https://postili.lovable.app/accounts';
      const redirectUrl = new URL(frontendUrl);
      redirectUrl.searchParams.set('threads_success', 'true');
      redirectUrl.searchParams.set('display_name', displayName);

      return Response.redirect(redirectUrl.toString(), 302);
    }

    // Handle POST request (from frontend callback)
    const { code, state, redirect_uri } = await req.json();

    if (!code || !state) {
      throw new Error('code and state are required');
    }

    // Validate state
    const { data: stateData, error: stateError } = await supabase
      .from('oauth_states')
      .select('*')
      .eq('state', state)
      .eq('platform', 'threads')
      .single();

    if (stateError || !stateData) {
      throw new Error('Invalid or expired state');
    }

    if (new Date(stateData.expires_at) < new Date()) {
      await supabase.from('oauth_states').delete().eq('state', state);
      throw new Error('Session expired');
    }

    await supabase.from('oauth_states').delete().eq('state', state);

    const appId = Deno.env.get('THREADS_APP_ID')!;
    const appSecret = Deno.env.get('THREADS_APP_SECRET')!;
    const callbackUrl = `${supabaseUrl}/functions/v1/oauth-threads-callback`;

    // Exchange code for token
    const tokenResponse = await fetch('https://graph.threads.net/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: appId,
        client_secret: appSecret,
        grant_type: 'authorization_code',
        redirect_uri: callbackUrl,
        code,
      }),
    });

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok || tokenData.error) {
      throw new Error(tokenData.error?.message || 'Token exchange failed');
    }

    // Exchange for long-lived token
    const longLivedResponse = await fetch(
      `https://graph.threads.net/access_token?grant_type=th_exchange_token&client_secret=${appSecret}&access_token=${tokenData.access_token}`,
      { method: 'GET' }
    );

    const longLivedData = await longLivedResponse.json();
    const accessToken = longLivedData.access_token || tokenData.access_token;
    const expiresIn = longLivedData.expires_in || 3600;

    // Get profile
    const profileResponse = await fetch(
      `https://graph.threads.net/v1.0/me?fields=id,username,threads_profile_picture_url&access_token=${accessToken}`
    );

    const profileData = await profileResponse.json();
    const displayName = `@${profileData.username}`;

    // Save account
    const { data: existingAccount } = await supabase
      .from('social_accounts')
      .select('id')
      .eq('workspace_id', stateData.workspace_id)
      .eq('platform', 'THREADS')
      .single();

    const credentials = {
      access_token: accessToken,
      user_id: tokenData.user_id || profileData.id,
      expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
    };

    if (existingAccount) {
      await supabase
        .from('social_accounts')
        .update({
          credentials_encrypted: credentials,
          display_name: displayName,
          status: 'CONNECTED',
          metadata: { username: profileData.username },
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingAccount.id);
    } else {
      await supabase.from('social_accounts').insert({
        workspace_id: stateData.workspace_id,
        platform: 'THREADS',
        display_name: displayName,
        auth_type: 'OAUTH',
        credentials_encrypted: credentials,
        status: 'CONNECTED',
        metadata: { username: profileData.username },
      });
    }

    return new Response(
      JSON.stringify({ success: true, display_name: displayName }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Threads OAuth Callback] Error:', err.message);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
