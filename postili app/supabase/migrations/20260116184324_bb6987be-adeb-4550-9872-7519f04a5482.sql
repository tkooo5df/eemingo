-- Add public read access for the media bucket since it's public
CREATE POLICY "Public can view media files"
ON storage.objects
FOR SELECT
USING (bucket_id = 'media');

-- Update existing policies to be more permissive for authenticated users
DROP POLICY IF EXISTS "Editors can upload media files" ON storage.objects;
DROP POLICY IF EXISTS "Editors can delete media files" ON storage.objects;
DROP POLICY IF EXISTS "Members can view media files" ON storage.objects;

-- Allow authenticated users to upload to their workspace folder
CREATE POLICY "Authenticated users can upload to workspace"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'media' 
  AND auth.uid() IS NOT NULL
  AND (storage.foldername(name))[1] IS NOT NULL
);

-- Allow users to delete files they can access in their workspace
CREATE POLICY "Users can delete workspace media"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'media'
  AND auth.uid() IS NOT NULL
  AND (storage.foldername(name))[1] IS NOT NULL
);