-- Enable pg_net extension for HTTP requests
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Delete the old broken cron job
SELECT cron.unschedule('publish-worker-job');

-- Create new cron job with direct URL (pg_net now available)
SELECT cron.schedule(
  'publish-worker-job',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://mtcqdmmdmtjcllbuxuhd.supabase.co/functions/v1/publish-worker',
    headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im10Y3FkbW1kbXRqY2xsYnV4dWhkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg1NTg3NjUsImV4cCI6MjA4NDEzNDc2NX0.Q1lPWg2XHLtMAys-LbZaCeTBHkQgEbx1TGH_RZu8NZU"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);