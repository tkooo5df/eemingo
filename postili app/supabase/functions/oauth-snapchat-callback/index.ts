import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle both GET (redirect from Snapchat) and POST (from frontend)
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Handle GET request (OAuth redirect from Snapchat)
  if (req.method === 'GET') {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const oauthError = url.searchParams.get('error');
    const errorDescription = url.searchParams.get('error_description');

    const redirectWithParams = (redirectUri: string, params: Record<string, string>) => {
      const redirectUrl = new URL(redirectUri);
      for (const [k, v] of Object.entries(params)) {
        redirectUrl.searchParams.set(k, v);
      }
      return Response.redirect(redirectUrl.toString(), 302);
    };

    // Try to resolve the frontend URL from stored state (so we never hardcode preview/prod URLs)
    const resolveRedirectUri = async (): Promise<string | null> => {
      if (!state) return null;
      const { data: stateRow } = await supabase
        .from('oauth_states')
        .select('data')
        .eq('state', state)
        .single();
      const uri = (stateRow?.data as any)?.redirect_uri;
      return typeof uri === 'string' && uri.startsWith('http') ? uri : null;
    };

    if (oauthError) {
      console.error('[Snapchat Callback] OAuth error:', oauthError, errorDescription);
      const redirectUri = await resolveRedirectUri();
      if (redirectUri) {
        return redirectWithParams(redirectUri, {
          error: errorDescription || oauthError,
          provider: 'snapchat',
        });
      }
      return new Response(JSON.stringify({ error: errorDescription || oauthError }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!code || !state) {
      const redirectUri = await resolveRedirectUri();
      if (redirectUri) {
        return redirectWithParams(redirectUri, {
          error: 'Missing code or state parameter',
          provider: 'snapchat',
        });
      }
      return new Response(JSON.stringify({ error: 'Missing code or state parameter' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    try {
      const result = await processSnapchatCallback(supabase, code, state);
      const redirectUri = result.redirect_uri;

      return redirectWithParams(redirectUri, {
        snapchat_success: 'true',
        display_name: result.display_name,
      });
    } catch (err) {
      const e = err as Error;
      console.error('[Snapchat Callback] Error:', e.message);

      const redirectUri = await resolveRedirectUri();
      if (redirectUri) {
        return redirectWithParams(redirectUri, {
          error: e.message,
          provider: 'snapchat',
        });
      }

      return new Response(JSON.stringify({ error: e.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  // Handle OPTIONS for CORS
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // Handle POST request (from frontend if needed)
  try {
    const { code, state } = await req.json();

    if (!code || !state) {
      throw new Error('Missing code or state parameter');
    }

    const result = await processSnapchatCallback(supabase, code, state);

    return new Response(
      JSON.stringify(result),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Snapchat Callback] Error:', err.message);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

async function processSnapchatCallback(supabase: any, code: string, state: string) {
  console.log('[Snapchat Callback] Processing callback with state:', state);

  // Validate state from database
  const { data: storedState, error: stateError } = await supabase
    .from('oauth_states')
    .select('*')
    .eq('state', state)
    .eq('platform', 'snapchat')
    .single();

  if (stateError || !storedState) {
    console.error('[Snapchat Callback] Invalid state:', stateError);
    throw new Error('Invalid or expired state parameter');
  }

  // Check expiration
  if (new Date(storedState.expires_at) < new Date()) {
    await supabase.from('oauth_states').delete().eq('state', state);
    throw new Error('OAuth state has expired');
  }

  const { workspace_id, data: stateData } = storedState;
  const codeVerifier = (stateData as any)?.code_verifier;
  const redirectUri = (stateData as any)?.redirect_uri;

  if (typeof redirectUri !== 'string' || !redirectUri.startsWith('http')) {
    throw new Error('Missing redirect URI in OAuth state');
  }

  // Delete the used state (one-time use)
  await supabase.from('oauth_states').delete().eq('state', state);

  // Exchange code for tokens (Login Kit)
  const clientId = Deno.env.get('SNAPCHAT_CLIENT_ID')!;
  const clientSecret = Deno.env.get('SNAPCHAT_CLIENT_SECRET')!;
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const snapchatCallbackUrl = `${supabaseUrl}/functions/v1/oauth-snapchat-callback`;

  const tokenResponse = await fetch('https://accounts.snapchat.com/accounts/oauth2/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: snapchatCallbackUrl,
      client_id: clientId,
      client_secret: clientSecret,
      code_verifier: codeVerifier,
    }),
  });

  const tokenData = await tokenResponse.json();

  if (!tokenResponse.ok) {
    console.error('[Snapchat Callback] Token exchange failed:', tokenData);
    throw new Error(tokenData.error_description || tokenData.error || 'Failed to exchange token');
  }

  console.log('[Snapchat Callback] Token exchange successful');

  // Get user info using Login Kit
  const profileResponse = await fetch('https://kit.snapchat.com/v1/me', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: `query { me { displayName externalId } }`,
    }),
  });

  const profileJson = await profileResponse.json();

  // Check for actual errors (empty array [] is not an error)
  const hasErrors = profileJson?.errors && Array.isArray(profileJson.errors) && profileJson.errors.length > 0;
  
  if (!profileResponse.ok || hasErrors) {
    console.error('[Snapchat Callback] Failed to get user info:', profileJson);
    throw new Error('Failed to get Snapchat user info');
  }

  const me = profileJson?.data?.me;
  const displayName = me?.displayName || 'Snapchat User';
  const userId = me?.externalId;

  if (!userId) {
    console.error('[Snapchat Callback] Missing externalId in profile response:', profileJson);
    throw new Error('Failed to get Snapchat user info');
  }

  console.log('[Snapchat Callback] Got user info:', displayName);

  // Check if account already exists
  const { data: existingAccount } = await supabase
    .from('social_accounts')
    .select('id')
    .eq('workspace_id', workspace_id)
    .eq('platform', 'SNAPCHAT')
    .eq('metadata->>snapchat_user_id', userId)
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
          token_type: tokenData.token_type,
        },
        status: 'CONNECTED',
        updated_at: new Date().toISOString(),
      })
      .eq('id', existingAccount.id);

    if (updateError) {
      console.error('[Snapchat Callback] Failed to update account:', updateError);
      throw new Error('Failed to update Snapchat account');
    }

    console.log('[Snapchat Callback] Updated existing account');
    return {
      success: true,
      display_name: displayName,
      redirect_uri: redirectUri,
      updated: true,
    };
  }

  // Create new social account
  const { error: insertError } = await supabase.from('social_accounts').insert({
    workspace_id,
    platform: 'SNAPCHAT',
    auth_type: 'OAUTH',
    display_name: displayName,
    credentials_encrypted: {
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token,
      expires_at: Date.now() + (tokenData.expires_in * 1000),
      token_type: tokenData.token_type,
    },
    metadata: {
      snapchat_user_id: userId,
    },
    status: 'CONNECTED',
  });

  if (insertError) {
    console.error('[Snapchat Callback] Failed to create account:', insertError);
    throw new Error('Failed to save Snapchat account');
  }

  console.log('[Snapchat Callback] Created new Snapchat account for:', displayName);

  return {
    success: true,
    display_name: displayName,
    redirect_uri: redirectUri,
  };
}
