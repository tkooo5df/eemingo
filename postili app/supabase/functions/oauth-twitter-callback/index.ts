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

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const { code, state, redirect_uri } = await req.json();

    if (!code || !state) {
      throw new Error('Missing code or state parameter');
    }

    console.log('[Twitter Callback] Processing callback with state:', state);

    // Validate state from database
    const { data: storedState, error: stateError } = await supabase
      .from('oauth_states')
      .select('*')
      .eq('state', state)
      .eq('platform', 'twitter')
      .single();

    if (stateError || !storedState) {
      console.error('[Twitter Callback] Invalid state:', stateError);
      throw new Error('Invalid or expired state parameter');
    }

    // Check expiration
    if (new Date(storedState.expires_at) < new Date()) {
      await supabase.from('oauth_states').delete().eq('state', state);
      throw new Error('OAuth state has expired');
    }

    const { workspace_id, data: stateData } = storedState;
    const codeVerifier = stateData?.code_verifier;
    const storedRedirectUri = stateData?.redirect_uri || redirect_uri;

    // Delete the used state
    await supabase.from('oauth_states').delete().eq('state', state);

    // Exchange code for tokens
    const clientId = Deno.env.get('TWITTER_CLIENT_ID')!;
    const clientSecret = Deno.env.get('TWITTER_CLIENT_SECRET')!;

    const tokenResponse = await fetch('https://api.twitter.com/2/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: storedRedirectUri,
        code_verifier: codeVerifier,
      }),
    });

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok) {
      console.error('[Twitter Callback] Token exchange failed:', tokenData);
      throw new Error(tokenData.error_description || 'Failed to exchange token');
    }

    console.log('[Twitter Callback] Token exchange successful');

    // Get user info
    const userResponse = await fetch('https://api.twitter.com/2/users/me', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
      },
    });

    const userData = await userResponse.json();

    if (!userResponse.ok) {
      console.error('[Twitter Callback] Failed to get user info:', userData);
      throw new Error('Failed to get Twitter user info');
    }

    const twitterUser = userData.data;
    console.log('[Twitter Callback] Got user info:', twitterUser.username);

    // Check if account already exists
    const { data: existingAccount } = await supabase
      .from('social_accounts')
      .select('id')
      .eq('workspace_id', workspace_id)
      .eq('platform', 'TWITTER')
      .eq('metadata->>twitter_user_id', twitterUser.id)
      .single();

    if (existingAccount) {
      // Update existing account
      const { error: updateError } = await supabase
        .from('social_accounts')
        .update({
          credentials_encrypted: {
            access_token: tokenData.access_token,
            refresh_token: tokenData.refresh_token,
            expires_at: Date.now() + (tokenData.expires_in * 1000),
          },
          status: 'CONNECTED',
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingAccount.id);

      if (updateError) {
        console.error('[Twitter Callback] Failed to update account:', updateError);
        throw new Error('Failed to update Twitter account');
      }

      console.log('[Twitter Callback] Updated existing account');
      return new Response(
        JSON.stringify({ 
          success: true, 
          display_name: `@${twitterUser.username}`,
          updated: true 
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Create new social account
    const { error: insertError } = await supabase.from('social_accounts').insert({
      workspace_id,
      platform: 'TWITTER',
      auth_type: 'OAUTH',
      display_name: `@${twitterUser.username}`,
      credentials_encrypted: {
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token,
        expires_at: Date.now() + (tokenData.expires_in * 1000),
      },
      metadata: {
        twitter_user_id: twitterUser.id,
        username: twitterUser.username,
        name: twitterUser.name,
      },
      status: 'CONNECTED',
    });

    if (insertError) {
      console.error('[Twitter Callback] Failed to create account:', insertError);
      throw new Error('Failed to save Twitter account');
    }

    console.log('[Twitter Callback] Created new Twitter account for @' + twitterUser.username);

    return new Response(
      JSON.stringify({ 
        success: true, 
        display_name: `@${twitterUser.username}` 
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Twitter Callback] Error:', err.message);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
