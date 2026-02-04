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
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Verify admin authorization
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('Authorization required');
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    
    if (authError || !user) {
      throw new Error('Unauthorized');
    }

    // Check if user is an owner of any workspace (admin check)
    const { data: adminCheck } = await supabase
      .from('workspace_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('role', 'OWNER')
      .limit(1);

    if (!adminCheck || adminCheck.length === 0) {
      throw new Error('Admin access required');
    }

    const { action, key, value, category, description, is_public } = await req.json();

    switch (action) {
      case 'get': {
        const query = supabase.from('app_settings').select('*');
        
        if (key) {
          query.eq('key', key);
        }
        if (category) {
          query.eq('category', category);
        }

        const { data, error } = await query;
        
        if (error) throw error;
        
        return new Response(
          JSON.stringify({ success: true, data }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      case 'set': {
        if (!key || value === undefined) {
          throw new Error('Key and value are required');
        }

        const { data, error } = await supabase
          .from('app_settings')
          .upsert({
            key,
            value,
            category: category || 'general',
            description: description || null,
            is_public: is_public ?? true,
            updated_at: new Date().toISOString(),
          }, { onConflict: 'key' })
          .select()
          .single();

        if (error) throw error;

        console.log(`[Settings] Updated: ${key}`);
        
        return new Response(
          JSON.stringify({ success: true, data }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      case 'delete': {
        if (!key) {
          throw new Error('Key is required');
        }

        const { error } = await supabase
          .from('app_settings')
          .delete()
          .eq('key', key);

        if (error) throw error;

        console.log(`[Settings] Deleted: ${key}`);
        
        return new Response(
          JSON.stringify({ success: true }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      case 'bulk_set': {
        const { settings } = await req.json();
        
        if (!Array.isArray(settings)) {
          throw new Error('Settings array is required');
        }

        const { data, error } = await supabase
          .from('app_settings')
          .upsert(
            settings.map((s: { key: string; value: unknown; category?: string; description?: string; is_public?: boolean }) => ({
              key: s.key,
              value: s.value,
              category: s.category || 'general',
              description: s.description || null,
              is_public: s.is_public ?? true,
              updated_at: new Date().toISOString(),
            })),
            { onConflict: 'key' }
          )
          .select();

        if (error) throw error;

        console.log(`[Settings] Bulk updated ${settings.length} settings`);
        
        return new Response(
          JSON.stringify({ success: true, data }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      default:
        throw new Error(`Unknown action: ${action}`);
    }
  } catch (error: unknown) {
    const err = error as Error;
    console.error('[Settings] Error:', err.message);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
