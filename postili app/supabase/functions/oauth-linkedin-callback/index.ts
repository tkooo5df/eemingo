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
    const { code, state, redirect_uri } = await req.json();

    if (!code || !state) {
      throw new Error('code and state are required');
    }

    const clientId = Deno.env.get('LINKEDIN_CLIENT_ID');
    const clientSecret = Deno.env.get('LINKEDIN_CLIENT_SECRET');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    if (!clientId || !clientSecret) {
      throw new Error('LinkedIn credentials are not configured');
    }

    // Initialize Supabase client
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // ========================================
    // CSRF PROTECTION: Validate state server-side
    // ========================================
    const { data: stateRecord, error: stateError } = await supabase
      .from('oauth_states')
      .select('*')
      .eq('state', state)
      .gte('expires_at', new Date().toISOString())
      .single();

    if (stateError || !stateRecord) {
      console.error('[LinkedIn OAuth Callback] Invalid or expired state:', stateError);
      throw new Error('Invalid or expired OAuth state. Please try again.');
    }

    const { workspace_id, user_id } = stateRecord;
    const stateData = stateRecord.data as { redirect_uri: string; timestamp: number };

    // Verify redirect_uri matches (optional additional security)
    if (stateData.redirect_uri && stateData.redirect_uri !== redirect_uri) {
      console.error('[LinkedIn OAuth Callback] Redirect URI mismatch');
      throw new Error('Invalid OAuth callback');
    }

    // Delete state immediately to prevent reuse (one-time use)
    await supabase.from('oauth_states').delete().eq('state', state);

    console.log('Exchanging code for LinkedIn access token...');

    // Exchange code for access token
    const tokenResponse = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok) {
      console.error('LinkedIn token error:', tokenData);
      throw new Error(tokenData.error_description || 'Failed to get access token');
    }

    console.log('Got LinkedIn access token, fetching user profile...');

    // Get user profile using OpenID Connect userinfo endpoint
    const profileResponse = await fetch('https://api.linkedin.com/v2/userinfo', {
      headers: {
        'Authorization': `Bearer ${tokenData.access_token}`,
      },
    });

    const profileData = await profileResponse.json();

    if (!profileResponse.ok) {
      console.error('LinkedIn profile error:', profileData);
      throw new Error('Failed to get LinkedIn profile');
    }

    console.log('LinkedIn profile data:', JSON.stringify(profileData, null, 2));

    // The 'sub' field contains the member URN ID
    const memberUrn = `urn:li:person:${profileData.sub}`;
    const displayName = profileData.name || profileData.given_name || 'LinkedIn User';

    // Check if account already exists for this workspace
    const { data: existingAccount } = await supabase
      .from('social_accounts')
      .select('id')
      .eq('workspace_id', workspace_id)
      .eq('platform', 'LINKEDIN')
      .eq('metadata->>member_urn', memberUrn)
      .single();

    const credentials = {
      access_token: tokenData.access_token,
      expires_in: tokenData.expires_in,
      refresh_token: tokenData.refresh_token,
      member_urn: memberUrn,
    };

    const metadata = {
      member_urn: memberUrn,
      profile_picture: profileData.picture,
      email: profileData.email,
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
        console.error('Error updating account:', updateError);
        throw new Error('Failed to update LinkedIn account');
      }

      console.log('Updated existing LinkedIn account:', existingAccount.id);
    } else {
      // Create new account
      const { error: insertError } = await supabase
        .from('social_accounts')
        .insert({
          workspace_id,
          platform: 'LINKEDIN',
          auth_type: 'OAUTH',
          display_name: displayName,
          credentials_encrypted: credentials,
          status: 'CONNECTED',
          metadata,
        });

      if (insertError) {
        console.error('Error creating account:', insertError);
        throw new Error('Failed to create LinkedIn account');
      }

      console.log('Created new LinkedIn account for workspace:', workspace_id);
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        display_name: displayName,
        platform: 'LINKEDIN'
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: unknown) {
    console.error('Error in oauth-linkedin-callback:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: message }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
