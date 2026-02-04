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
    // Get the authorization header to validate user
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');

    if (!botToken) {
      console.error('TELEGRAM_BOT_TOKEN not configured');
      return new Response(JSON.stringify({ error: 'Telegram bot not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Create client with user's auth to verify permissions
    const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } }
    });

    // Create service role client for inserting credentials
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // Get the current user
    const { data: { user }, error: userError } = await supabaseUser.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { workspace_id, channel_username, action } = await req.json();

    // Action: verify - just check if bot is admin in channel
    if (action === 'verify') {
      if (!channel_username) {
        return new Response(JSON.stringify({ error: 'اسم القناة مطلوب' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Get bot info first
      const botInfoRes = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
      const botInfo = await botInfoRes.json();
      
      if (!botInfo.ok) {
        return new Response(JSON.stringify({ error: 'Bot token invalid' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Format channel identifier
      let channelId = channel_username.trim();
      if (!channelId.startsWith('@') && !channelId.startsWith('-')) {
        channelId = '@' + channelId;
      }

      // Try to get chat info
      const chatRes = await fetch(`https://api.telegram.org/bot${botToken}/getChat?chat_id=${encodeURIComponent(channelId)}`);
      const chatData = await chatRes.json();

      if (!chatData.ok) {
        return new Response(JSON.stringify({ 
          error: 'لم يتم العثور على القناة. تأكد من اسم القناة وأن البوت مضاف كمشرف.',
          details: chatData.description 
        }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Check if bot is admin
      const adminsRes = await fetch(`https://api.telegram.org/bot${botToken}/getChatAdministrators?chat_id=${encodeURIComponent(channelId)}`);
      const adminsData = await adminsRes.json();

      if (!adminsData.ok) {
        return new Response(JSON.stringify({ 
          error: 'لا يمكن التحقق من المشرفين. تأكد من أن البوت مضاف كمشرف.',
        }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const botIsAdmin = adminsData.result.some((admin: any) => admin.user.id === botInfo.result.id);
      
      if (!botIsAdmin) {
        return new Response(JSON.stringify({ 
          error: `البوت @${botInfo.result.username} غير مضاف كمشرف في هذه القناة`,
          bot_username: botInfo.result.username,
        }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ 
        success: true,
        channel_title: chatData.result.title,
        channel_id: chatData.result.id,
        bot_username: botInfo.result.username,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Action: connect - save the channel
    if (!workspace_id || !channel_username) {
      return new Response(JSON.stringify({ error: 'Missing required fields' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verify user is owner/admin of the workspace
    const { data: memberData, error: memberError } = await supabaseUser
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', workspace_id)
      .eq('user_id', user.id)
      .single();

    if (memberError || !memberData || !['OWNER', 'ADMIN'].includes(memberData.role)) {
      return new Response(JSON.stringify({ error: 'Permission denied' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get bot info
    const botInfoRes = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
    const botInfo = await botInfoRes.json();

    if (!botInfo.ok) {
      return new Response(JSON.stringify({ error: 'Invalid bot token' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Format channel identifier
    let channelId = channel_username.trim();
    if (!channelId.startsWith('@') && !channelId.startsWith('-')) {
      channelId = '@' + channelId;
    }

    // Get chat info to get the numeric ID
    const chatRes = await fetch(`https://api.telegram.org/bot${botToken}/getChat?chat_id=${encodeURIComponent(channelId)}`);
    const chatData = await chatRes.json();

    if (!chatData.ok) {
      return new Response(JSON.stringify({ 
        error: 'لم يتم العثور على القناة. تأكد من اسم القناة وأن البوت مضاف كمشرف.',
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verify bot is admin
    const adminsRes = await fetch(`https://api.telegram.org/bot${botToken}/getChatAdministrators?chat_id=${chatData.result.id}`);
    const adminsData = await adminsRes.json();

    if (!adminsData.ok || !adminsData.result.some((admin: any) => admin.user.id === botInfo.result.id)) {
      return new Response(JSON.stringify({ 
        error: `البوت @${botInfo.result.username} غير مضاف كمشرف في هذه القناة`,
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Use service role to insert the account with credentials
    const { data: account, error: insertError } = await supabaseAdmin
      .from('social_accounts')
      .insert({
        workspace_id,
        platform: 'TELEGRAM',
        display_name: chatData.result.title || channel_username,
        auth_type: 'BOT_TOKEN',
        credentials_encrypted: {
          chat_id: chatData.result.id.toString(),
        },
        metadata: {
          channel_username: channelId,
          channel_title: chatData.result.title,
          bot_username: botInfo.result.username,
          bot_id: botInfo.result.id,
        },
        status: 'CONNECTED',
      })
      .select('id, workspace_id, platform, display_name, auth_type, status, metadata, created_at, updated_at')
      .single();

    if (insertError) {
      console.error('Insert error:', insertError);
      return new Response(JSON.stringify({ error: 'Failed to save account' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Return account data WITHOUT credentials
    return new Response(JSON.stringify({ 
      success: true, 
      account 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const err = error as Error;
    console.error('Error:', err);
    return new Response(JSON.stringify({ error: err.message || 'Unknown error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
