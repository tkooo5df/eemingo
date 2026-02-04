# تشغيل Postili محلياً مع Supabase

## المتطلبات

1. [Docker Desktop](https://www.docker.com/products/docker-desktop)
2. [Supabase CLI](https://supabase.com/docs/guides/cli)
3. [Node.js 18+](https://nodejs.org/)
4. [Bun](https://bun.sh/) (اختياري لكن موصى به)

## خطوات الإعداد

### 1. تثبيت Supabase CLI

```bash
# macOS
brew install supabase/tap/supabase

# Windows (PowerShell)
scoop bucket add supabase https://github.com/supabase/scoop-bucket.git
scoop install supabase

# npm
npm install -g supabase
```

### 2. إعداد المشروع

```bash
# انسخ المشروع
git clone <your-repo>
cd postili

# ابدأ Supabase محلياً
supabase start
```

سيظهر لك output مثل:
```
API URL: http://localhost:54321
GraphQL URL: http://localhost:54321/graphql/v1
DB URL: postgresql://postgres:postgres@localhost:54322/postgres
Studio URL: http://localhost:54323
Anon key: eyJ...
Service role key: eyJ...
```

### 3. تطبيق مخطط قاعدة البيانات

```bash
# انتقل إلى Supabase Studio
open http://localhost:54323

# أو استخدم SQL Editor مباشرة
supabase db reset
```

ثم انسخ محتوى `docs/supabase-full-export.sql` وشغّله في SQL Editor.

### 4. إعداد Auth Triggers

في SQL Editor، شغّل:

```sql
-- Create trigger for new users
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TRIGGER on_auth_user_test_account
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_test_account();
```

### 5. إعداد Secrets

```bash
# انسخ ملف القوالب
cp docs/secrets-template.env supabase/.env

# أضف القيم الحقيقية
nano supabase/.env
```

### 6. تشغيل Edge Functions

```bash
# تشغيل جميع الدوال
supabase functions serve
```

### 7. إعداد Frontend

```bash
# أنشئ ملف .env.local
cat > .env.local << EOF
VITE_SUPABASE_URL=http://localhost:54321
VITE_SUPABASE_PUBLISHABLE_KEY=your_local_anon_key
VITE_SUPABASE_PROJECT_ID=local
EOF

# تثبيت التبعيات وتشغيل
bun install
bun dev
```

## تصدير البيانات من Lovable Cloud

للحصول على البيانات الفعلية:

### 1. تصدير الجداول

```sql
-- في Lovable Cloud SQL Editor، شغّل هذه الاستعلامات وانسخ النتائج:

-- Profiles
SELECT * FROM profiles;

-- Workspaces
SELECT * FROM workspaces;

-- Workspace Members
SELECT * FROM workspace_members;

-- Social Accounts (بدون credentials)
SELECT id, workspace_id, platform, display_name, auth_type, status, metadata, created_at, updated_at 
FROM social_accounts;

-- Posts
SELECT * FROM posts;

-- Post Targets
SELECT * FROM post_targets;

-- Post Media
SELECT * FROM post_media;

-- Media Assets
SELECT * FROM media_assets;
```

### 2. استيراد البيانات

استخدم `INSERT` statements أو أداة مثل DBeaver لاستيراد البيانات.

## Cron Jobs

لتشغيل publish-worker محلياً:

```bash
# تثبيت watch
npm install -g watch

# تشغيل كل دقيقة
while true; do
  curl -X POST http://localhost:54321/functions/v1/publish-worker \
    -H "Authorization: Bearer YOUR_SERVICE_ROLE_KEY"
  sleep 60
done
```

## ملاحظات مهمة

1. **Credentials المشفرة**: لن تتمكن من تصدير credentials المشفرة. ستحتاج لإعادة ربط الحسابات.

2. **Storage Files**: ستحتاج لتحميل الملفات يدوياً من Storage bucket.

3. **OAuth Redirects**: عدّل redirect URIs في كل منصة لتشير إلى localhost.

4. **Production Domain**: للإنتاج، استخدم Supabase hosted أو self-hosted على VPS.

## الدعم

للمساعدة: support@postili.app
