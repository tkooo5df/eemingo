# ملفات التصدير الكامل لـ Postili

هذا المجلد يحتوي على كل ما تحتاجه لتشغيل Postili على Supabase محلي أو على سيرفر خاص.

## الملفات

| الملف | الوصف |
|-------|--------|
| `supabase-full-export.sql` | مخطط قاعدة البيانات الكامل (الجداول، RLS، Functions، Triggers) |
| `supabase-data-export.sql` | بيانات الإنتاج (Workspaces, Social Accounts) |
| `secrets-template.env` | قالب المتغيرات البيئية المطلوبة |
| `LOCAL_SETUP.md` | دليل الإعداد خطوة بخطوة |

## خطوات سريعة

```bash
# 1. تثبيت Supabase CLI
npm install -g supabase

# 2. بدء Supabase محلياً
supabase start

# 3. تطبيق المخطط
# انسخ محتوى supabase-full-export.sql إلى SQL Editor

# 4. إعداد Secrets
cp secrets-template.env supabase/.env

# 5. تشغيل Edge Functions
supabase functions serve

# 6. تشغيل Frontend
bun dev
```

## ملاحظات مهمة

### ما يتم تصديره:
✅ مخطط قاعدة البيانات بالكامل
✅ Row Level Security policies
✅ Database functions & triggers
✅ Edge Functions (في مجلد supabase/functions)
✅ Storage bucket configuration
✅ بيانات Workspaces و Social Accounts (بدون credentials)

### ما يحتاج إعادة إعداد:
⚠️ **المستخدمين**: يجب إنشاؤهم عبر Supabase Auth
⚠️ **Credentials**: يجب إعادة ربط كل حساب اجتماعي
⚠️ **Secrets**: يجب إدخالها يدوياً
⚠️ **ملفات Storage**: يجب تحميلها ورفعها يدوياً
⚠️ **OAuth Redirects**: يجب تحديثها لكل منصة

## هيكل Edge Functions

```
supabase/functions/
├── cleanup-media/
├── manage-settings/
├── oauth-linkedin-callback/
├── oauth-linkedin-start/
├── oauth-meta-callback/
├── oauth-meta-start/
├── oauth-snapchat-callback/
├── oauth-snapchat-start/
├── oauth-threads-callback/
├── oauth-threads-start/
├── oauth-tiktok-callback/
├── oauth-tiktok-start/
├── oauth-twitter-callback/
├── oauth-twitter-start/
├── oauth-youtube-callback/
├── oauth-youtube-start/
├── prepare-scheduled-media/
├── proxy-gdrive/
├── publish-facebook/
├── publish-instagram/
├── publish-linkedin/
├── publish-snapchat/
├── publish-telegram/
├── publish-threads/
├── publish-tiktok/
├── publish-twitter/
├── publish-worker/
├── publish-youtube/
├── telegram-connect/
└── tiktok-creator-info/
```

## الدعم

للمساعدة: support@postili.app
