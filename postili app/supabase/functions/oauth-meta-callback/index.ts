import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface PageData {
  id: string;
  name: string;
  access_token: string;
  instagram_business_account?: { id: string };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const META_APP_ID = Deno.env.get('META_APP_ID')!;
  const META_APP_SECRET = Deno.env.get('META_APP_SECRET')!;

  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const { code, state, redirect_uri } = await req.json();

    if (!code || !state) {
      throw new Error('Missing code or state parameter');
    }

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
      console.error('[Meta OAuth Callback] Invalid or expired state:', stateError);
      throw new Error('Invalid or expired OAuth state. Please try again.');
    }

    const { workspace_id, platform, user_id } = stateRecord;
    const stateData = stateRecord.data as { redirect_uri: string; timestamp: number };

    // Verify redirect_uri matches (optional additional security)
    if (stateData.redirect_uri && stateData.redirect_uri !== redirect_uri) {
      console.error('[Meta OAuth Callback] Redirect URI mismatch');
      throw new Error('Invalid OAuth callback');
    }

    // Delete state immediately to prevent reuse (one-time use)
    await supabase.from('oauth_states').delete().eq('state', state);

    console.log(`[Meta OAuth] Processing callback for ${platform}, workspace: ${workspace_id}`);

    // Exchange code for access token
    const tokenUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
    tokenUrl.searchParams.set('client_id', META_APP_ID);
    tokenUrl.searchParams.set('client_secret', META_APP_SECRET);
    tokenUrl.searchParams.set('redirect_uri', redirect_uri);
    tokenUrl.searchParams.set('code', code);

    const tokenResponse = await fetch(tokenUrl.toString());
    const tokenData = await tokenResponse.json();

    if (tokenData.error) {
      throw new Error(tokenData.error.message || 'Failed to exchange code for token');
    }

    const shortLivedToken = tokenData.access_token;
    console.log('[Meta OAuth] Got short-lived token');

    // Exchange for long-lived token
    const longLivedUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
    longLivedUrl.searchParams.set('grant_type', 'fb_exchange_token');
    longLivedUrl.searchParams.set('client_id', META_APP_ID);
    longLivedUrl.searchParams.set('client_secret', META_APP_SECRET);
    longLivedUrl.searchParams.set('fb_exchange_token', shortLivedToken);

    const longLivedResponse = await fetch(longLivedUrl.toString());
    const longLivedData = await longLivedResponse.json();

    if (longLivedData.error) {
      throw new Error(longLivedData.error.message || 'Failed to get long-lived token');
    }

    const longLivedToken = longLivedData.access_token;
    const expiresIn = longLivedData.expires_in || 5184000; // Default 60 days
    console.log('[Meta OAuth] Got long-lived token');

    // Get user's pages
    const pagesResponse = await fetch(
      `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token,instagram_business_account&access_token=${longLivedToken}`
    );
    const pagesData = await pagesResponse.json();

    if (pagesData.error) {
      throw new Error(pagesData.error.message || 'Failed to get pages');
    }

    const pages: PageData[] = pagesData.data || [];
    console.log(`[Meta OAuth] Found ${pages.length} pages`);

    if (pages.length === 0) {
      throw new Error('No Facebook Pages found. Please make sure you have admin access to at least one Page.');
    }

    // Store accounts for each page
    const accounts = [];

    for (const page of pages) {
      if (platform === 'FACEBOOK') {
        // Store Facebook Page
        const { data: account, error } = await supabase
          .from('social_accounts')
          .insert({
            workspace_id,
            platform: 'FACEBOOK',
            display_name: page.name,
            auth_type: 'OAUTH',
            credentials_encrypted: {
              access_token: page.access_token,
              page_id: page.id,
              user_token: longLivedToken,
              expires_at: new Date(Date.now() + expiresIn * 1000).toISOString()
            },
            metadata: {
              page_id: page.id,
              page_name: page.name,
              has_instagram: !!page.instagram_business_account
            },
            status: 'CONNECTED'
          })
          .select('id, workspace_id, platform, display_name, status, metadata, created_at, updated_at')
          .single();

        if (error) {
          console.error('[Meta OAuth] Error saving Facebook account:', error);
        } else {
          accounts.push(account);
        }
      } else if (platform === 'INSTAGRAM' && page.instagram_business_account) {
        // Get Instagram account details
        const igResponse = await fetch(
          `https://graph.facebook.com/v21.0/${page.instagram_business_account.id}?fields=id,username,name,profile_picture_url&access_token=${page.access_token}`
        );
        const igData = await igResponse.json();

        if (!igData.error) {
          const { data: account, error } = await supabase
            .from('social_accounts')
            .insert({
              workspace_id,
              platform: 'INSTAGRAM',
              display_name: igData.username || igData.name || page.name,
              auth_type: 'OAUTH',
              credentials_encrypted: {
                access_token: page.access_token,
                ig_user_id: page.instagram_business_account.id,
                page_id: page.id,
                user_token: longLivedToken,
                expires_at: new Date(Date.now() + expiresIn * 1000).toISOString()
              },
              metadata: {
                ig_user_id: page.instagram_business_account.id,
                username: igData.username,
                profile_picture_url: igData.profile_picture_url,
                linked_page_id: page.id,
                linked_page_name: page.name
              },
              status: 'CONNECTED'
            })
            .select('id, workspace_id, platform, display_name, status, metadata, created_at, updated_at')
            .single();

          if (error) {
            console.error('[Meta OAuth] Error saving Instagram account:', error);
          } else {
            accounts.push(account);
          }
        }
      }
    }

    if (accounts.length === 0) {
      if (platform === 'INSTAGRAM') {
        throw new Error('No Instagram Business accounts found. Make sure your Facebook Page is linked to an Instagram Professional account.');
      }
      throw new Error('Failed to connect any accounts');
    }

    return new Response(JSON.stringify({ 
      success: true, 
      accounts,
      message: `Connected ${accounts.length} ${platform.toLowerCase()} account(s)`
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Meta OAuth Callback] Error:', err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
