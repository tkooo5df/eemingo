-- Make media bucket public so external platforms (Instagram, Facebook, etc.) can access images
UPDATE storage.buckets SET public = true WHERE id = 'media';