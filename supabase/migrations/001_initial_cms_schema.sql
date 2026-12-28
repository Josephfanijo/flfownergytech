-- ============================================================================
-- FLOWNERGY GLOBAL LIMITED - Phase 1 CMS Schema (Additive, Reviewed SQL)
-- Run this in the Supabase SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 2. Admin Users Table
CREATE TABLE IF NOT EXISTS public.admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super_admin')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_admin_users_updated_at ON public.admin_users;
CREATE TRIGGER trg_admin_users_updated_at
  BEFORE UPDATE ON public.admin_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper function to verify admin status in RLS and RPCs
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users au
    WHERE au.is_active = true
      AND (
        au.user_id = auth.uid()
        OR lower(au.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      )
  );
$$;

-- Seed initial admin email (user_id auto-matches by email once created in Supabase Auth)
INSERT INTO public.admin_users (email, role, is_active)
VALUES ('info@flownergytech.com', 'super_admin', true)
ON CONFLICT (email) DO NOTHING;

-- 3. Services Table
CREATE TABLE IF NOT EXISTS public.services (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  short_title TEXT NOT NULL,
  path TEXT NOT NULL UNIQUE,
  hero_headline TEXT NOT NULL,
  badge TEXT NOT NULL,
  description TEXT NOT NULL,
  cover_image_url TEXT,
  cover_media_id UUID,
  offerings JSONB NOT NULL DEFAULT '[]'::jsonb,
  process JSONB NOT NULL DEFAULT '[]'::jsonb,
  faqs JSONB NOT NULL DEFAULT '[]'::jsonb,
  supporting_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_services_updated_at ON public.services;
CREATE TRIGGER trg_services_updated_at
  BEFORE UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Projects Table
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id TEXT UNIQUE,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN (
    'Electrical Installation',
    'Solar Energy',
    'CCTV & Security Systems',
    'Property Management'
  )),
  category_slug TEXT NOT NULL CHECK (category_slug IN (
    'electrical-installation',
    'solar-energy',
    'cctv-security',
    'property-management'
  )),
  location TEXT NOT NULL DEFAULT 'Nigeria',
  description TEXT NOT NULL,
  specifications JSONB NOT NULL DEFAULT '[]'::jsonb,
  cover_media_id UUID,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_projects_category_status
  ON public.projects (category_slug, status, deleted_at, sort_order);

DROP TRIGGER IF EXISTS trg_projects_updated_at ON public.projects;
CREATE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Media Table
CREATE TABLE IF NOT EXISTS public.media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id TEXT UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('image', 'video')),
  storage_path TEXT NOT NULL UNIQUE,
  public_url TEXT NOT NULL,
  poster_url TEXT,
  title TEXT,
  description TEXT,
  alt_text TEXT,
  filename TEXT,
  width INTEGER,
  height INTEGER,
  size_bytes BIGINT,
  mime_type TEXT,
  category_slug TEXT CHECK (category_slug IS NULL OR category_slug IN (
    'electrical-installation',
    'solar-energy',
    'cctv-security',
    'property-management',
    'general'
  )),
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  service_id TEXT REFERENCES public.services(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_media_category_status
  ON public.media (category_slug, status, sort_order);
CREATE INDEX IF NOT EXISTS idx_media_project
  ON public.media (project_id, sort_order);

DROP TRIGGER IF EXISTS trg_media_updated_at ON public.media;
CREATE TRIGGER trg_media_updated_at
  BEFORE UPDATE ON public.media
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Deferred foreign keys to prevent deleting media used as a cover image
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'projects_cover_media_fkey'
  ) THEN
    ALTER TABLE public.projects
      ADD CONSTRAINT projects_cover_media_fkey
      FOREIGN KEY (cover_media_id) REFERENCES public.media(id) ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'services_cover_media_fkey'
  ) THEN
    ALTER TABLE public.services
      ADD CONSTRAINT services_cover_media_fkey
      FOREIGN KEY (cover_media_id) REFERENCES public.media(id) ON DELETE RESTRICT;
  END IF;
END $$;

-- 6. Homepage Slides Table
CREATE TABLE IF NOT EXISTS public.homepage_slides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id UUID NOT NULL REFERENCES public.media(id) ON DELETE RESTRICT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_homepage_slides_media_unique
  ON public.homepage_slides (media_id);

DROP TRIGGER IF EXISTS trg_homepage_slides_updated_at ON public.homepage_slides;
CREATE TRIGGER trg_homepage_slides_updated_at
  BEFORE UPDATE ON public.homepage_slides
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Featured Projects Table (Homepage Cards)
CREATE TABLE IF NOT EXISTS public.featured_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL UNIQUE REFERENCES public.projects(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_featured_projects_updated_at ON public.featured_projects;
CREATE TRIGGER trg_featured_projects_updated_at
  BEFORE UPDATE ON public.featured_projects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Site Settings Table
CREATE TABLE IF NOT EXISTS public.site_settings (
  key TEXT PRIMARY KEY DEFAULT 'main',
  company_name TEXT NOT NULL DEFAULT 'FLOWNERGY TECH',
  short_name TEXT NOT NULL DEFAULT 'FLOWNERGY',
  domain TEXT NOT NULL DEFAULT 'https://flownergytech.com',
  tagline TEXT,
  company_description TEXT,
  business_email TEXT,
  business_phone TEXT,
  whatsapp_number TEXT,
  address TEXT,
  operating_hours TEXT,
  project_enquiry_info TEXT,
  mission TEXT,
  vision TEXT,
  core_values JSONB NOT NULL DEFAULT '[]'::jsonb,
  sectors JSONB NOT NULL DEFAULT '[]'::jsonb,
  work_process JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_site_settings_updated_at ON public.site_settings;
CREATE TRIGGER trg_site_settings_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. Audit Logs Table
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  admin_email TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.audit_logs (created_at DESC);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homepage_slides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.featured_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- admin_users: Only admins can read; no public read/write
DROP POLICY IF EXISTS "Admins can view admin_users" ON public.admin_users;
CREATE POLICY "Admins can view admin_users"
  ON public.admin_users FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- services: Public reads published; admins manage all
DROP POLICY IF EXISTS "Public can read published services" ON public.services;
CREATE POLICY "Public can read published services"
  ON public.services FOR SELECT
  TO anon, authenticated
  USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "Admins can insert services" ON public.services;
CREATE POLICY "Admins can insert services"
  ON public.services FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update services" ON public.services;
CREATE POLICY "Admins can update services"
  ON public.services FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete services" ON public.services;
CREATE POLICY "Admins can delete services"
  ON public.services FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- projects: Public reads published & not soft-deleted; admins manage all
DROP POLICY IF EXISTS "Public can read published projects" ON public.projects;
CREATE POLICY "Public can read published projects"
  ON public.projects FOR SELECT
  TO anon, authenticated
  USING ((status = 'published' AND deleted_at IS NULL) OR public.is_admin());

DROP POLICY IF EXISTS "Admins can insert projects" ON public.projects;
CREATE POLICY "Admins can insert projects"
  ON public.projects FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update projects" ON public.projects;
CREATE POLICY "Admins can update projects"
  ON public.projects FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete projects" ON public.projects;
CREATE POLICY "Admins can delete projects"
  ON public.projects FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- media: Public reads published; admins manage all
DROP POLICY IF EXISTS "Public can read published media" ON public.media;
CREATE POLICY "Public can read published media"
  ON public.media FOR SELECT
  TO anon, authenticated
  USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "Admins can insert media" ON public.media;
CREATE POLICY "Admins can insert media"
  ON public.media FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update media" ON public.media;
CREATE POLICY "Admins can update media"
  ON public.media FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete media" ON public.media;
CREATE POLICY "Admins can delete media"
  ON public.media FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- homepage_slides: Public reads active slides; admins manage all
DROP POLICY IF EXISTS "Public can read active homepage_slides" ON public.homepage_slides;
CREATE POLICY "Public can read active homepage_slides"
  ON public.homepage_slides FOR SELECT
  TO anon, authenticated
  USING (active = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins can insert homepage_slides" ON public.homepage_slides;
CREATE POLICY "Admins can insert homepage_slides"
  ON public.homepage_slides FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update homepage_slides" ON public.homepage_slides;
CREATE POLICY "Admins can update homepage_slides"
  ON public.homepage_slides FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete homepage_slides" ON public.homepage_slides;
CREATE POLICY "Admins can delete homepage_slides"
  ON public.homepage_slides FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- featured_projects: Public reads; admins manage all
DROP POLICY IF EXISTS "Public can read featured_projects" ON public.featured_projects;
CREATE POLICY "Public can read featured_projects"
  ON public.featured_projects FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can insert featured_projects" ON public.featured_projects;
CREATE POLICY "Admins can insert featured_projects"
  ON public.featured_projects FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update featured_projects" ON public.featured_projects;
CREATE POLICY "Admins can update featured_projects"
  ON public.featured_projects FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete featured_projects" ON public.featured_projects;
CREATE POLICY "Admins can delete featured_projects"
  ON public.featured_projects FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- site_settings: Public reads; admins manage
DROP POLICY IF EXISTS "Public can read site_settings" ON public.site_settings;
CREATE POLICY "Public can read site_settings"
  ON public.site_settings FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can insert site_settings" ON public.site_settings;
CREATE POLICY "Admins can insert site_settings"
  ON public.site_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update site_settings" ON public.site_settings;
CREATE POLICY "Admins can update site_settings"
  ON public.site_settings FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- audit_logs: Only admins can read and insert
DROP POLICY IF EXISTS "Admins can read audit_logs" ON public.audit_logs;
CREATE POLICY "Admins can read audit_logs"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can insert audit_logs" ON public.audit_logs;
CREATE POLICY "Admins can insert audit_logs"
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- ============================================================================
-- STORAGE BUCKET & POLICIES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'site-media',
  'site-media',
  true,
  52428800, -- 50 MB max per file
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public read access for site-media" ON storage.objects;
CREATE POLICY "Public read access for site-media"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'site-media');

DROP POLICY IF EXISTS "Admins can upload to site-media" ON storage.objects;
CREATE POLICY "Admins can upload to site-media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'site-media' AND public.is_admin());

DROP POLICY IF EXISTS "Admins can update site-media" ON storage.objects;
CREATE POLICY "Admins can update site-media"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'site-media' AND public.is_admin())
  WITH CHECK (bucket_id = 'site-media' AND public.is_admin());

DROP POLICY IF EXISTS "Admins can delete from site-media" ON storage.objects;
CREATE POLICY "Admins can delete from site-media"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'site-media' AND public.is_admin());
