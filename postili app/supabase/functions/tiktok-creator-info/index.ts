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
    const { account_id } = await req.json();

    if (!account_id) {
      return new Response(
        JSON.stringify({ error: 'Missing account_id' }),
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
    const serviceClient = createClient(
      supabaseUrl,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Fetch the TikTok account credentials
    const { data: account, error: accountError } = await serviceClient
      .from('social_accounts')
      .select('credentials_encrypted, metadata, workspace_id')
      .eq('id', account_id)
      .eq('platform', 'TIKTOK')
      .single();

    if (accountError || !account) {
      console.error('[TikTok Creator Info] Account not found:', accountError);
      return new Response(
        JSON.stringify({ error: 'TikTok account not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const credentials = account.credentials_encrypted as {
      access_token: string;
      refresh_token: string;
      expires_at: number;
    };

    if (!credentials?.access_token) {
      return new Response(
        JSON.stringify({ error: 'No access token found' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check if token is expired and refresh if needed
    let accessToken = credentials.access_token;
    if (credentials.expires_at && Date.now() > credentials.expires_at) {
      console.log('[TikTok Creator Info] Token expired, attempting refresh...');
      
      const clientKey = Deno.env.get('TIKTOK_CLIENT_KEY');
      const clientSecret = Deno.env.get('TIKTOK_CLIENT_SECRET');
      
      if (!clientKey || !clientSecret) {
        return new Response(
          JSON.stringify({ error: 'TikTok credentials not configured' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const refreshResponse = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_key: clientKey,
          client_secret: clientSecret,
          grant_type: 'refresh_token',
          refresh_token: credentials.refresh_token,
        }).toString(),
      });

      const refreshData = await refreshResponse.json();
      
      if (refreshData.access_token) {
        accessToken = refreshData.access_token;
        
        // Update stored credentials
        await serviceClient
          .from('social_accounts')
          .update({
            credentials_encrypted: {
              ...credentials,
              access_token: refreshData.access_token,
              refresh_token: refreshData.refresh_token || credentials.refresh_token,
              expires_at: Date.now() + (refreshData.expires_in * 1000),
            },
            updated_at: new Date().toISOString(),
          })
          .eq('id', account_id);
          
        console.log('[TikTok Creator Info] Token refreshed successfully');
      } else {
        console.error('[TikTok Creator Info] Token refresh failed:', refreshData);
        return new Response(
          JSON.stringify({ error: 'Token expired and refresh failed' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // Query TikTok Creator Info API
    console.log('[TikTok Creator Info] Fetching creator info...');
    
    const creatorInfoResponse = await fetch(
      'https://open.tiktokapis.com/v2/post/publish/creator_info/query/',
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
      }
    );

    const creatorData = await creatorInfoResponse.json();
    
    console.log('[TikTok Creator Info] Response:', JSON.stringify(creatorData));

    if (creatorData.error?.code && creatorData.error.code !== 'ok') {
      console.error('[TikTok Creator Info] API error:', creatorData.error);
      return new Response(
        JSON.stringify({ 
          error: creatorData.error.message || 'Failed to fetch creator info',
          code: creatorData.error.code,
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ data: creatorData.data }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: unknown) {
    console.error('[TikTok Creator Info] Error:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
