import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Handle GET request (redirect from Google)
  if (req.method === 'GET') {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const error = url.searchParams.get('error');

    // Get frontend redirect URI from state
    let frontendRedirectUri = '/accounts';
    if (state) {
      const { data: stateData } = await supabase
        .from('oauth_states')
        .select('data')
        .eq('state', state)
        .single();
      if (stateData?.data?.redirect_uri) {
        frontendRedirectUri = stateData.data.redirect_uri;
      }
    }

    if (error) {
      const redirectUrl = new URL(frontendRedirectUri);
      redirectUrl.searchParams.set('error', error);
      redirectUrl.searchParams.set('provider', 'youtube');
      return Response.redirect(redirectUrl.toString(), 302);
    }

    if (!code || !state) {
      const redirectUrl = new URL(frontendRedirectUri);
      redirectUrl.searchParams.set('error', 'Missing code or state');
      redirectUrl.searchParams.set('provider', 'youtube');
      return Response.redirect(redirectUrl.toString(), 302);
    }

    try {
      const result = await processYouTubeCallback(supabase, code, state);
      const redirectUrl = new URL(result.redirect_uri);
      redirectUrl.searchParams.set('youtube_success', 'true');
      redirectUrl.searchParams.set('display_name', result.display_name);
      return Response.redirect(redirectUrl.toString(), 302);
    } catch (err: unknown) {
      const error = err as Error;
      console.error('[YouTube OAuth Callback] Error:', error.message);
      const redirectUrl = new URL(frontendRedirectUri);
      redirectUrl.searchParams.set('error', error.message);
      redirectUrl.searchParams.set('provider', 'youtube');
      return Response.redirect(redirectUrl.toString(), 302);
    }
  }

  // Handle OPTIONS for CORS
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // Handle POST request (from frontend)
  if (req.method === 'POST') {
    try {
      const { code, state } = await req.json();

      if (!code || !state) {
        throw new Error('Missing code or state');
      }

      const result = await processYouTubeCallback(supabase, code, state);
      return new Response(
        JSON.stringify({ success: true, display_name: result.display_name }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    } catch (error: unknown) {
      const err = error as Error;
      console.error('[YouTube OAuth Callback] POST Error:', err.message);
      return new Response(
        JSON.stringify({ error: err.message }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
  }

  return new Response('Method not allowed', { status: 405 });
});

async function processYouTubeCallback(supabase: any, code: string, state: string) {
  // Validate state and get stored data
  const { data: stateData, error: stateError } = await supabase
    .from('oauth_states')
    .select('*')
    .eq('state', state)
    .eq('platform', 'youtube')
    .single();

  if (stateError || !stateData) {
    throw new Error('Invalid or expired OAuth state');
  }

  // Check if state is expired
  if (new Date(stateData.expires_at) < new Date()) {
    await supabase.from('oauth_states').delete().eq('state', state);
    throw new Error('OAuth state expired');
  }

  const { workspace_id, data: storedData } = stateData;
  const { redirect_uri, code_verifier } = storedData;

  // Delete used state
  await supabase.from('oauth_states').delete().eq('state', state);

  // Exchange code for tokens
  const clientId = Deno.env.get('GOOGLE_CLIENT_ID')!;
  const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET')!;
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const youtubeCallbackUrl = `${supabaseUrl}/functions/v1/oauth-youtube-callback`;

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      code_verifier,
      grant_type: 'authorization_code',
      redirect_uri: youtubeCallbackUrl,
    }),
  });

  if (!tokenResponse.ok) {
    const errorText = await tokenResponse.text();
    console.error('[YouTube OAuth] Token exchange failed:', errorText);
    throw new Error('Failed to exchange code for tokens');
  }

  const tokens = await tokenResponse.json();
  console.log('[YouTube OAuth] Token exchange successful');

  // Get YouTube channel info
  const channelResponse = await fetch(
    'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
    {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    }
  );

  if (!channelResponse.ok) {
    const errorText = await channelResponse.text();
    console.error('[YouTube OAuth] Failed to fetch channel:', errorText);
    throw new Error('Failed to fetch YouTube channel info');
  }

  const channelData = await channelResponse.json();
  
  if (!channelData.items || channelData.items.length === 0) {
    throw new Error('No YouTube channel found for this account');
  }

  const channel = channelData.items[0];
  const channelId = channel.id;
  const displayName = channel.snippet.title;
  const thumbnailUrl = channel.snippet.thumbnails?.default?.url;

  console.log('[YouTube OAuth] Channel info:', { channelId, displayName });

  // Check if account already exists
  const { data: existingAccount } = await supabase
    .from('social_accounts')
    .select('id')
    .eq('workspace_id', workspace_id)
    .eq('platform', 'YOUTUBE')
    .eq('metadata->>channel_id', channelId)
    .single();

  const credentials = {
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
    token_type: tokens.token_type,
    scope: tokens.scope,
  };

  const metadata = {
    channel_id: channelId,
    thumbnail_url: thumbnailUrl,
    custom_url: channel.snippet.customUrl,
  };

  if (existingAccount) {
    // Update existing account
    const { error: updateError } = await supabase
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
      console.error('[YouTube OAuth] Failed to update account:', updateError);
      throw new Error('Failed to update YouTube account');
    }

    console.log('[YouTube OAuth] Updated existing account:', existingAccount.id);
  } else {
    // Create new account
    const { error: insertError } = await supabase.from('social_accounts').insert({
      workspace_id,
      platform: 'YOUTUBE',
      display_name: displayName,
      auth_type: 'OAUTH',
      credentials_encrypted: credentials,
      metadata,
      status: 'CONNECTED',
    });

    if (insertError) {
      console.error('[YouTube OAuth] Failed to create account:', insertError);
      throw new Error('Failed to save YouTube account');
    }

    console.log('[YouTube OAuth] Created new account for workspace:', workspace_id);
  }

  return { success: true, display_name: displayName, redirect_uri };
}
