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

    const clientId = Deno.env.get('SNAPCHAT_CLIENT_ID');
    if (!clientId) {
      throw new Error('SNAPCHAT_CLIENT_ID not configured');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Generate state and PKCE code verifier
    const state = crypto.randomUUID();
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = await generateCodeChallenge(codeVerifier);

    // Store state in database for validation
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 minutes
    const { error: stateError } = await supabase.from('oauth_states').insert({
      state,
      workspace_id,
      user_id,
      platform: 'snapchat',
      expires_at: expiresAt,
      data: { redirect_uri, code_verifier: codeVerifier },
    });

    if (stateError) {
      console.error('[Snapchat OAuth] Failed to store state:', stateError);
      throw new Error('Failed to initialize OAuth flow');
    }

    // Snapchat OAuth 2.0 authorization URL
    // Use full scope URIs as required by Snapchat OAuth 2.0
    const scopes = [
      'https://auth.snapchat.com/oauth2/api/user.display_name',
      'https://auth.snapchat.com/oauth2/api/user.external_id',
    ];

    const snapchatCallbackUrl = `${supabaseUrl}/functions/v1/oauth-snapchat-callback`;

    // Login Kit OAuth endpoints
    const authUrl = new URL('https://accounts.snapchat.com/accounts/oauth2/auth');
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', snapchatCallbackUrl);
    authUrl.searchParams.set('scope', scopes.join(' '));
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');

    // Snapchat is sensitive to scope-space encoding; ensure %20 instead of "+"
    const finalAuthUrl = authUrl.toString().replace(/\+/g, '%20');

    console.log('[Snapchat OAuth] Generated auth URL for workspace:', workspace_id);

    return new Response(
      JSON.stringify({ url: finalAuthUrl, state }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Snapchat OAuth Start] Error:', err.message);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

function generateCodeVerifier(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return base64UrlEncode(array);
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

function base64UrlEncode(buffer: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < buffer.length; i++) {
    binary += String.fromCharCode(buffer[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
