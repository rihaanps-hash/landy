-- LANDY Phase 1: row-level security (second layer of protection).
--
-- Run this once in the Supabase SQL editor (or `supabase db push`) after the
-- backend has created the tables on first request. It is idempotent.
--
-- How access works:
-- * The backend uses SUPABASE_DB_URL (postgres role, bypasses RLS) and verifies
--   the user's Bearer JWT before every read/write. It checks ownership in code.
-- * The public anon key alone can read NOTHING from these tables.
-- * A signed-in user accessing the tables directly with their own JWT can only
--   see and change rows where owner_id = their Supabase user id (auth.uid()).
-- * Shared report links are resolved only by the backend using a secret link
--   token; they are not exposed through direct table access.
-- * Read-only example parcels use owner_id = '__sample__' and are never visible
--   through direct user table access.

ALTER TABLE public.parcels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soil_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notebook_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restoration_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restoration_entries ENABLE ROW LEVEL SECURITY;

-- Revoke any broad direct table access granted by default to the anon role.
REVOKE ALL ON public.parcels FROM anon;
REVOKE ALL ON public.soil_entries FROM anon;
REVOKE ALL ON public.notebook_entries FROM anon;
REVOKE ALL ON public.photos FROM anon;
REVOKE ALL ON public.reports FROM anon;
REVOKE ALL ON public.restoration_actions FROM anon;
REVOKE ALL ON public.restoration_entries FROM anon;

-- Parcels
DROP POLICY IF EXISTS "landy_owner_select_parcels" ON public.parcels;
CREATE POLICY "landy_owner_select_parcels" ON public.parcels
  FOR SELECT TO authenticated USING (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_insert_parcels" ON public.parcels;
CREATE POLICY "landy_owner_insert_parcels" ON public.parcels
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_update_parcels" ON public.parcels;
CREATE POLICY "landy_owner_update_parcels" ON public.parcels
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid()::text)
  WITH CHECK (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_delete_parcels" ON public.parcels;
CREATE POLICY "landy_owner_delete_parcels" ON public.parcels
  FOR DELETE TO authenticated USING (owner_id = auth.uid()::text);

-- Soil results
DROP POLICY IF EXISTS "landy_owner_select_soil" ON public.soil_entries;
CREATE POLICY "landy_owner_select_soil" ON public.soil_entries
  FOR SELECT TO authenticated USING (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_insert_soil" ON public.soil_entries;
CREATE POLICY "landy_owner_insert_soil" ON public.soil_entries
  FOR INSERT TO authenticated WITH CHECK (
    owner_id = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.parcels p
      WHERE p.id = soil_entries.parcel_id AND p.owner_id = auth.uid()::text
    )
  );
DROP POLICY IF EXISTS "landy_owner_update_soil" ON public.soil_entries;
CREATE POLICY "landy_owner_update_soil" ON public.soil_entries
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid()::text)
  WITH CHECK (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_delete_soil" ON public.soil_entries;
CREATE POLICY "landy_owner_delete_soil" ON public.soil_entries
  FOR DELETE TO authenticated USING (owner_id = auth.uid()::text);

-- Field notebook
DROP POLICY IF EXISTS "landy_owner_select_notebook" ON public.notebook_entries;
CREATE POLICY "landy_owner_select_notebook" ON public.notebook_entries
  FOR SELECT TO authenticated USING (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_insert_notebook" ON public.notebook_entries;
CREATE POLICY "landy_owner_insert_notebook" ON public.notebook_entries
  FOR INSERT TO authenticated WITH CHECK (
    owner_id = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.parcels p
      WHERE p.id = notebook_entries.parcel_id AND p.owner_id = auth.uid()::text
    )
  );
DROP POLICY IF EXISTS "landy_owner_update_notebook" ON public.notebook_entries;
CREATE POLICY "landy_owner_update_notebook" ON public.notebook_entries
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid()::text)
  WITH CHECK (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_delete_notebook" ON public.notebook_entries;
CREATE POLICY "landy_owner_delete_notebook" ON public.notebook_entries
  FOR DELETE TO authenticated USING (owner_id = auth.uid()::text);

-- Photos metadata
DROP POLICY IF EXISTS "landy_owner_select_photos" ON public.photos;
CREATE POLICY "landy_owner_select_photos" ON public.photos
  FOR SELECT TO authenticated USING (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_insert_photos" ON public.photos;
CREATE POLICY "landy_owner_insert_photos" ON public.photos
  FOR INSERT TO authenticated WITH CHECK (
    owner_id = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.parcels p
      WHERE p.id = photos.parcel_id AND p.owner_id = auth.uid()::text
    )
  );
DROP POLICY IF EXISTS "landy_owner_update_photos" ON public.photos;
CREATE POLICY "landy_owner_update_photos" ON public.photos
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid()::text)
  WITH CHECK (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_delete_photos" ON public.photos;
CREATE POLICY "landy_owner_delete_photos" ON public.photos
  FOR DELETE TO authenticated USING (owner_id = auth.uid()::text);

-- Shared report snapshots
DROP POLICY IF EXISTS "landy_owner_select_reports" ON public.reports;
CREATE POLICY "landy_owner_select_reports" ON public.reports
  FOR SELECT TO authenticated USING (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_insert_reports" ON public.reports;
CREATE POLICY "landy_owner_insert_reports" ON public.reports
  FOR INSERT TO authenticated WITH CHECK (
    owner_id = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.parcels p
      WHERE p.id = reports.parcel_id AND p.owner_id = auth.uid()::text
    )
  );
DROP POLICY IF EXISTS "landy_owner_update_reports" ON public.reports;
CREATE POLICY "landy_owner_update_reports" ON public.reports
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid()::text)
  WITH CHECK (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_delete_reports" ON public.reports;
CREATE POLICY "landy_owner_delete_reports" ON public.reports
  FOR DELETE TO authenticated USING (owner_id = auth.uid()::text);

-- Restoration actions
DROP POLICY IF EXISTS "landy_owner_select_restoration_actions" ON public.restoration_actions;
CREATE POLICY "landy_owner_select_restoration_actions" ON public.restoration_actions
  FOR SELECT TO authenticated USING (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_insert_restoration_actions" ON public.restoration_actions;
CREATE POLICY "landy_owner_insert_restoration_actions" ON public.restoration_actions
  FOR INSERT TO authenticated WITH CHECK (
    owner_id = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.parcels p
      WHERE p.id = restoration_actions.parcel_id AND p.owner_id = auth.uid()::text
    )
  );
DROP POLICY IF EXISTS "landy_owner_update_restoration_actions" ON public.restoration_actions;
CREATE POLICY "landy_owner_update_restoration_actions" ON public.restoration_actions
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid()::text)
  WITH CHECK (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_delete_restoration_actions" ON public.restoration_actions;
CREATE POLICY "landy_owner_delete_restoration_actions" ON public.restoration_actions
  FOR DELETE TO authenticated USING (owner_id = auth.uid()::text);

-- Restoration entries
DROP POLICY IF EXISTS "landy_owner_select_restoration_entries" ON public.restoration_entries;
CREATE POLICY "landy_owner_select_restoration_entries" ON public.restoration_entries
  FOR SELECT TO authenticated USING (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_insert_restoration_entries" ON public.restoration_entries;
CREATE POLICY "landy_owner_insert_restoration_entries" ON public.restoration_entries
  FOR INSERT TO authenticated WITH CHECK (
    owner_id = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.restoration_actions a
      WHERE a.id = restoration_entries.action_id AND a.owner_id = auth.uid()::text
    )
  );
DROP POLICY IF EXISTS "landy_owner_update_restoration_entries" ON public.restoration_entries;
CREATE POLICY "landy_owner_update_restoration_entries" ON public.restoration_entries
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid()::text)
  WITH CHECK (owner_id = auth.uid()::text);
DROP POLICY IF EXISTS "landy_owner_delete_restoration_entries" ON public.restoration_entries;
CREATE POLICY "landy_owner_delete_restoration_entries" ON public.restoration_entries
  FOR DELETE TO authenticated USING (owner_id = auth.uid()::text);
