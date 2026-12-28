-- ============================================================================
-- FLOWNERGY GLOBAL LIMITED - Phase 1B Rollback SQL
-- Revokes explicit role grants from 002_grant_table_privileges.sql.
-- ============================================================================

REVOKE SELECT ON
  public.services,
  public.projects,
  public.media,
  public.homepage_slides,
  public.featured_projects,
  public.site_settings
FROM anon;

REVOKE SELECT ON public.admin_users FROM authenticated;

REVOKE SELECT, INSERT, UPDATE, DELETE ON
  public.services,
  public.projects,
  public.media,
  public.homepage_slides,
  public.featured_projects,
  public.site_settings,
  public.audit_logs
FROM authenticated;
