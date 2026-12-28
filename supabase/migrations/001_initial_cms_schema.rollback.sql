-- ============================================================================
-- FLOWNERGY GLOBAL LIMITED - Phase 1 Rollback SQL
-- Reverses 001_initial_cms_schema.sql cleanly.
-- ============================================================================

-- Storage policies
DROP POLICY IF EXISTS "Admins can delete from site-media" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update site-media" ON storage.objects;
DROP POLICY IF EXISTS "Admins can upload to site-media" ON storage.objects;
DROP POLICY IF EXISTS "Public read access for site-media" ON storage.objects;

-- Drop tables in dependency order
DROP TABLE IF EXISTS public.audit_logs;
DROP TABLE IF EXISTS public.site_settings;
DROP TABLE IF EXISTS public.featured_projects;
DROP TABLE IF EXISTS public.homepage_slides;

ALTER TABLE IF EXISTS public.services DROP CONSTRAINT IF EXISTS services_cover_media_fkey;
ALTER TABLE IF EXISTS public.projects DROP CONSTRAINT IF EXISTS projects_cover_media_fkey;

DROP TABLE IF EXISTS public.media;
DROP TABLE IF EXISTS public.projects;
DROP TABLE IF EXISTS public.services;
DROP FUNCTION IF EXISTS public.is_admin();
DROP TABLE IF EXISTS public.admin_users;
DROP FUNCTION IF EXISTS public.set_updated_at();

-- Note: If you also want to remove the bucket (only works when bucket is empty):
-- DELETE FROM storage.buckets WHERE id = 'site-media';
