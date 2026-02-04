-- =============================================================================
-- Postili - Data Export
-- Generated: 2026-02-02
-- =============================================================================
-- IMPORTANT: Run this AFTER the schema export (supabase-full-export.sql)
-- Note: credentials_encrypted are NOT included for security reasons
-- =============================================================================

-- =============================================================================
-- SECTION 1: PROFILES
-- Note: Users are created via auth.users, profiles are auto-created by trigger
-- =============================================================================

-- Profile data will be auto-created when users sign up via auth
-- If you need to migrate existing profiles, use Supabase Dashboard > Auth > Users

-- =============================================================================
-- SECTION 2: WORKSPACES
-- =============================================================================

INSERT INTO public.workspaces (id, name, created_at) VALUES
('c223d55d-e086-4b33-95fb-2cfc501dbedb', 'lk', '2026-01-16 12:37:37.464291+00'),
('244453dc-2ff4-4ab9-8f5f-a7389b8463c6', 'bbc', '2026-01-16 12:50:25.250464+00'),
('9133f613-b6e2-4e46-978b-dda814166235', 'jsq', '2026-01-16 12:51:27.281333+00'),
('c0c0a544-59dd-4473-b7df-c77a923a6561', 'kjd', '2026-01-16 13:01:06.926018+00'),
('7bfdb347-03b0-45f9-852c-04ac395175d0', 'df', '2026-01-16 13:02:34.729945+00'),
('050f0432-6011-4669-9f8c-863e22505012', 'df', '2026-01-16 13:13:22.296417+00'),
('d29e73c0-4463-4d71-869a-c747f794389a', 'sd', '2026-01-16 13:18:18.523297+00'),
('d50f1f17-bdb7-45b4-a706-53d923d49db5', 'sdf', '2026-01-16 13:23:44.156111+00'),
('ba7f3018-06db-45ec-8b1b-dd79d8879d6c', 'sd', '2026-01-16 13:25:03.719055+00'),
('b9f745e5-a32d-4cd8-bac7-6f54e38486b4', 'sd', '2026-01-16 13:26:29.041662+00'),
('6d8f6f8e-7f22-4b9d-a2d9-8c0bbbc12cd0', 'bc', '2026-01-16 13:27:40.335054+00'),
('a98d4f1b-66d0-4b56-bb5f-9855fc51daed', 'nd', '2026-01-16 13:32:19.199105+00'),
('177164b0-d811-45d8-9a7e-561c47ac86bc', 'df', '2026-01-16 13:41:30.955606+00'),
('188baa12-f998-4b82-8d00-13d377fdb079', 'bbc', '2026-01-16 14:43:59.157708+00'),
('eedbb483-fe1d-4fa7-81ba-f37d589ed2f1', 'dsv', '2026-01-19 12:00:58.247656+00'),
('b830eb50-35bf-41cb-ac73-f161734a5115', 'lk', '2026-01-19 12:58:32.82738+00'),
('3996e559-14c7-4a5c-b5da-b8da3d7a01fb', 'Bnm', '2026-01-19 19:27:37.658986+00'),
('1fc53de2-acf9-4250-bcbc-b28e5394966d', 'DF', '2026-01-20 22:05:31.193078+00'),
('014cdebe-0168-4633-a63b-13bef76dbc0f', 'SVC', '2026-01-20 22:21:39.258184+00'),
('8b904781-83aa-4c5c-b9b8-1adf7f2831e4', 'سي', '2026-01-20 23:09:54.304273+00'),
('55621e3d-4cad-4b37-b6f0-d639bbaa6cf2', 'Hs', '2026-01-24 20:20:31.548634+00'),
('d3d19b6f-4a01-4fe0-8db1-71f4afcc0261', 'SD', '2026-01-20 23:17:44.032204+00'),
('52ebf3f6-1ecb-4902-83f9-9908f181500b', 'Hs', '2026-01-24 20:21:32.099868+00'),
('3dfaab63-d10a-4dff-af0c-db86eb98b92f', 'bcoo', '2026-01-26 08:44:39.495239+00'),
('0da965aa-f545-4780-befb-8320ad251920', 'tiktok', '2026-01-27 09:51:51.034952+00'),
('95b1dc1f-2c99-4445-8f93-f5fd80d0ebc2', 'test', '2026-01-27 09:58:48.731266+00'),
('9f3ea3c0-5f6e-4d7f-9a3a-bb966fb51cdc', 'Test Workspace', '2026-01-27 09:59:05.291689+00'),
('47a1cffd-a19d-4d11-bf7a-e7b57cdba102', 's', '2026-01-27 10:01:56.029686+00'),
('f6d9f41b-f1f5-4739-9e8c-b77158710a79', 'svc', '2026-01-28 14:38:10.141214+00'),
('69df2bd1-a880-4d22-be07-ca92d931d7d8', 'dfv', '2026-01-29 10:27:34.678659+00'),
('b420d1ee-d44a-4dbf-a820-0cbd870ff4e3', 'hh', '2026-01-29 11:35:13.282366+00'),
('2f87152f-4851-4f6b-9d50-704c33fb43cf', 'mm', '2026-01-29 11:36:38.870361+00'),
('631bbd3c-a3f2-45b1-a265-d8cdddf681df', 'tets', '2026-01-29 11:45:03.774122+00'),
('c3cea2a1-0d21-409f-aced-0dc9a4f9c887', 'test', '2026-01-29 11:52:04.015152+00'),
('faed3d7c-250e-453b-89c0-df3dd46c6f8f', 'Hhh', '2026-01-29 19:48:48.946926+00'),
('95a117a4-df34-4d2e-89c9-0666aacc5ea2', 'test', '2026-01-30 15:04:36.131362+00'),
('b6a31bd9-ec3d-476b-a688-68d926d0ea28', 'test', '2026-01-30 19:25:09.671707+00'),
('eb1eec36-cc63-4de6-b9a1-73beeccd7b75', 't', '2026-01-30 20:22:23.393814+00'),
('e6683083-c181-46bb-a200-f19e25d4c34c', 'tes', '2026-02-02 14:00:58.852964+00')
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- SECTION 3: SOCIAL ACCOUNTS (Without credentials)
-- =============================================================================
-- IMPORTANT: You will need to re-connect each social account after import
-- because credentials are encrypted and cannot be exported

INSERT INTO public.social_accounts (id, workspace_id, platform, display_name, auth_type, status, metadata, created_at) VALUES
('f7596547-61b8-43c3-8fd8-9a6fc1fd4df8', '188baa12-f998-4b82-8d00-13d377fdb079', 'INSTAGRAM', 'eminedigital', 'OAUTH', 'EXPIRED', '{"ig_user_id":"17841473879970199","username":"eminedigital"}', '2026-01-16 15:17:02.73978+00'),
('af52f1c1-4c51-4f1f-a523-863f72606558', '188baa12-f998-4b82-8d00-13d377fdb079', 'FACEBOOK', 'Eminedigital-للمنتجات الرقمية', 'OAUTH', 'EXPIRED', '{"page_id":"814764491728383"}', '2026-01-16 18:24:21.225396+00'),
('4954f51e-d668-4cad-b143-d043f2321bba', '188baa12-f998-4b82-8d00-13d377fdb079', 'LINKEDIN', 'Tikota Tikoo', 'OAUTH', 'EXPIRED', '{"member_urn":"urn:li:person:qPulco_Ui0"}', '2026-01-16 19:11:23.405285+00'),
('1aca13c7-ad06-44ec-b982-0903eabffb1a', '188baa12-f998-4b82-8d00-13d377fdb079', 'TELEGRAM', 'testtiew', 'BOT_TOKEN', 'EXPIRED', '{"channel_username":"@tesstilo"}', '2026-01-16 20:38:34.198187+00'),
('57d8373c-c743-4399-bba9-e236fa9501c9', '188baa12-f998-4b82-8d00-13d377fdb079', 'TWITTER', '@TikotaT8814', 'OAUTH', 'EXPIRED', '{"username":"TikotaT8814"}', '2026-01-19 11:19:15.056614+00'),
('a88b9bfd-995e-494a-8036-b74a08960177', 'd3d19b6f-4a01-4fe0-8db1-71f4afcc0261', 'FACEBOOK', 'Eminedigital-للمنتجات الرقمية', 'OAUTH', 'EXPIRED', '{"page_id":"814764491728383"}', '2026-01-20 23:18:08.549927+00'),
('969b1534-9418-45ad-917b-c0ad697332fd', 'd3d19b6f-4a01-4fe0-8db1-71f4afcc0261', 'INSTAGRAM', 'eminedigital', 'OAUTH', 'EXPIRED', '{"ig_user_id":"17841473879970199"}', '2026-01-20 23:18:23.956973+00'),
('308b87ca-3093-4d3b-81ba-5964af9b6794', 'd3d19b6f-4a01-4fe0-8db1-71f4afcc0261', 'LINKEDIN', 'Tikota Tikoo', 'OAUTH', 'EXPIRED', '{}', '2026-01-20 23:26:51.125964+00'),
('24fce7bf-7c90-494c-8d8e-9146dd96f9f2', 'd3d19b6f-4a01-4fe0-8db1-71f4afcc0261', 'TELEGRAM', 'testtiew', 'BOT_TOKEN', 'EXPIRED', '{"channel_username":"@tesstilo"}', '2026-01-20 23:30:05.121881+00'),
('6ce11070-5e7d-4a6f-9d5a-b9d5ebb5f919', 'd3d19b6f-4a01-4fe0-8db1-71f4afcc0261', 'TWITTER', '@TikotaT8814', 'OAUTH', 'EXPIRED', '{}', '2026-01-21 13:44:15.310411+00')
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- SECTION 4: WORKSPACE MEMBERS
-- =============================================================================
-- Note: user_id must match existing users in auth.users
-- You'll need to update these after creating users locally

-- Query to export: SELECT * FROM workspace_members;
-- INSERT statements will be added here after user migration

-- =============================================================================
-- SECTION 5: POSTS
-- =============================================================================
-- Note: created_by must match existing users in auth.users

-- Sample published posts (update created_by after user migration):
-- INSERT INTO public.posts (id, workspace_id, created_by, title, status, scheduled_at, created_at) VALUES
-- ('f2b655c5-7f1a-4a5f-b056-54be14e94e84', '188baa12-f998-4b82-8d00-13d377fdb079', 'YOUR_USER_ID', 'vcv', 'PUBLISHED', '2026-01-16 18:24:41.962+00', '2026-01-16 18:24:42.68065+00');

-- =============================================================================
-- SECTION 6: POST TARGETS, POST MEDIA, MEDIA ASSETS
-- =============================================================================
-- These depend on posts and social_accounts being imported first
-- Run queries to export after main data is imported

-- =============================================================================
-- NOTES
-- =============================================================================
-- 
-- 1. USERS: Must be created via Supabase Auth Dashboard or API
--    - Go to Authentication > Users > Add User
--    - Or use supabase.auth.admin.createUser()
--
-- 2. CREDENTIALS: Social account credentials are encrypted
--    - You must re-authenticate each social account after import
--    - Update OAuth redirect URIs to your new domain
--
-- 3. STORAGE: Media files must be manually downloaded and re-uploaded
--    - Download from: https://mtcqdmmdmtjcllbuxuhd.supabase.co/storage/v1/object/public/media/
--    - Upload to your local storage bucket
--
-- 4. SECRETS: All edge function secrets must be re-configured
--    - See docs/secrets-template.env for the list
--
-- =============================================================================
