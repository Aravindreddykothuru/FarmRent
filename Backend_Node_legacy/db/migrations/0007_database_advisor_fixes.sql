-- What Supabase's Security and Performance Advisors report for this schema, fixed at the source.
--
-- The application reaches Postgres only through the API (service_role); browsers never query it. Nothing here
-- changes what the API can do. It removes what the public roles could still see, makes the "API only" rule
-- explicit, pins function lookups, and adds the indexes foreign keys need.

-- ── 1. Extensions out of the public schema ──────────────────────────────────────────────────────────────
-- Advisor: "RLS Disabled in Public" (error) on public.spatial_ref_sys, "Extension in Public" for postgis and
-- btree_gist, and "Table exposed through GraphQL" for spatial_ref_sys, geometry_columns and geography_columns.
-- Those relations belong to PostGIS, which grants SELECT on them to every role, so neither row-level security
-- nor a revoke from our side can close them. The fix is to keep the extensions in `extensions`, a schema the
-- REST and GraphQL APIs do not serve. Supabase already searches it, so unqualified names keep resolving.

CREATE SCHEMA IF NOT EXISTS extensions;
GRANT USAGE ON SCHEMA extensions TO anon, authenticated, service_role;

-- pgcrypto and btree_gist can move in place. The rental overlap constraint keeps working: it refers to
-- btree_gist's operator class by identity, not by schema.
DO $$
DECLARE
    ext TEXT;
BEGIN
    FOREACH ext IN ARRAY ARRAY['pgcrypto', 'btree_gist']
    LOOP
        IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = ext AND extnamespace = 'public'::regnamespace) THEN
            EXECUTE format('ALTER EXTENSION %I SET SCHEMA extensions', ext);
        END IF;
    END LOOP;
END
$$;

-- PostGIS cannot move in place, so it is reinstalled. Two columns use its geography type:
--   equipment.location_point  is derived from latitude/longitude, so it is recomputed;
--   gps_locations.location    is a rental's GPS trail and exists nowhere else, so it is kept as plain
--                             coordinates while PostGIS is reinstalled and then rebuilt from them.
-- The whole migration is one transaction: if any step fails, nothing changes.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis' AND extnamespace = 'public'::regnamespace) THEN
        RETURN;
    END IF;

    ALTER TABLE gps_locations ADD COLUMN trail_lat DOUBLE PRECISION, ADD COLUMN trail_lng DOUBLE PRECISION;
    UPDATE gps_locations
       SET trail_lat = public.st_y(location::public.geometry),
           trail_lng = public.st_x(location::public.geometry)
     WHERE location IS NOT NULL;

    DROP INDEX IF EXISTS idx_equipment_location;
    ALTER TABLE equipment DROP COLUMN location_point;
    ALTER TABLE gps_locations DROP COLUMN location;

    -- No CASCADE: if anything else still depends on PostGIS, stop here rather than drop it silently.
    DROP EXTENSION postgis;
    CREATE EXTENSION postgis WITH SCHEMA extensions;

    ALTER TABLE equipment ADD COLUMN location_point extensions.geography(Point, 4326);
    -- Recomputing a derived column is not an edit: keep each listing's updated_at as it was.
    ALTER TABLE equipment DISABLE TRIGGER trg_equipment_updated_at;
    UPDATE equipment
       SET location_point = extensions.st_setsrid(extensions.st_makepoint(longitude, latitude), 4326)::extensions.geography
     WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
    ALTER TABLE equipment ENABLE TRIGGER trg_equipment_updated_at;
    CREATE INDEX idx_equipment_location ON equipment USING GIST (location_point);

    ALTER TABLE gps_locations ADD COLUMN location extensions.geography(Point, 4326);
    UPDATE gps_locations
       SET location = extensions.st_setsrid(extensions.st_makepoint(trail_lng, trail_lat), 4326)::extensions.geography
     WHERE trail_lat IS NOT NULL AND trail_lng IS NOT NULL;
    ALTER TABLE gps_locations DROP COLUMN trail_lat, DROP COLUMN trail_lng;
END
$$;

-- ── 2. Application functions: fixed search_path, API role only ──────────────────────────────────────────
-- Advisor: "Function Search Path Mutable" for every function below. A fixed path means a function resolves
-- the same tables and PostGIS functions whoever calls it; pg_temp goes last so a temporary object can never
-- shadow a real one.
-- Not an advisor finding, but the same gap: rental_location_history (0004) was created before 0005 stopped
-- the public roles inheriting EXECUTE on new functions, so they kept it. Every application function is
-- reset here, so no list can miss one.
DO $$
DECLARE
    fn regprocedure;
BEGIN
    FOR fn IN
        SELECT p.oid::regprocedure
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND NOT EXISTS (
              SELECT 1 FROM pg_depend d
              WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e'
          )
    LOOP
        EXECUTE format('ALTER FUNCTION %s SET search_path = public, extensions, pg_temp', fn);
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END LOOP;
END
$$;

-- ── 3. Row-level security: say "API only" explicitly ────────────────────────────────────────────────────
-- Advisor: "RLS Enabled No Policy" on every table. That was deliberate (RLS on, no policies = the public roles
-- see nothing), but it reads like an unfinished setup. A restrictive policy that is always false for the
-- public roles states the rule in the schema itself, and keeps holding even if a permissive policy is ever
-- added by mistake. service_role bypasses row-level security, so the API is unaffected.
DO $$
DECLARE
    t TEXT;
BEGIN
    FOR t IN
        SELECT c.relname
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind IN ('r', 'p')
          AND c.relrowsecurity
          AND NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid AND p.polname = 'api_only')
          AND NOT EXISTS (
              SELECT 1 FROM pg_depend d
              WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e'
          )
    LOOP
        EXECUTE format(
            'CREATE POLICY api_only ON public.%I AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)',
            t
        );
    END LOOP;
END
$$;

-- ── 4. Indexes for foreign keys ─────────────────────────────────────────────────────────────────────────
-- Advisor: "Unindexed foreign keys". Without these, deleting a user, listing, booking or chat scans every
-- referencing table in full to apply ON DELETE CASCADE / SET NULL, and lookups by these columns do the same.
CREATE INDEX IF NOT EXISTS idx_user_roles_role       ON user_roles (role_id);
CREATE INDEX IF NOT EXISTS idx_payments_payee        ON payments (payee_id);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewer      ON reviews (reviewer_id);
CREATE INDEX IF NOT EXISTS idx_favorites_equipment   ON favorites (equipment_id);
CREATE INDEX IF NOT EXISTS idx_offers_equipment      ON offers (equipment_id);
CREATE INDEX IF NOT EXISTS idx_offers_booking        ON offers (booking_id);
CREATE INDEX IF NOT EXISTS idx_chats_booking         ON chats (booking_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender       ON messages (sender_id);
CREATE INDEX IF NOT EXISTS idx_kyc_reviewed_by       ON kyc_documents (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_disputes_raised_by    ON disputes (raised_by);
CREATE INDEX IF NOT EXISTS idx_disputes_resolved_by  ON disputes (resolved_by);
CREATE INDEX IF NOT EXISTS idx_gps_equipment         ON gps_locations (equipment_id);
