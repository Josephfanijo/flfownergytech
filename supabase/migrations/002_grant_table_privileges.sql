-- ============================================================================
-- FLOWNERGY GLOBAL LIMITED - Phase 1B: Explicit Role Grants (Additive SQL)
-- Grants schema/table privileges to anon, authenticated, and service_role.
-- RLS policies still strictly enforce public-read-published & admin-only-write.
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Public (anon) read-only privileges (filtered by RLS)
GRANT SELECT ON
  public.services,
  public.projects,
  public.media,
  public.homepage_slides,
  public.featured_projects,
  public.site_settings
TO anon;

-- Authenticated user privileges (filtered by RLS: public.is_admin() required for writes)
GRANT SELECT ON public.admin_users TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.services,
  public.projects,
  public.media,
  public.homepage_slides,
  public.featured_projects,
  public.site_settings,
  public.audit_logs
TO authenticated;

-- Service role full access (server-side & migration only)
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role, authenticated;

GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;
