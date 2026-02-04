import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Extract file ID from various Google Drive URL formats
function extractGoogleDriveFileId(url: string): string | null {
  // Format 1: https://drive.google.com/file/d/FILE_ID/view
  const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch) return fileMatch[1];
  
  // Format 2: https://drive.google.com/open?id=FILE_ID
  // Format 3: https://drive.google.com/uc?id=FILE_ID
  const idMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch) return idMatch[1];
  
  return null;
}

// Detect media type from content-type header or filename
function detectMediaType(contentType: string | null, contentDisposition: string | null): 'IMAGE' | 'VIDEO' | null {
  if (contentType) {
    if (contentType.startsWith('image/')) return 'IMAGE';
    if (contentType.startsWith('video/')) return 'VIDEO';
  }
  
  // Try to detect from filename in content-disposition
  if (contentDisposition) {
    const filename = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/)?.[1]?.replace(/['"]/g, '') || '';
    const lower = filename.toLowerCase();
    
    const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'];
    const videoExtensions = ['.mp4', '.mov', '.avi', '.webm', '.mkv', '.m4v', '.3gp'];
    
    for (const ext of imageExtensions) {
      if (lower.endsWith(ext)) return 'IMAGE';
    }
    for (const ext of videoExtensions) {
      if (lower.endsWith(ext)) return 'VIDEO';
    }
  }
  
  return null;
}

// Generate unique filename
function generateFileName(contentType: string | null, mediaType: 'IMAGE' | 'VIDEO'): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  
  let extension = mediaType === 'VIDEO' ? 'mp4' : 'jpg';
  
  if (contentType) {
    const mimeExtensions: Record<string, string> = {
      'video/mp4': 'mp4',
      'video/quicktime': 'mov',
      'video/x-msvideo': 'avi',
      'video/webm': 'webm',
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/gif': 'gif',
      'image/webp': 'webp',
    };
    extension = mimeExtensions[contentType] || extension;
  }
  
  return `${timestamp}-${random}.${extension}`;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const { gdrive_url, workspace_id } = await req.json();

    if (!gdrive_url || !workspace_id) {
      return new Response(
        JSON.stringify({ error: 'gdrive_url and workspace_id are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`[GDrive Proxy] Processing URL: ${gdrive_url}`);

    // Extract file ID
    const fileId = extractGoogleDriveFileId(gdrive_url);
    if (!fileId) {
      return new Response(
        JSON.stringify({ error: 'Invalid Google Drive URL format' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`[GDrive Proxy] Extracted file ID: ${fileId}`);

    // Use the direct download URL with confirm parameter to bypass virus scan warning
    const downloadUrl = `https://drive.google.com/uc?export=download&id=${fileId}&confirm=t`;
    
    // Fetch the file from Google Drive
    console.log(`[GDrive Proxy] Fetching from: ${downloadUrl}`);
    
    const response = await fetch(downloadUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      redirect: 'follow',
    });

    if (!response.ok) {
      console.error(`[GDrive Proxy] Download failed: ${response.status} ${response.statusText}`);
      return new Response(
        JSON.stringify({ error: `Failed to download from Google Drive: ${response.status}` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const contentType = response.headers.get('content-type');
    const contentDisposition = response.headers.get('content-disposition');
    const contentLength = response.headers.get('content-length');

    console.log(`[GDrive Proxy] Content-Type: ${contentType}, Size: ${contentLength}`);

    // Check if we got an HTML page instead of the file (happens with large files or restricted access)
    if (contentType?.includes('text/html')) {
      console.error('[GDrive Proxy] Received HTML instead of file - file may be restricted or too large');
      return new Response(
        JSON.stringify({ 
          error: 'Could not download file. Please ensure the file is shared publicly with "Anyone with the link" and try again. For very large files, consider using a direct URL instead.' 
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Detect media type
    let mediaType = detectMediaType(contentType, contentDisposition);
    
    // Default to VIDEO for unknown types from Google Drive (common use case)
    if (!mediaType) {
      console.log('[GDrive Proxy] Could not detect media type, defaulting to VIDEO');
      mediaType = 'VIDEO';
    }

    // Download the file content
    const fileBuffer = await response.arrayBuffer();
    const fileSize = fileBuffer.byteLength;

    console.log(`[GDrive Proxy] Downloaded ${fileSize} bytes, type: ${mediaType}`);

    // Generate storage path
    const fileName = generateFileName(contentType, mediaType);
    const storagePath = `${workspace_id}/${fileName}`;

    // Upload to Fly media server
    const flyBase = Deno.env.get('FLY_MEDIA_BASE_URL') || '';
    if (!flyBase) {
      return new Response(
        JSON.stringify({ error: 'FLY_MEDIA_BASE_URL is not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const uploadRes = await fetch(`${flyBase}/upload?path=${encodeURIComponent(storagePath)}&contentType=${encodeURIComponent(contentType || (mediaType === 'VIDEO' ? 'video/mp4' : 'image/jpeg'))}`, {
      method: 'POST',
      headers: { 'Content-Type': contentType || (mediaType === 'VIDEO' ? 'video/mp4' : 'image/jpeg') },
      body: fileBuffer,
    });
    if (!uploadRes.ok) {
      const details = await uploadRes.text();
      return new Response(
        JSON.stringify({ error: `Failed to upload to Fly media: ${details}` }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const publicUrl = `${flyBase}/media/${storagePath}`;

    // Create media asset record
    const { data: mediaAsset, error: assetError } = await supabase
      .from('media_assets')
      .insert({
        workspace_id: workspace_id,
        storage_path: storagePath,
        public_url: publicUrl,
        type: mediaType,
        storage_provider: 'FLY',
        meta: {
          source: 'google_drive',
          original_url: gdrive_url,
          file_id: fileId,
          size: fileSize,
        },
      })
      .select()
      .single();

    if (assetError) {
      console.error('[GDrive Proxy] Failed to create media asset:', assetError);
      return new Response(
        JSON.stringify({ error: `Failed to create media record: ${assetError.message}` }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`[GDrive Proxy] Created media asset: ${mediaAsset.id}`);

    return new Response(
      JSON.stringify({
        success: true,
        media: {
          id: mediaAsset.id,
          url: publicUrl,
          path: storagePath,
          type: mediaType,
          size: fileSize,
        },
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: unknown) {
    const err = error as Error;
    console.error('[GDrive Proxy] Error:', err);
    return new Response(
      JSON.stringify({ error: err.message || 'An unexpected error occurred' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
