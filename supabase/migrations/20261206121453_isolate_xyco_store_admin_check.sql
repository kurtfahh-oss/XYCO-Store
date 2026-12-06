/*
# Isolate XYCO STORE admin authorization helper

1. Schema changes
- Creates a non-public `private` schema for authorization helpers.
- Adds `private.is_admin()` with a fixed search path and authenticated-only execution.

2. Policy changes
- Updates app, profile, review, and report policies to use the private helper.
- Keeps the existing owner checks and admin-only review mutation behavior unchanged.

3. Security
- Revokes execution of the old public `is_admin()` helper so it is no longer a Data API endpoint.
- The public schema still exposes only the marketplace tables and the deliberately protected admin review function.
*/

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin');
$$;

REVOKE EXECUTE ON FUNCTION private.is_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated;

ALTER POLICY "Authenticated users can view catalog and own apps" ON public.apps
  USING (status = 'approved' OR owner_id = auth.uid() OR private.is_admin());
ALTER POLICY "Owners can edit app details" ON public.apps
  USING (owner_id = auth.uid() OR private.is_admin())
  WITH CHECK (owner_id = auth.uid() OR private.is_admin());
ALTER POLICY "Owners can delete apps" ON public.apps
  USING (owner_id = auth.uid() OR private.is_admin());
ALTER POLICY "Users can view own profile" ON public.profiles
  USING (id = auth.uid() OR private.is_admin());
ALTER POLICY "Authenticated users can view approved reviews" ON public.reviews
  USING (EXISTS (SELECT 1 FROM public.apps WHERE apps.id = reviews.app_id AND (apps.status = 'approved' OR apps.owner_id = auth.uid() OR private.is_admin())));
ALTER POLICY "Users can view reports" ON public.reports
  USING (reporter_id = auth.uid() OR private.is_admin());

CREATE OR REPLACE FUNCTION public.review_app(p_app_id uuid, p_status text, p_reason text DEFAULT NULL)
RETURNS public.apps
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  updated_app public.apps;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid review status';
  END IF;
  UPDATE public.apps
  SET status = p_status, rejection_reason = CASE WHEN p_status = 'rejected' THEN p_reason ELSE NULL END, reviewed_at = now(), reviewed_by = auth.uid()
  WHERE id = p_app_id
  RETURNING * INTO updated_app;
  IF updated_app.id IS NULL THEN
    RAISE EXCEPTION 'App not found';
  END IF;
  RETURN updated_app;
END;
$$;
